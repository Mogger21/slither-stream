/*
 * ChatSnake — direct Twitch chat reader for the browser-only version.
 *
 * Reads public channel chat as an anonymous, read-only Twitch user
 * (nick justinfanNNNNN) over the public chat WebSocket. No relay, no exe,
 * no login. It returns the same event objects that relay.mjs sends to
 * the overlay: keyword (chat), bits, sub, resub, subgift, submysterygift, raid.
 */
(function (global) {
  'use strict';

  var DEFAULT_URL = 'wss://irc-ws.chat.twitch.tv:443';

  // Twitch username: 2 to 25 letters, numbers, or _. Accepts a full channel URL too.
  function cleanChannel(value) {
    var raw = String(value == null ? '' : value).trim()
      .replace(/^https?:\/\/(www\.)?twitch\.tv\//i, '')
      .replace(/^[@#]+/, '')
      .replace(/\/+$/, '')
      .toLowerCase();
    return /^[a-z0-9_]{2,25}$/.test(raw) ? raw : null;
  }

  var IRC_UNESCAPE = { s: ' ', ':': ';', '\\': '\\', r: '\r', n: '\n' };
  function unescapeIrcTag(value) {
    if (value.indexOf('\\') < 0) return value;
    return value.replace(/\\([s:\\rn])/g, function (_, ch) { return IRC_UNESCAPE[ch] || ch; });
  }

  // Index-based IRC line parser (same shape as the relay parser).
  function parseIrcLine(raw) {
    var line = String(raw || '');
    var len = line.length;
    if (len > 0 && line.charCodeAt(len - 1) === 13) line = line.slice(0, len - 1);
    var tags = {};
    if (line.charCodeAt(0) === 64) { // '@'
      var sp0 = line.indexOf(' ');
      if (sp0 < 0) return null;
      var p = 1;
      while (p < sp0) {
        var semi = line.indexOf(';', p);
        if (semi < 0 || semi > sp0) semi = sp0;
        var eq = line.indexOf('=', p);
        if (eq > 0 && eq < semi) tags[line.slice(p, eq)] = unescapeIrcTag(line.slice(eq + 1, semi));
        p = semi + 1;
      }
      line = line.slice(sp0 + 1);
    }
    var prefix = '';
    if (line.charCodeAt(0) === 58) { // ':'
      var sp1 = line.indexOf(' ');
      if (sp1 < 0) return null;
      prefix = line.slice(1, sp1);
      line = line.slice(sp1 + 1);
    }
    var command = line;
    var rest = '';
    var sp = line.indexOf(' ');
    if (sp >= 0) { command = line.slice(0, sp); rest = line.slice(sp + 1); }
    var trailing = '';
    var params = [];
    if (rest.charCodeAt(0) === 58) {
      trailing = rest.slice(1);
    } else {
      var ti = rest.indexOf(' :');
      if (ti >= 0) { trailing = rest.slice(ti + 2); rest = rest.slice(0, ti); }
      var q0 = 0;
      var rlen = rest.length;
      while (q0 < rlen) {
        var q = rest.indexOf(' ', q0);
        if (q < 0) { params.push(rest.slice(q0)); break; }
        if (q > q0) params.push(rest.slice(q0, q));
        q0 = q + 1;
      }
    }
    return { tags: tags, prefix: prefix, command: command.toUpperCase(), params: params, trailing: trailing };
  }

  // Twitch marks the broadcaster and moderators in tags: mod=1 and badges.
  function isTwitchMod(tags) {
    if (!tags) return false;
    if (tags.mod === '1') return true;
    var badges = tags.badges;
    if (!badges) return false;
    var padded = ',' + badges + ',';
    return padded.indexOf(',broadcaster/1,') >= 0 || padded.indexOf(',moderator/') >= 0;
  }

  // Emoji-only chat: Unicode emoji (with optional variation selectors, ZWJ, skin
  // tones, keycaps), or a message that Twitch's native emotes cover completely.
  function isEmojiOnlyText(text) {
    var s = String(text || '').trim();
    if (!s) return false;
    try {
      if (!/\p{Extended_Pictographic}/u.test(s)) return false;
      return /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\uFE0F|\u200D|\u20E3|\s)+$/u.test(s);
    } catch (err) {
      var rest = s.replace(/[\uFE0F\u200D\u20E3\s]/g, '');
      return rest.length > 0 && /^[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF\u2300-\u23FF}]+$/u.test(rest);
    }
  }

  // Twitch native emotes tag: "25:0-4,12-16/1902:6-10" (index ranges in the message).
  function emoteTagCoversAll(text, emotesTag) {
    var s = String(text || '');
    var tag = String(emotesTag || '').trim();
    if (!s.trim() || !tag) return false;
    var covered = new Uint8Array(s.length);
    var seen = false;
    var groups = tag.split('/');
    for (var g = 0; g < groups.length; g++) {
      var parts = groups[g].split(':');
      if (parts.length < 2) continue;
      var ranges = parts[1].split(',');
      for (var r = 0; r < ranges.length; r++) {
        var m = /^(\d+)-(\d+)$/.exec(ranges[r].trim());
        if (!m) continue;
        var a = Number(m[1]);
        var b = Math.min(Number(m[2]), s.length - 1);
        for (var i = a; i <= b; i++) { covered[i] = 1; seen = true; }
      }
    }
    for (var k = 0; k < s.length; k++) {
      if (!covered[k] && !/\s/.test(s[k])) return false;
    }
    return seen;
  }

  function create(opts) {
    opts = opts || {};
    var url = opts.url || DEFAULT_URL;
    var onEvent = typeof opts.onEvent === 'function' ? opts.onEvent : function () {};
    var onStatus = typeof opts.onStatus === 'function' ? opts.onStatus : function () {};

    var channel = '';
    var status = 'off';
    var socket = null;
    var buffer = '';
    var retryMs = 2000;
    var retryTimer = null;
    var closed = false;
    var sequence = 0;

    function normalizeEvent(input) {
      var event = {};
      for (var key in input) {
        if (Object.prototype.hasOwnProperty.call(input, key)) event[key] = input[key];
      }
      event.type = String(event.type || '').trim();
      if (typeof event.user === 'string') event.user = event.user.trim();
      if (typeof event.text === 'string') event.text = event.text.trim();
      if (!event.id) event.id = 'br-' + Date.now().toString(36) + '-' + (++sequence).toString(36);
      if (!event.receivedAt) event.receivedAt = new Date().toISOString();
      return event;
    }

    // Same rules as relay.mjs twitchEventFromMessage().
    function eventFromMessage(msg) {
      var idPart = msg.tags && msg.tags.id ? { id: 'tw-' + msg.tags.id } : {};
      if (msg.command === 'PRIVMSG') {
        var chan = String(msg.params[0] || '').replace(/^#/, '').toLowerCase();
        if (chan !== channel) return null;
        var nick = msg.prefix.split('!')[0];
        var user = msg.tags['display-name'] || nick;
        var bits = Number(msg.tags.bits || 0);
        var mod = isTwitchMod(msg.tags);
        if (bits > 0) {
          return normalizeEvent(Object.assign({}, idPart, {
            type: 'bits', user: user, amount: bits, text: msg.trailing, mod: mod, source: 'twitch'
          }));
        }
        var ev = Object.assign({}, idPart, {
          type: 'keyword', user: user, text: msg.trailing, mod: mod, source: 'twitch'
        });
        if (isEmojiOnlyText(msg.trailing) || emoteTagCoversAll(msg.trailing, msg.tags.emotes)) ev.emoji = true;
        return normalizeEvent(ev);
      }
      if (msg.command === 'USERNOTICE') {
        var msgId = msg.tags['msg-id'];
        var login = msg.tags.login || msg.prefix.split('!')[0];
        var display = msg.tags['display-name'] || login;
        if (msgId === 'sub') {
          var months = Number(msg.tags['msg-param-cumulative-months'] || 1) || 1;
          return normalizeEvent(Object.assign({}, idPart, { type: 'sub', user: display, amount: months, text: msg.trailing, source: 'twitch' }));
        }
        if (msgId === 'resub') {
          var months2 = Number(msg.tags['msg-param-cumulative-months'] || 1) || 1;
          return normalizeEvent(Object.assign({}, idPart, { type: 'resub', user: display, amount: months2, text: msg.trailing, source: 'twitch' }));
        }
        if (msgId === 'subgift') {
          var recipient = msg.tags['msg-param-recipient-display-name'] || msg.tags['msg-param-recipient-user-name'] || display;
          var giftMonths = Number(msg.tags['msg-param-gift-months'] || 1) || 1;
          return normalizeEvent(Object.assign({}, idPart, { type: 'subgift', user: recipient, amount: giftMonths, text: msg.trailing, source: 'twitch' }));
        }
        if (msgId === 'submysterygift') {
          var count = Number(msg.tags['msg-param-mass-gift-count'] || 5) || 5;
          return normalizeEvent(Object.assign({}, idPart, { type: 'submysterygift', user: display, amount: count, text: msg.trailing, source: 'twitch' }));
        }
        if (msgId === 'raid') {
          var viewers = Number(msg.tags['msg-param-viewerCount'] || 0) || 0;
          return normalizeEvent(Object.assign({}, idPart, { type: 'raid', user: display, amount: viewers, text: msg.trailing, source: 'twitch' }));
        }
      }
      return null;
    }

    function setStatus(next) {
      status = next;
      try { onStatus(next, channel); } catch (err) { /* status is optional */ }
    }

    function processLine(line, ws) {
      var msg = parseIrcLine(line);
      if (!msg) return;
      if (msg.command === 'PING') {
        try { ws.send('PONG :' + (msg.trailing || 'tmi.twitch.tv')); } catch (err) { /* closing */ }
        return;
      }
      if (msg.command === 'RECONNECT') {
        try { ws.close(); } catch (err) { /* closing */ }
        return;
      }
      if (msg.command === 'JOIN' || msg.command === '366') {
        if (status !== 'live') { retryMs = 2000; setStatus('live'); }
        return;
      }
      if (msg.command === 'NOTICE') return;
      var event = null;
      try { event = eventFromMessage(msg); } catch (err) { event = null; }
      if (event) {
        try { onEvent(event); } catch (err2) { /* event handler errors are ignored */ }
      }
    }

    function scheduleReconnect() {
      if (closed || !channel || retryTimer) return;
      var delay = retryMs;
      retryMs = Math.min(30000, retryMs * 2);
      retryTimer = global.setTimeout(function () { retryTimer = null; connect(); }, delay);
    }

    function connect() {
      if (closed || !channel) return;
      if (typeof global.WebSocket === 'undefined') { setStatus('unsupported'); return; }
      if (socket) return;
      setStatus('connecting');
      var ws;
      try { ws = new global.WebSocket(url); } catch (err) { setStatus('reconnecting'); scheduleReconnect(); return; }
      socket = ws;
      buffer = '';
      ws.onopen = function () {
        if (socket !== ws) return;
        try {
          ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
          ws.send('PASS SCHMOOPIIE');
          ws.send('NICK justinfan' + Math.floor(10000 + Math.random() * 90000));
          ws.send('JOIN #' + channel);
        } catch (err) { /* onclose reconnects */ }
      };
      ws.onmessage = function (event) {
        if (socket !== ws) return;
        var data = event.data;
        if (data != null && data !== '') buffer += typeof data === 'string' ? data : String(data);
        var start = 0;
        var nl;
        while ((nl = buffer.indexOf('\n', start)) >= 0) {
          var end = nl;
          if (end > start && buffer.charCodeAt(end - 1) === 13) end--;
          if (end > start) {
            try { processLine(buffer.slice(start, end), ws); } catch (err) { /* skip a bad line */ }
          }
          start = nl + 1;
        }
        if (start > 0) buffer = start >= buffer.length ? '' : buffer.slice(start);
        if (buffer.length > 65536) buffer = '';
      };
      ws.onclose = function () {
        if (socket !== ws) return;
        socket = null;
        if (closed) { setStatus('off'); return; }
        setStatus('reconnecting');
        scheduleReconnect();
      };
      ws.onerror = function () { /* onclose schedules the reconnect */ };
    }

    function stop() {
      if (retryTimer) { global.clearTimeout(retryTimer); retryTimer = null; }
      if (socket) {
        var ws = socket;
        socket = null;
        try { ws.close(); } catch (err) { /* already closed */ }
      }
      buffer = '';
    }

    function setChannel(name) {
      var next = cleanChannel(name) || '';
      if (next === channel && (socket || retryTimer || !next)) return;
      channel = next;
      retryMs = 2000;
      stop();
      if (!channel) { setStatus('off'); return; }
      connect();
    }

    function close() {
      closed = true;
      stop();
      setStatus('off');
    }

    return {
      setChannel: setChannel,
      getChannel: function () { return channel; },
      getStatus: function () { return status; },
      close: close
    };
  }

  global.ChatSnakeTwitchReader = { create: create, cleanChannel: cleanChannel, parseIrcLine: parseIrcLine };
})(typeof window !== 'undefined' ? window : this);
