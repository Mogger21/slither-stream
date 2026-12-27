#!/usr/bin/env node
/*
 * ChatSnake relay — zero-dependency local event bridge.
 *
 *   GET  /events     Server-Sent Events stream consumed by the OBS overlay
 *   POST /event      Accepts an event as JSON, form data, or query params
 *   GET  /health     Relay status for the control panel
 *   GET  /api/brand  Site name from STREAMER_NAME / TWITCH_CHANNEL / GAME_NAME
 *   GET  /api/settings  Live settings (requireJoin, background, twitchChannel)
 *   POST /api/settings  Change a live setting, for example { "requireJoin": false }, { "background": "#101820" } or { "twitchChannel": "yourname" }
 *
 * Runs on Bun 1.4+ and Node.js 18+. Binds to 127.0.0.1 only.
 */
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// When this file runs inside a compiled executable (bun build --compile, for example
// ChatSnake.exe), the script lives in a virtual folder. Serve static files from the
// folder that holds the executable instead. When run as relay.mjs, use its own folder.
const EMBEDDED = /\$bunfs|~BUN/i.test(import.meta.url) || !existsSync(join(dirname(fileURLToPath(import.meta.url)), 'relay.mjs'));
const ROOT = EMBEDDED ? dirname(process.execPath) : dirname(fileURLToPath(import.meta.url));
// Loopback by default. Set HOST only for a trusted tunnel or cloud preview.
const HOST = process.env.HOST || '127.0.0.1';
const rawPort = Number(process.env.PORT ?? 8787);
const PORT = Number.isInteger(rawPort) && rawPort > 0 && rawPort < 65536 ? rawPort : 8787;
const MAX_BODY_BYTES = 16 * 1024;
const HEARTBEAT_MS = 15_000;

// Optional direct Twitch chat reader (anonymous, read-only). Set TWITCH_CHANNEL=yourname
// or type the username in the control panel (POST /api/settings { "twitchChannel": "name" }).
function cleanTwitchChannel(value) {
  const raw = String(value == null ? '' : value)
    .trim()
    .replace(/^https?:\/\/(www\.)?twitch\.tv\//i, '')
    .replace(/^[@#]+/, '')
    .replace(/\/+$/, '')
    .toLowerCase();
  return /^[a-z0-9_]{2,25}$/.test(raw) ? raw : null;
}
// Active channels read by the Twitch reader. The panel can change this without a restart.
let twitchList = String(process.env.TWITCH_CHANNEL || '')
  .split(',')
  .map((channel) => cleanTwitchChannel(channel))
  .filter(Boolean);
const TWITCH_URL = process.env.TWITCH_IRC_URL || 'wss://irc-ws.chat.twitch.tv:443';
// Remember the Twitch username typed in the control panel across restarts. The file sits
// next to the relay (or ChatSnake.exe). If the folder is read-only, the setting stays in memory.
const SETTINGS_FILE = join(ROOT, 'chatsnake-settings.json');
function loadSavedTwitchChannel() {
  try {
    const data = JSON.parse(readFileSync(SETTINGS_FILE, 'utf8'));
    return cleanTwitchChannel(data && data.twitchChannel) || '';
  } catch { return ''; }
}
function saveTwitchChannel(channel) {
  try {
    writeFileSync(SETTINGS_FILE, JSON.stringify({ twitchChannel: channel || '' }, null, 2) + '\n');
  } catch { /* folder not writable: keep the value in memory */ }
}
if (!process.env.TWITCH_CHANNEL) {
  const saved = loadSavedTwitchChannel();
  if (saved) twitchList = [saved];
}

// Site name: STREAMER_NAME (or the first Twitch channel) + GAME_NAME.
// Example: STREAMER_NAME=Maddogo_66 gives the title "Maddogo_66 ChatSnake".
function cleanBrandName(value, fallback = '') {
  const cleaned = String(value || '')
    .trim()
    .replace(/^[@#]+/, '')
    .replace(/[^A-Za-z0-9_.\- ]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 25)
    .trim();
  return cleaned || fallback;
}
const BRAND_STREAMER = cleanBrandName(process.env.STREAMER_NAME, '') || cleanBrandName(twitchList[0], '');
const BRAND_GAME = cleanBrandName(process.env.GAME_NAME, 'ChatSnake');
const brand = {
  streamer: BRAND_STREAMER,
  gameName: BRAND_GAME,
  title: BRAND_STREAMER ? `${BRAND_STREAMER} ${BRAND_GAME}` : BRAND_GAME,
};
// When the panel sets a Twitch username and STREAMER_NAME is not set, keep the title in step.
function updateBrandStreamer(name) {
  if (process.env.STREAMER_NAME) return;
  brand.streamer = cleanBrandName(name, '');
  brand.title = brand.streamer ? `${brand.streamer} ${BRAND_GAME}` : BRAND_GAME;
}

// Overlay background: 'clear' (transparent) or a hex color like '#101820'.
// Any other value is rejected so a bad setting can never break the overlay.
function cleanBackground(value) {
  const raw = String(value == null ? '' : value).trim().toLowerCase();
  if (!raw || /^(clear|transparent|none|off)$/.test(raw)) return 'clear';
  let hex = raw.replace(/^#/, '');
  if (/^[0-9a-f]{3}$/.test(hex)) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  if (/^[0-9a-f]{6}$/.test(hex)) return '#' + hex;
  return null;
}

// Live settings kept in memory and pushed to every overlay. REQUIRE_JOIN=false turns
// the join gate off; BACKGROUND sets the starting overlay background ('clear' or a
// hex color). The control panel can change both at run time without a restart.
const settings = {
  requireJoin: !/^(0|false|off|no)$/i.test(String(process.env.REQUIRE_JOIN || '').trim()),
  background: cleanBackground(process.env.BACKGROUND || process.env.OVERLAY_BG) || 'clear',
  twitchChannel: twitchList[0] || '',
};

const STATIC_ROUTES = new Map([
  ['/', { file: 'index.html', type: 'text/html; charset=utf-8' }],
  ['/index.html', { file: 'index.html', type: 'text/html; charset=utf-8' }],
  ['/style.css', { file: 'style.css', type: 'text/css; charset=utf-8' }],
  ['/config.js', { file: 'config.js', type: 'text/javascript; charset=utf-8' }],
  ['/sfx.js', { file: 'sfx.js', type: 'text/javascript; charset=utf-8' }],
  ['/twitch-direct.js', { file: 'twitch-direct.js', type: 'text/javascript; charset=utf-8' }],
  ['/game.js', { file: 'game.js', type: 'text/javascript; charset=utf-8' }],
  ['/panel', { file: 'panel.html', type: 'text/html; charset=utf-8' }],
  ['/panel.html', { file: 'panel.html', type: 'text/html; charset=utf-8' }],
]);
// Resolve each static path once at startup instead of joining on every request.
for (const entry of STATIC_ROUTES.values()) entry.filePath = join(ROOT, entry.file);

/** @type {Set<import('node:http').ServerResponse>} */
const clients = new Set();
const startedAt = Date.now();
let sequence = 0;

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------

function applyCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
}

function sendJson(res, status, body, head = false) {
  if (res.headersSent) {
    res.end();
    return;
  }
  applyCors(res);
  const data = Buffer.from(JSON.stringify(body));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': data.byteLength,
    'Cache-Control': 'no-store',
  });
  res.end(head ? undefined : data);
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      if (!tooLarge) chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) reject(httpError(413, 'Payload too large (16 KB max)'));
      else resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', (err) => reject(err));
  });
}

function parseBody(raw, contentType) {
  const text = raw.trim();
  if (!text) return {};
  const ct = String(contentType || '').toLowerCase();

  if (ct.includes('application/json') || text.startsWith('{') || text.startsWith('[')) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw httpError(400, 'Invalid JSON body');
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw httpError(400, 'Event body must be a JSON object');
    }
    return parsed;
  }

  // application/x-www-form-urlencoded, or any other key=value payload.
  const params = new URLSearchParams(text);
  const out = {};
  for (const [key, value] of params) out[key] = value;
  return out;
}

function normalizeEvent(input) {
  const rawType = [input.type, input.kind, input.event].find(
    (value) => value !== undefined && value !== null && String(value).trim() !== ''
  );
  if (rawType === undefined) {
    throw httpError(400, 'Missing event type. Send "type" (for example "sub", "resub", "subgift", "bits", "raid", or "keyword").');
  }

  const event = { ...input, type: String(rawType).trim() };
  for (const key of ['user', 'name', 'text', 'message', 'username']) {
    if (typeof event[key] === 'string') event[key] = event[key].trim();
  }
  if ('amount' in event) {
    const amount = Number(event.amount);
    event.amount = Number.isFinite(amount) ? amount : 0;
  }
  event.id = event.id === undefined || event.id === null || event.id === ''
    ? `evt-${Date.now().toString(36)}-${(++sequence).toString(36)}`
    : String(event.id);
  if (!event.receivedAt) event.receivedAt = new Date().toISOString();
  return event;
}

// ---------------------------------------------------------------------------
// Server-Sent Events
// ---------------------------------------------------------------------------

function handleEvents(req, res) {
  applyCors(res);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 2000\n\n');
  clients.add(res);
  try {
    res.write(`data: ${JSON.stringify({ type: 'settings', requireJoin: settings.requireJoin, background: settings.background })}\n\n`);
  } catch {
    // Client already gone (or socket error): do not keep a dead stream in the set.
    clients.delete(res);
    return;
  }

  const cleanup = () => clients.delete(res);
  req.on('close', cleanup);
  res.on('close', cleanup);
  req.on('error', cleanup);
  req.on('aborted', cleanup);
  res.on('error', cleanup);
}

// Write one SSE frame to a client. Dead sockets are removed; a badly backed-up
// client (for example a frozen OBS source) skips frames instead of growing memory.
const MAX_CLIENT_BACKLOG = 1024 * 1024;
function writeFrame(client, frame) {
  if (client.writableEnded || client.destroyed || !client.writable) {
    clients.delete(client);
    return false;
  }
  if (client.writableLength > MAX_CLIENT_BACKLOG) return true;
  try {
    client.write(frame);
    return true;
  } catch {
    clients.delete(client);
    return false;
  }
}

function broadcast(event) {
  // No listeners (for example a quiet chat with no overlay open): skip JSON and encoding work.
  if (clients.size === 0) return 0;
  // Build one Buffer and reuse it for every client, so the frame is JSON-encoded and
  // UTF-8 encoded once per event instead of once per connected overlay.
  const frame = Buffer.from(`data: ${JSON.stringify(event)}\n\n`);
  for (const client of clients) writeFrame(client, frame);
  return clients.size;
}

// ---------------------------------------------------------------------------
// Twitch chat reader (optional)
// ---------------------------------------------------------------------------

const twitchState = {
  enabled: twitchList.length > 0,
  connected: false,
  status: twitchList.length ? 'connecting' : 'off',
  channels: twitchList.slice(),
};
let twitchSocket = null;
let twitchReconnectTimer = null;
let twitchRetryMs = 2000;
let twitchShuttingDown = false;
let twitchWarned = false;

const IRC_UNESCAPE = { s: ' ', ':': ';', '\\': '\\', r: '\r', n: '\n' };
function unescapeIrcTag(value) {
  // Most tag values have no escape at all: skip the regex work in that case.
  if (value.indexOf('\\') < 0) return value;
  return value.replace(/\\([s:\\rn])/g, (_, ch) => IRC_UNESCAPE[ch] ?? ch);
}

// Index-based IRC line parser. Avoids split/regex allocations in the hot chat loop;
// the returned shape is the same as before.
function parseIrcLine(raw) {
  let line = raw;
  let len = line.length;
  if (len > 0 && line.charCodeAt(len - 1) === 13) line = line.slice(0, len - 1);
  const tags = {};
  if (line.charCodeAt(0) === 64) { // '@'
    const sp = line.indexOf(' ');
    if (sp < 0) return null;
    let p = 1;
    while (p < sp) {
      let semi = line.indexOf(';', p);
      if (semi < 0 || semi > sp) semi = sp;
      const eq = line.indexOf('=', p);
      if (eq > 0 && eq < semi) tags[line.slice(p, eq)] = unescapeIrcTag(line.slice(eq + 1, semi));
      p = semi + 1;
    }
    line = line.slice(sp + 1);
  }
  let prefix = '';
  if (line.charCodeAt(0) === 58) { // ':'
    const sp = line.indexOf(' ');
    if (sp < 0) return null;
    prefix = line.slice(1, sp);
    line = line.slice(sp + 1);
  }
  let command = line;
  let rest = '';
  const sp = line.indexOf(' ');
  if (sp >= 0) { command = line.slice(0, sp); rest = line.slice(sp + 1); }
  let trailing = '';
  const params = [];
  if (rest.charCodeAt(0) === 58) {
    trailing = rest.slice(1);
  } else {
    const ti = rest.indexOf(' :');
    if (ti >= 0) { trailing = rest.slice(ti + 2); rest = rest.slice(0, ti); }
    let p = 0;
    const rlen = rest.length;
    while (p < rlen) {
      const q = rest.indexOf(' ', p);
      if (q < 0) { params.push(rest.slice(p)); break; }
      if (q > p) params.push(rest.slice(p, q));
      p = q + 1;
    }
  }
  return { tags, prefix, command: command.toUpperCase(), params, trailing };
}

// Twitch marks the broadcaster and moderators in tags: mod=1 and badges (broadcaster/1, moderator/1).
function isTwitchMod(tags) {
  if (tags.mod === '1') return true;
  const badges = tags.badges;
  if (!badges) return false;
  // Pad with commas so a badge name must match a whole comma-separated token.
  const padded = ',' + badges + ',';
  return padded.includes(',broadcaster/1,') || padded.includes(',moderator/');
}

// Emoji-only chat: Unicode emoji (with optional variation selectors, ZWJ, skin tones,
// keycaps), or a message that Twitch's native emotes cover completely.
function isEmojiOnlyText(text) {
  const s = String(text || '').trim();
  if (!s) return false;
  try {
    if (!/\p{Extended_Pictographic}/u.test(s)) return false;
    return /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\uFE0F|\u200D|\u20E3|\s)+$/u.test(s);
  } catch {
    // Old runtime fallback: common emoji blocks.
    const rest = s.replace(/[\uFE0F\u200D\u20E3\s]/g, '');
    return rest.length > 0 && /^[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF\u2300-\u23FF}]+$/u.test(rest);
  }
}

// Twitch native emotes tag: "25:0-4,12-16/1902:6-10" (start-end index ranges in the message).
function emoteTagCoversAll(text, emotesTag) {
  const s = String(text || '');
  const tag = String(emotesTag || '').trim();
  if (!s.trim() || !tag) return false;
  const covered = new Uint8Array(s.length);
  let seen = false;
  for (const group of tag.split('/')) {
    const parts = group.split(':');
    if (parts.length < 2) continue;
    for (const range of parts[1].split(',')) {
      const m = /^(\d+)-(\d+)$/.exec(range.trim());
      if (!m) continue;
      const a = Number(m[1]), b = Math.min(Number(m[2]), s.length - 1);
      for (let i = a; i <= b; i++) { covered[i] = 1; seen = true; }
    }
  }
  for (let i = 0; i < s.length; i++) {
    if (!covered[i] && !/\s/.test(s[i])) return false;
  }
  return seen;
}

function twitchEventFromMessage(msg) {
  const idPart = msg.tags.id ? { id: 'tw-' + msg.tags.id } : {};
  if (msg.command === 'PRIVMSG') {
    const channel = String(msg.params[0] || '').replace(/^#/, '').toLowerCase();
    if (!twitchList.includes(channel)) return null;
    const nick = msg.prefix.split('!')[0];
    const user = msg.tags['display-name'] || nick;
    const bits = Number(msg.tags.bits || 0);
    const mod = isTwitchMod(msg.tags);
    if (bits > 0) {
      return normalizeEvent({ ...idPart, type: 'bits', user, amount: bits, text: msg.trailing, mod, source: 'twitch' });
    }
    return normalizeEvent({ ...idPart, type: 'keyword', user, text: msg.trailing, mod, source: 'twitch',
      ...(isEmojiOnlyText(msg.trailing) || emoteTagCoversAll(msg.trailing, msg.tags.emotes) ? { emoji: true } : {}) });
  }
  if (msg.command === 'USERNOTICE') {
    const msgId = msg.tags['msg-id'];
    const login = msg.tags.login || msg.prefix.split('!')[0];
    const display = msg.tags['display-name'] || login;
    if (msgId === 'sub') {
      const months = Number(msg.tags['msg-param-cumulative-months'] || 1) || 1;
      return normalizeEvent({ ...idPart, type: 'sub', user: display, amount: months, text: msg.trailing, source: 'twitch' });
    }
    if (msgId === 'resub') {
      const months = Number(msg.tags['msg-param-cumulative-months'] || 1) || 1;
      return normalizeEvent({ ...idPart, type: 'resub', user: display, amount: months, text: msg.trailing, source: 'twitch' });
    }
    if (msgId === 'subgift') {
      const recipient = msg.tags['msg-param-recipient-display-name'] || msg.tags['msg-param-recipient-user-name'] || display;
      const months = Number(msg.tags['msg-param-gift-months'] || 1) || 1;
      return normalizeEvent({ ...idPart, type: 'subgift', user: recipient, amount: months, text: msg.trailing, source: 'twitch' });
    }
    if (msgId === 'submysterygift') {
      const count = Number(msg.tags['msg-param-mass-gift-count'] || 5) || 5;
      return normalizeEvent({ ...idPart, type: 'submysterygift', user: display, amount: count, text: msg.trailing, source: 'twitch' });
    }
    if (msgId === 'raid') {
      const viewers = Number(msg.tags['msg-param-viewerCount'] || 0) || 0;
      return normalizeEvent({ ...idPart, type: 'raid', user: display, amount: viewers, text: msg.trailing, source: 'twitch' });
    }
  }
  return null;
}

function processTwitchLine(line, ws) {
  const msg = parseIrcLine(line);
  if (!msg) return;
  if (msg.command === 'PING') {
    try { ws.send('PONG :' + (msg.trailing || 'tmi.twitch.tv')); } catch { /* closing */ }
    return;
  }
  if (msg.command === 'RECONNECT') {
    try { ws.close(); } catch { /* closing */ }
    return;
  }
  if (msg.command === 'JOIN' || msg.command === '366') {
    if (!twitchState.connected) {
      twitchState.connected = true;
      twitchState.status = 'live';
      twitchRetryMs = 2000;
      console.log(`[twitch] Reading chat: ${twitchList.map((channel) => '#' + channel).join(', ')}`);
    }
    return;
  }
  if (msg.command === 'NOTICE') {
    if (/login authentication failed|improperly formatted auth/i.test(msg.trailing || '')) {
      console.warn('[twitch] Login notice:', msg.trailing);
    }
    return;
  }
  let event = null;
  try { event = twitchEventFromMessage(msg); } catch { event = null; }
  if (event) broadcast(event);
}

function scheduleTwitchReconnect() {
  if (twitchShuttingDown || !twitchList.length || twitchReconnectTimer) return;
  const delay = twitchRetryMs;
  twitchRetryMs = Math.min(30000, twitchRetryMs * 2);
  twitchReconnectTimer = setTimeout(() => { twitchReconnectTimer = null; connectTwitch(); }, delay);
  if (typeof twitchReconnectTimer.unref === 'function') twitchReconnectTimer.unref();
}

function connectTwitch() {
  if (!twitchList.length || twitchShuttingDown) return;
  if (typeof WebSocket === 'undefined') {
    twitchState.status = 'unsupported';
    if (!twitchWarned) {
      twitchWarned = true;
      console.warn('[twitch] No WebSocket client in this runtime. Use Bun or Node.js 22+ for direct Twitch chat.');
    }
    return;
  }
  if (twitchSocket) return;
  twitchState.status = 'connecting';
  let ws;
  try {
    ws = new WebSocket(TWITCH_URL);
  } catch {
    twitchState.status = 'reconnecting';
    scheduleTwitchReconnect();
    return;
  }
  twitchSocket = ws;
  let buffer = '';
  ws.onopen = () => {
    try {
      ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      ws.send('PASS SCHMOOPIIE');
      ws.send('NICK justinfan' + Math.floor(10000 + Math.random() * 90000));
      for (const channel of twitchList) ws.send('JOIN #' + channel);
    } catch { /* onclose reconnects */ }
  };
  ws.onmessage = (event) => {
    if (twitchSocket !== ws) return;
    const data = event.data;
    if (data != null && data !== '') buffer += typeof data === 'string' ? data : String(data);
    let start = 0;
    let nl;
    while ((nl = buffer.indexOf('\n', start)) >= 0) {
      let end = nl;
      if (end > start && buffer.charCodeAt(end - 1) === 13) end--;
      if (end > start) {
        // slice() copies only this line; the old code also ran a regex on every line.
        const line = buffer.slice(start, end);
        try { processTwitchLine(line, ws); } catch (err) { console.warn('[twitch] Line error:', err && err.message); }
      }
      start = nl + 1;
    }
    // Drop the consumed prefix once, and reuse the original string when it was all consumed.
    if (start > 0) buffer = start >= buffer.length ? '' : buffer.slice(start);
    if (buffer.length > 65536) buffer = '';
  };
  ws.onclose = () => {
    // Ignore a socket that was replaced because the panel changed the Twitch username.
    if (twitchSocket !== ws) return;
    twitchSocket = null;
    twitchState.connected = false;
    if (twitchShuttingDown) { twitchState.status = 'off'; return; }
    twitchState.status = 'reconnecting';
    scheduleTwitchReconnect();
  };
  ws.onerror = () => { /* onclose schedules the reconnect */ };
}

// Stop the current Twitch reader (if any) and start it again with twitchList.
function restartTwitchReader() {
  if (twitchReconnectTimer) { clearTimeout(twitchReconnectTimer); twitchReconnectTimer = null; }
  if (twitchSocket) {
    const ws = twitchSocket;
    twitchSocket = null;
    try { ws.close(); } catch { /* already closed */ }
  }
  twitchRetryMs = 2000;
  twitchState.enabled = twitchList.length > 0;
  twitchState.connected = false;
  twitchState.channels = twitchList.slice();
  twitchState.status = twitchList.length ? 'connecting' : 'off';
  if (twitchList.length && !twitchShuttingDown) connectTwitch();
}

const heartbeat = setInterval(() => {
  for (const client of clients) writeFrame(client, ': ping\n\n');
}, HEARTBEAT_MS);
if (typeof heartbeat.unref === 'function') heartbeat.unref();

// ---------------------------------------------------------------------------
// Static files
// ---------------------------------------------------------------------------

// Small in-memory cache for static files. Each request only stats the file; the
// bytes (and a gzip copy) are read once and reused until the file changes, so
// repeated overlay reloads and health polls do not hit the disk every time.
// Header objects are built once per cached version too, and each version has an
// ETag so browsers can revalidate with a cheap 304 response.
const staticCache = new Map();

function etagMatches(header, etag) {
  if (!header) return false;
  const list = String(header).split(',');
  for (let i = 0; i < list.length; i++) {
    let tag = list[i].trim();
    if (!tag) continue;
    if (tag === '*') return true;
    if (tag.startsWith('W/')) tag = tag.slice(2);
    if (tag === etag) return true;
  }
  return false;
}

async function serveStatic(method, req, res, pathname) {
  const entry = STATIC_ROUTES.get(pathname);
  if (!entry) return false;

  try {
    const info = await stat(entry.filePath);
    let cached = staticCache.get(pathname);
    if (!cached || cached.mtimeMs !== info.mtimeMs || cached.size !== info.size) {
      const data = await readFile(entry.filePath);
      const gz = gzipSync(data, { level: 6 });
      const etag = `"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}"`;
      const gzEtag = etag.slice(0, -1) + '-gz"';
      cached = {
        mtimeMs: info.mtimeMs,
        size: info.size,
        identity: {
          body: data,
          etag,
          headers: {
            'Content-Type': entry.type,
            'Content-Length': data.byteLength,
            'Cache-Control': 'no-cache',
            ETag: etag,
            Vary: 'Accept-Encoding',
          },
        },
        gzip: {
          body: gz,
          etag: gzEtag,
          headers: {
            'Content-Type': entry.type,
            'Content-Length': gz.byteLength,
            'Cache-Control': 'no-cache',
            ETag: gzEtag,
            'Content-Encoding': 'gzip',
            Vary: 'Accept-Encoding',
          },
        },
      };
      staticCache.set(pathname, cached);
    }
    const acceptsGzip = /\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''));
    const variant = acceptsGzip ? cached.gzip : cached.identity;
    applyCors(res);
    // A reload with a matching ETag gets a small 304 instead of the whole file again.
    if (etagMatches(req.headers['if-none-match'], variant.etag)) {
      res.writeHead(304, {
        'Cache-Control': 'no-cache',
        ETag: variant.etag,
        Vary: 'Accept-Encoding',
      });
      res.end();
      return true;
    }
    res.writeHead(200, variant.headers);
    res.end(method === 'HEAD' ? undefined : variant.body);
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      staticCache.delete(pathname);
      sendJson(res, 404, { ok: false, error: `Missing file: ${entry.file}` }, method === 'HEAD');
    } else {
      console.error(`[relay] Failed to read ${entry.file}:`, err && err.message);
      sendJson(res, 500, { ok: false, error: 'Could not read static file' }, method === 'HEAD');
    }
  }
  return true;
}

// ---------------------------------------------------------------------------
// Request router
// ---------------------------------------------------------------------------

async function handleRequest(req, res) {
  let url;
  try {
    url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  } catch {
    sendJson(res, 400, { ok: false, error: 'Bad request URL' });
    return;
  }

  const method = String(req.method || 'GET').toUpperCase();
  const pathname = url.pathname;

  if (method === 'OPTIONS') {
    applyCors(res);
    res.writeHead(204);
    res.end();
    return;
  }

  if (method === 'GET' || method === 'HEAD') {
    const head = method === 'HEAD';

    if (pathname === '/events') {
      if (head) {
        applyCors(res);
        res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache' });
        res.end();
      } else {
        handleEvents(req, res);
      }
      return;
    }

    if (pathname === '/health' || pathname === '/api/health') {
      sendJson(
        res,
        200,
        {
          ok: true,
          clients: clients.size,
          uptime: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
          port: PORT,
          brand,
          settings: { requireJoin: settings.requireJoin, background: settings.background, twitchChannel: settings.twitchChannel },
          twitch: twitchState,
        },
        head
      );
      return;
    }

    if (pathname === '/brand' || pathname === '/api/brand') {
      sendJson(res, 200, { ok: true, ...brand }, head);
      return;
    }

    if (pathname === '/settings' || pathname === '/api/settings') {
      sendJson(res, 200, { ok: true, requireJoin: settings.requireJoin, background: settings.background, twitchChannel: settings.twitchChannel }, head);
      return;
    }

    if (pathname === '/event') {
      res.setHeader('Allow', 'POST');
      sendJson(res, 405, { ok: false, error: 'Use POST /event' }, head);
      return;
    }

    if (pathname === '/favicon.ico') {
      applyCors(res);
      res.writeHead(204);
      res.end();
      return;
    }

    if (STATIC_ROUTES.has(pathname) && await serveStatic(method, req, res, pathname)) return;

    sendJson(res, 404, { ok: false, error: 'Not found' }, head);
    return;
  }

  if (method === 'POST') {
    const isSettings = pathname === '/settings' || pathname === '/api/settings';
    if (pathname !== '/event' && !isSettings) {
      sendJson(res, 404, { ok: false, error: 'Not found' });
      return;
    }

    let raw;
    try {
      raw = await readBody(req, MAX_BODY_BYTES);
    } catch (err) {
      if (err && err.status === 413) sendJson(res, 413, { ok: false, error: err.message });
      else sendJson(res, 400, { ok: false, error: 'Could not read request body' });
      return;
    }

    let body;
    try {
      body = parseBody(raw, req.headers['content-type']);
    } catch (err) {
      sendJson(res, err && err.status ? err.status : 400, { ok: false, error: err ? err.message : 'Bad body' });
      return;
    }

    if (isSettings) {
      const patch = {};
      if (body.requireJoin !== undefined) {
        if (typeof body.requireJoin !== 'boolean') {
          sendJson(res, 400, { ok: false, error: 'requireJoin must be true or false' });
          return;
        }
        patch.requireJoin = body.requireJoin;
      }
      if (body.background !== undefined) {
        const bg = cleanBackground(body.background);
        if (!bg) {
          sendJson(res, 400, { ok: false, error: 'background must be clear or a hex color like #101820' });
          return;
        }
        patch.background = bg;
      }
      if (body.twitchChannel !== undefined) {
        const raw = String(body.twitchChannel == null ? '' : body.twitchChannel).trim();
        if (raw) {
          const channel = cleanTwitchChannel(raw);
          if (!channel) {
            sendJson(res, 400, { ok: false, error: 'twitchChannel must be a Twitch username: 2 to 25 letters, numbers, or _' });
            return;
          }
          patch.twitchChannel = channel;
        } else {
          patch.twitchChannel = '';
        }
      }
      if (!Object.keys(patch).length) {
        sendJson(res, 400, { ok: false, error: 'Send requireJoin, background, or twitchChannel' });
        return;
      }
      Object.assign(settings, patch);
      if (patch.twitchChannel !== undefined) {
        twitchList = settings.twitchChannel ? [settings.twitchChannel] : [];
        saveTwitchChannel(settings.twitchChannel);
        updateBrandStreamer(settings.twitchChannel);
        restartTwitchReader();
      }
      const delivered = broadcast({
        type: 'settings',
        requireJoin: settings.requireJoin,
        background: settings.background,
        twitchChannel: settings.twitchChannel,
      });
      sendJson(res, 200, {
        ok: true,
        requireJoin: settings.requireJoin,
        background: settings.background,
        twitchChannel: settings.twitchChannel,
        twitch: twitchState,
        delivered,
      });
      return;
    }

    // Query parameters are defaults; body fields override them.
    const merged = {};
    for (const [key, value] of url.searchParams) merged[key] = value;
    Object.assign(merged, body);

    let event;
    try {
      event = normalizeEvent(merged);
    } catch (err) {
      sendJson(res, err && err.status ? err.status : 400, {
        ok: false,
        error: err ? err.message : 'Invalid event',
      });
      return;
    }

    const delivered = broadcast(event);
    sendJson(res, 200, { ok: true, id: event.id, delivered });
    return;
  }

  res.setHeader('Allow', 'GET, POST, OPTIONS');
  sendJson(res, 405, { ok: false, error: 'Method not allowed' });
}

// ---------------------------------------------------------------------------
// Startup and shutdown
// ---------------------------------------------------------------------------

const server = createServer((req, res) => {
  handleRequest(req, res).catch((err) => {
    console.error('[relay] Unhandled request error:', err && err.message);
    if (!res.headersSent) {
      sendJson(res, 500, { ok: false, error: 'Internal relay error' });
    } else {
      try { res.end(); } catch { /* already closed */ }
    }
  });
});

server.on('clientError', (err, socket) => {
  try {
    socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
  } catch { /* socket already closed */ }
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.error(`[relay] Port ${PORT} is already in use. Stop the other relay or start with PORT=<other port>.`);
  } else {
    console.error('[relay] Server error:', err && err.message);
  }
  process.exit(1);
});

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  clearInterval(heartbeat);
  twitchShuttingDown = true;
  if (twitchReconnectTimer) { clearTimeout(twitchReconnectTimer); twitchReconnectTimer = null; }
  if (twitchSocket) {
    const ws = twitchSocket;
    twitchSocket = null;
    try { ws.close(); } catch { /* already closed */ }
  }
  for (const client of clients) {
    try { client.end(); } catch { /* already closed */ }
  }
  clients.clear();
  server.close(() => process.exit(0));
  const force = setTimeout(() => process.exit(0), 1000);
  if (typeof force.unref === 'function') force.unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// Open a URL in the default browser. Used by the double-click executable so the
// control panel shows up by itself. Set NO_OPEN=1 or pass --no-open to skip it.
function openInBrowser(url) {
  try {
    const opts = { detached: true, stdio: 'ignore', windowsHide: true };
    let child;
    if (process.platform === 'win32') child = spawn('cmd', ['/c', 'start', '', url], opts);
    else if (process.platform === 'darwin') child = spawn('open', [url], opts);
    else child = spawn('xdg-open', [url], opts);
    child.on('error', () => { /* the browser is optional */ });
    if (typeof child.unref === 'function') child.unref();
  } catch { /* the browser is optional */ }
}

const NO_OPEN = /^(1|true|yes|on)$/i.test(String(process.env.NO_OPEN || '').trim()) || process.argv.includes('--no-open');

server.listen(PORT, HOST, () => {
  console.log(`${brand.title} relay`);
  console.log(`Overlay: http://${HOST}:${PORT}/?relay=1`);
  console.log(`Panel:   http://${HOST}:${PORT}/panel`);
  console.log(`Events:  POST http://${HOST}:${PORT}/event (SSE: /events)`);
  if (!existsSync(join(ROOT, 'index.html'))) {
    console.warn(`[relay] Overlay files not found in ${ROOT}. Keep index.html, game.js, style.css, config.js, sfx.js, twitch-direct.js, and panel.html next to the relay.`);
  }
  if (twitchList.length) {
    console.log(`Twitch:  reading ${twitchList.map((channel) => '#' + channel).join(', ')} as an anonymous reader`);
    connectTwitch();
  }
  if (EMBEDDED && !NO_OPEN) {
    openInBrowser(`http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}/panel`);
  }
});
