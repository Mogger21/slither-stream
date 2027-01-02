/*
 * ChatSnake — transparent HTML5 canvas game + chat event hooks.
 * Loaded after config.js. No dependencies. Works from file:// and OBS CEF.
 */
(() => {
  'use strict';

  const CFG = window.SLITHER_CONFIG || {};
  const ARENA_CFG = Object.assign({ areaPerViewer: 1500000, maxRadius: 20000 }, CFG.arena || {});
  let R = Math.max(600, Number(ARENA_CFG.radius) || 2700);
  const BASE_R = R;
  const ARENA_AREA_0 = Math.PI * BASE_R * BASE_R;
  const AREA_PER_VIEWER = (function () { const n = Number(ARENA_CFG.areaPerViewer); return Number.isFinite(n) && n >= 0 ? n : 1500000; })();
  const ARENA_MAX_RADIUS = (function () { const n = Number(ARENA_CFG.maxRadius); return Number.isFinite(n) && n > 0 ? Math.max(BASE_R, n) : Math.max(BASE_R, 20000); })();
  const WORLD = Object.assign({
    ambientOrbs: 420, maxOrbs: 1600, spawnPerFrame: 2,
    baseSpeed: 180, boostSpeed: 320, boostDrain: 7.5, minBoostScore: 13,
    boostDropEvery: 0.24, freeBoostCap: 12, ambientValue: [0.5, 1],
    orbMagnetBase: 6, orbMagnetPerRadius: 0.2, orbPullImpulse: 600, orbPullMaxSpeed: 150,
    orbEatSnakeFactor: 1.25, orbEatOrbFactor: 0.95,
    ambientBotValueFactor: 0.5, killBotValueFactor: 1.5, botKillValueCap: 11.5
  }, CFG.world || {});
  const PLAYER_CFG = Object.assign({
    name: 'Viewer', skin: 0, startScore: 10, autoRespawn: true, respawnSeconds: 1.6
  }, CFG.player || {});
  const BOTS_CFG = Object.assign({
    count: 14, maxTotal: 120, minTotal: 2, replacePerViewer: 1,
    minScore: 14, maxScore: 150, speed: 0.94, aggression: [0.5, 0.98],
    huntRange: 1150, huntChanceBase: 1, huntChanceAggro: 0, huntSeconds: [4.5, 8.5],
    huntCooldownSeconds: [0.4, 1.1], interceptLeadSeconds: 0.65, cutOffBoostRange: 520,
    aloneRadius: 700, aloneFoodRange: 1700, thinkSeconds: [0.12, 0.22],
    centerStart: 0.78, centerPull: 0.7, foodRange: 900, viewerSkill: 1.8, fillerSkill: 0.55,
    fearRatio: 1.25, fearRange: 200, hazardMargin: 1.35,
    aimSmoothing: 6, encircleEdge: 1.25, encircleRange: 520, orbitRadiusFactor: 3.4,
    orbBoostMinValue: 5, orbBoostRange: 320, feastSeconds: 8,
    smallRiskyHuntChance: 0.5, riskyHuntRange: 1600, riskyHuntMinEdge: 1.12,
    viewerFoodTurn: 70, viewerFoodLagSeconds: 1.6, viewerFoodSkipSeconds: 3, viewerFoodChainRange: 520
  }, CFG.bots || {});
  const COLL_CFG = Object.assign({ headOnFactor: 0.97, headOnSizeEdge: 1.12, headBodyHeadFactor: 0.94, headBodyBodyFactor: 0.97 }, CFG.collision || {});
  const CHAT_CFG = Object.assign({
    viewerStartScore: 25, respawnSeconds: 2.2,
    boostSeconds: 1.3, boostCooldownSeconds: 2.5, orbsPerDrop: 5, orbsCooldownSeconds: 20,
    commandsWithoutBang: true, bubbleSeconds: 7, bubbleMaxChars: 60, feedOrbValue: 12,
    chatSizeBonus: 10, emojiSizeBonus: 25, emojiBoostSeconds: 1, emojiCooldownSeconds: 8,
    requireJoin: true
  }, CFG.chatArena || {});
  const CAM_CFG = Object.assign({ zoom: 1.05, minZoom: 0.44, maxZoom: 1.15, focusGapSeconds: 2 }, CFG.camera || {});
  const UI_CFG = Object.assign({
    hud: true, leaderboardSize: 5, toastSeconds: 4.6, hintSeconds: 7,
    killFeed: true, killFeedSeconds: 6, killFeedMax: 5
  }, CFG.ui || {});
  const EVENTS_CFG = CFG.events || {};
  const RULES = Array.isArray(EVENTS_CFG.rules) ? EVENTS_CFG.rules : [];
  const VERSION = CFG.version || '1.0.0';
  const NAMES = (Array.isArray(CFG.names) && CFG.names.length ? CFG.names : [
    'Noodle', 'Mamba', 'Zigzag', 'Cosmo', 'Pickle', 'Pixel', 'Wasabi', 'Turbo',
    'Mochi', 'Bandit', 'Fizz', 'Danger', 'Nimbus', 'Sushi', 'Ramen', 'Gizmo'
  ]).map(n => String(n)).filter(Boolean);
  const FALLBACK_SKIN = { name: 'Lime', colors: ['#a3ff12', '#5fe000', '#d4ff7a'], glow: '#84ff00', outline: '#1f3d00' };

  const TAU = Math.PI * 2;
  const PATH_STEP = 5.5;
  const CHUNK = 5;
  const CELL = 72;
  const ORB_SPRITE_SIZE = 64;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rand = (a, b) => a + Math.random() * (b - a);
  const cfgNum = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  const pairOf = (v, lo, hi) => {
    const a = Array.isArray(v) ? Number(v[0]) : NaN, b = Array.isArray(v) ? Number(v[1]) : NaN;
    const x = Number.isFinite(a) ? a : lo, y = Number.isFinite(b) ? b : hi;
    return x <= y ? [x, y] : [y, x];
  };
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const norm = a => { a %= TAU; if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU; return a; };
  const angleDelta = (target, from) => {
    let d = (target - from) % TAU;
    if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
    return d;
  };
  const formatNum = n => Number.isInteger(n) ? n.toLocaleString('en-US') : String(Math.round(n * 10) / 10);
  const byId = id => document.getElementById(id);

  // Bot tuning, read once from config with safe fallbacks.
  const BOT_AGGR = pairOf(BOTS_CFG.aggression, 0.5, 0.98);
  const BOT_THINK_SEC = pairOf(BOTS_CFG.thinkSeconds, 0.12, 0.22);
  const BOT_HUNT_SEC = pairOf(BOTS_CFG.huntSeconds, 4.5, 8.5);
  const BOT_HUNT_CD = pairOf(BOTS_CFG.huntCooldownSeconds, 0.4, 1.1);
  const BOT_HUNT_RANGE = Math.max(300, cfgNum(BOTS_CFG.huntRange, 1150));
  const BOT_HUNT_CHANCE_BASE = cfgNum(BOTS_CFG.huntChanceBase, 1);
  const BOT_HUNT_CHANCE_AGGRO = cfgNum(BOTS_CFG.huntChanceAggro, 0);
  const BOT_INTERCEPT_LEAD = clamp(cfgNum(BOTS_CFG.interceptLeadSeconds, 0.65), 0.05, 2);
  const BOT_CUTOFF_BOOST_RANGE = Math.max(120, cfgNum(BOTS_CFG.cutOffBoostRange, 680));
  const BOT_HUNT_BOOST_SEC = Math.max(0.1, cfgNum(BOTS_CFG.huntBoostSeconds, 0.7));
  const BOT_HUNT_BOOST_ANGLE = clamp(cfgNum(BOTS_CFG.huntBoostAngle, 0.62), 0.1, 1.5);
  const BOT_HUNT_BOOST_MARGIN = Math.max(20, cfgNum(BOTS_CFG.huntBoostMinMargin, 110));
  const BOT_HUNT_BOOST_CD = pairOf(BOTS_CFG.huntBoostCooldownSeconds, 1.1, 2.2);
  const BOT_ORBIT_BOOST_SEC = Math.max(0.1, cfgNum(BOTS_CFG.orbitBoostSeconds, 0.5));
  const BOT_ORBIT_BOOST_CD = pairOf(BOTS_CFG.orbitBoostCooldownSeconds, 1.2, 2.2);
  const BOT_LUNGE_RANGE = Math.max(60, cfgNum(BOTS_CFG.lungeRange, 260));
  const BOT_LUNGE_SEC = Math.max(0.1, cfgNum(BOTS_CFG.lungeSeconds, 0.5));
  const BOT_CLUTCH_CHANCE = clamp(cfgNum(BOTS_CFG.clutchChance, 0.45), 0, 1);
  const BOT_CLUTCH_SEC = Math.max(0.1, cfgNum(BOTS_CFG.clutchSeconds, 0.5));
  const BOT_CLUTCH_CD = pairOf(BOTS_CFG.clutchCooldownSeconds, 3, 6);
  const BOT_CLUTCH_ESCAPE_MARGIN = Math.max(40, cfgNum(BOTS_CFG.clutchEscapeMargin, 260));
  const BOT_ALONE_RADIUS = Math.max(100, cfgNum(BOTS_CFG.aloneRadius, 700));
  const BOT_ALONE_FOOD_RANGE = Math.max(400, cfgNum(BOTS_CFG.aloneFoodRange, 1700));
  const BOT_CENTER_START = clamp(cfgNum(BOTS_CFG.centerStart, 0.78), 0, 0.95);
  const BOT_CENTER_PULL = clamp(cfgNum(BOTS_CFG.centerPull, 0.7), 0, 1);
  const BOT_FOOD_RANGE = Math.max(300, cfgNum(BOTS_CFG.foodRange, 900));
  const BOT_VIEWER_SKILL = clamp(cfgNum(BOTS_CFG.viewerSkill, 1.8), 1, 2.2);
  const BOT_FILLER_SKILL = clamp(cfgNum(BOTS_CFG.fillerSkill, 0.35), 0.3, 1);
  const BOT_VIEWER_SPEED = clamp(cfgNum(BOTS_CFG.viewerSpeedBonus, 1.2), 0.8, 1.4);
  const BOT_VIEWER_TURN = clamp(cfgNum(BOTS_CFG.viewerTurnBonus, 1.18), 0.8, 1.4);
  const BOT_VIEWER_DRAIN = clamp(cfgNum(BOTS_CFG.viewerBoostDrainFactor, 0.6), 0.3, 1.5);
  const BOT_VIEWER_BOOST_CD = clamp(cfgNum(BOTS_CFG.viewerHuntBoostCooldownFactor, 0.5), 0.3, 1.5);
  const BOT_VIEWER_CLUTCH = clamp(cfgNum(BOTS_CFG.viewerClutchChanceBonus, 2), 0.5, 2);
  // Viewer-only food pathfinding: turn cost for off-axis dots, how long a dot may
  // stay out of reach before the viewer drops it, and how far it chains dots.
  const BOT_VIEWER_FOOD_TURN = clamp(cfgNum(BOTS_CFG.viewerFoodTurn, 70), 0, 300);
  const BOT_VIEWER_FOOD_LAG = clamp(cfgNum(BOTS_CFG.viewerFoodLagSeconds, 1.6), 0.4, 6);
  const BOT_VIEWER_FOOD_SKIP = clamp(cfgNum(BOTS_CFG.viewerFoodSkipSeconds, 3), 0.5, 12);
  const BOT_VIEWER_FOOD_CHAIN = clamp(cfgNum(BOTS_CFG.viewerFoodChainRange, 520), 0, 1400);
  // LobbyBotController (simple brain): slow thinking, short sight, one short look ahead.
  const BOT_LOBBY_THINK = pairOf(BOTS_CFG.lobbyThinkSeconds, 0.45, 0.95);
  const BOT_LOBBY_WANDER = pairOf(BOTS_CFG.lobbyWanderSeconds, 2.2, 4.8);
  const BOT_LOBBY_FOOD_RANGE = Math.max(80, cfgNum(BOTS_CFG.lobbyFoodRange, 300));
  const BOT_LOBBY_FOOD_CHANCE = clamp(cfgNum(BOTS_CFG.lobbyFoodChance, 0.25), 0, 1);
  const BOT_LOBBY_SENSE_RANGE = Math.max(60, cfgNum(BOTS_CFG.lobbySenseRange, 170));
  const BOT_LOBBY_SENSE = pairOf(BOTS_CFG.lobbySenseSeconds, 0.8, 1.4);
  const BOT_LOBBY_AVOID_LOOK = Math.max(30, cfgNum(BOTS_CFG.lobbyAvoidLook, 85));
  const BOT_LOBBY_AVOID_CHANCE = clamp(cfgNum(BOTS_CFG.lobbyAvoidChance, 0.5), 0, 1);
  // PlayerBotController (advanced brain): occasional small steering mistakes.
  const BOT_VIEWER_MISTAKE_CHANCE = clamp(cfgNum(BOTS_CFG.viewerMistakeChance, 0.05), 0, 1);
  const BOT_VIEWER_MISTAKE_ANGLE = clamp(cfgNum(BOTS_CFG.viewerMistakeAngle, 0.4), 0, 1.5);
  const BOT_FEAR_RATIO = Math.max(1, cfgNum(BOTS_CFG.fearRatio, 1.25));
  const BOT_FEAR_RANGE = Math.max(80, cfgNum(BOTS_CFG.fearRange, 200));
  const BOT_HAZARD_MARGIN = clamp(cfgNum(BOTS_CFG.hazardMargin, 1.35), 1, 2.5);
  const BOT_AIM_SMOOTH = Math.max(0.5, cfgNum(BOTS_CFG.aimSmoothing, 6));
  const BOT_ENCIRCLE_EDGE = Math.max(1, cfgNum(BOTS_CFG.encircleEdge, 1.25));
  // A bigger snake needs a larger size lead to trap a viewer snake (viewers are harder to trap).
  const BOT_ENCIRCLE_VIEWER_EDGE = BOT_ENCIRCLE_EDGE * Math.max(1, cfgNum(BOTS_CFG.viewerEncircleEdgeFactor, 1.7));
  // Size lead needed to circle a prey snake. Viewers are harder to trap, and a dumb
  // bot needs a much bigger lead before it can wrap a ring around anything.
  function encircleEdgeFor(bot, prey) {
    let edge = BOT_ENCIRCLE_EDGE;
    if (prey && prey.isViewer) edge = BOT_ENCIRCLE_VIEWER_EDGE;
    if (bot && !bot.isViewer) edge *= 1 + (1 - clamp((bot.ai && bot.ai.skill) || 1, 0.3, 1)) * 2;
    return edge;
  }
  const BOT_ENCIRCLE_RANGE = Math.max(120, cfgNum(BOTS_CFG.encircleRange, 520));
  const BOT_ORBIT_FACTOR = Math.max(1, cfgNum(BOTS_CFG.orbitRadiusFactor, 3.4));
  const BOT_ORB_BOOST_VALUE = Math.max(1, cfgNum(BOTS_CFG.orbBoostMinValue, 5));
  const BOT_ORB_BOOST_RANGE = Math.max(60, cfgNum(BOTS_CFG.orbBoostRange, 320));
  const BOT_FEAST_SECONDS = Math.max(1, cfgNum(BOTS_CFG.feastSeconds, 8));
  const BOT_FEAST_PER_SCORE = clamp(cfgNum(BOTS_CFG.feastSecondsPerScore, 0.06), 0, 0.5);
  const BOT_FEAST_MAX = Math.max(BOT_FEAST_SECONDS, cfgNum(BOTS_CFG.feastMaxSeconds, 16));
  // Smart encircle: a bigger snake curls across the prey's nose, closes the loop
  // with short sprints, tightens it, and stays on the hunt until the prey is dead.
  const BOT_ENCIRCLE_SWEEP = clamp(cfgNum(BOTS_CFG.encircleSweepAngle, 0.75), 0.3, 1.4);
  const BOT_ENCIRCLE_TIGHTEN = clamp(cfgNum(BOTS_CFG.encircleTightenFactor, 0.8), 0.55, 1);
  const BOT_ENCIRCLE_CLOSE_ANGLE = Math.max(2, cfgNum(BOTS_CFG.encircleCloseAngle, 4.6));
  const BOT_ENCIRCLE_MAX_SEC = Math.max(4, cfgNum(BOTS_CFG.encircleMaxSeconds, 18));
  const BOT_ENCIRCLE_ESCAPE_FACTOR = Math.max(1.1, cfgNum(BOTS_CFG.encircleEscapeRangeFactor, 1.8));
  const BOT_ENCIRCLE_COIL = clamp(cfgNum(BOTS_CFG.encircleCoilFactor, 0.9), 0.4, 1.2);
  // Smaller snakes split 50/50 between hunting the biggest snake and farming dots.
  const BOT_RISKY_CHANCE = clamp(cfgNum(BOTS_CFG.smallRiskyHuntChance, 0.5), 0, 1);
  const BOT_RISKY_RANGE = Math.max(400, cfgNum(BOTS_CFG.riskyHuntRange, 1600));
  const BOT_RISKY_MIN_EDGE = Math.max(1.01, cfgNum(BOTS_CFG.riskyHuntMinEdge, 1.12));
  const KILL_FEED_ON = UI_CFG.killFeed !== false;
  const KILL_FEED_SECONDS = Math.max(0.5, cfgNum(UI_CFG.killFeedSeconds, 6));
  const KILL_FEED_MAX = Math.max(1, Math.floor(cfgNum(UI_CFG.killFeedMax, 5)));
  const AMBIENT_BOT_VALUE = clamp(cfgNum(WORLD.ambientBotValueFactor, 0.5), 0, 1);
  const KILL_BOT_VALUE = Math.max(0, cfgNum(WORLD.killBotValueFactor, 1.5));
  const BOT_KILL_CAP = Math.max(0, cfgNum(WORLD.botKillValueCap, 11.5));
  const HEADON_FACTOR = clamp(cfgNum(COLL_CFG.headOnFactor, 0.97), 0.2, 1.5);
  const HEADON_SIZE_EDGE = Math.max(1, cfgNum(COLL_CFG.headOnSizeEdge, 1.12));
  // Head vs body hit radii, close to the drawn width of the snake.
  const HEAD_BODY_HEAD_FACTOR = clamp(cfgNum(COLL_CFG.headBodyHeadFactor, 0.94), 0.4, 1.2);
  const HEAD_BODY_BODY_FACTOR = clamp(cfgNum(COLL_CFG.headBodyBodyFactor, 0.97), 0.4, 1.2);

  // Safe wrapper for the optional Web Audio sound engine in sfx.js.
  function sfx(name, opts) {
    const api = window.SlitherSfx;
    if (!api || typeof api.play !== 'function') return;
    try { api.play(name, opts); } catch (e) { /* ignore */ }
  }
  let lastEatSfxAt = -99;

  function sanitizeName(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, ' ')
      .replace(/\s+/g, ' ').trim().slice(0, 18);
  }
  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return Math.abs(h);
  }
  function hexToRgba(hex, alpha) {
    let h = String(hex || '#ffffff').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    if (!Number.isFinite(n)) return `rgba(255,255,255,${alpha})`;
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
  }
  function hexToHue(hex) {
    let h = String(hex || '#ffffff').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    if (!Number.isFinite(n)) return 0;
    const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d === 0) return 0;
    let hue;
    if (mx === r) hue = ((g - b) / d) % 6;
    else if (mx === g) hue = (b - r) / d + 2;
    else hue = (r - g) / d + 4;
    return Math.round((hue * 60 + 360) % 360);
  }

  const skins = (Array.isArray(CFG.skins) && CFG.skins.length ? CFG.skins : [FALLBACK_SKIN]).map((s, i) => ({
    name: s && s.name ? s.name : `Skin ${i + 1}`,
    colors: s && Array.isArray(s.colors) && s.colors.length >= 2 ? s.colors : FALLBACK_SKIN.colors,
    glow: s && s.glow ? s.glow : FALLBACK_SKIN.glow,
    outline: s && s.outline ? s.outline : FALLBACK_SKIN.outline
  }));
  skins.forEach(s => { s.hue = hexToHue(s.glow); });

  // ---- Query options ----
  const params = new URLSearchParams(location.search);

  // ---- Site name (brand) ----
  // Title = streamer name + game name, for example "Maddogo_66 ChatSnake".
  // Streamer order: ?channel=Name in the URL, then config.js brand.streamer, then relay /api/brand
  // (which reads STREAMER_NAME or TWITCH_CHANNEL on the relay).
  const BRAND_CFG = CFG.brand || {};
  function cleanBrand(value, fallback) {
    if (value === null || value === undefined) return fallback || '';
    const cleaned = String(value).trim().replace(/^[@#]+/, '')
      .replace(/[^A-Za-z0-9_.\- ]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 25).trim();
    return cleaned || fallback || '';
  }
  function cleanAccent(value, fallback) {
    const v = String(value || '').trim();
    return /^#[0-9a-fA-F]{3,8}$/.test(v) ? v : fallback;
  }
  // Overlay background value: 'clear' (transparent) or a lowercase '#rrggbb' color.
  // Returns null for anything else so a bad value never breaks the page.
  function cleanBackground(value) {
    const raw = String(value == null ? '' : value).trim().toLowerCase();
    if (!raw || /^(clear|transparent|none|off)$/.test(raw)) return 'clear';
    let hex = raw.replace(/^#/, '');
    if (/^[0-9a-f]{3}$/.test(hex)) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    if (/^[0-9a-f]{6}$/.test(hex)) return '#' + hex;
    return null;
  }
  const brandState = {
    streamer: cleanBrand(params.get('channel') || params.get('streamer'), cleanBrand(BRAND_CFG.streamer, '')),
    gameName: cleanBrand(BRAND_CFG.gameName, '') || 'ChatSnake',
    accent: cleanAccent(BRAND_CFG.accent, '#a3ff12'),
    pinnedUrl: !!cleanBrand(params.get('channel') || params.get('streamer'), ''),
    pinnedConfig: !!cleanBrand(BRAND_CFG.streamer, '')
  };
  function brandTitle() {
    return brandState.streamer ? brandState.streamer + ' ' + brandState.gameName : brandState.gameName;
  }
  function applyBrand() {
    const mark = (brandState.streamer || brandState.gameName || 'C').charAt(0).toUpperCase();
    document.title = brandTitle();
    if (dom.brandMark) dom.brandMark.textContent = mark;
    if (dom.brandName) {
      dom.brandName.replaceChildren();
      if (brandState.streamer) dom.brandName.append(document.createTextNode(brandState.streamer));
      const b = document.createElement('b');
      b.textContent = brandState.gameName;
      dom.brandName.append(b);
    }
    try {
      const safeMark = mark.replace(/[<>&"']/g, '');
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="' +
        brandState.accent + '"/><text x="32" y="45" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="38" font-weight="900" fill="#06120a">' + safeMark + '</text></svg>';
      let link = document.querySelector('link[rel="icon"]');
      if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
      link.href = 'data:image/svg+xml,' + encodeURIComponent(svg);
    } catch (err) { /* favicon is optional */ }
  }
  function loadBrandFromRelay() {
    let base = /^https?:$/.test(location.protocol) ? '' : null;
    const rawRelay = params.get('relay');
    if (rawRelay === 'off') base = null;
    else if (rawRelay && /^https?:\/\//i.test(rawRelay)) base = rawRelay.replace(/\/+$/, '');
    if (base === null) return;
    fetch(base + '/api/brand', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (!data || typeof data !== 'object') return;
        let changed = false;
        if (!brandState.pinnedUrl && !brandState.pinnedConfig) {
          const remote = cleanBrand(data.streamer, '');
          if (remote) { brandState.streamer = remote; changed = true; }
        }
        if (!cleanBrand(BRAND_CFG.gameName, '')) {
          const g = cleanBrand(data.gameName, '');
          if (g) { brandState.gameName = g; changed = true; }
        }
        if (!cleanAccent(BRAND_CFG.accent, '')) {
          const a = cleanAccent(data.accent, '');
          if (a) { brandState.accent = a; changed = true; }
        }
        if (changed) applyBrand();
      })
      .catch(() => {});
  }
  const flag = (name, fallback) => {
    const v = params.get(name);
    if (v === null) return fallback;
    return !/^(0|false|off|no|none)$/i.test(v.trim());
  };
  const UI = {
    hud: flag('hud', UI_CFG.hud !== false)
  };
  // Chat arena is the only mode: every viewer plays through chat.
  const CHAT_ARENA = true;
  const playerName = sanitizeName(params.get('name')) || sanitizeName(PLAYER_CFG.name) || 'Viewer';
  let playerSkin = parseInt(params.get('skin'), 10);
  if (!Number.isFinite(playerSkin)) playerSkin = parseInt(PLAYER_CFG.skin, 10) || 0;
  playerSkin = clamp(playerSkin, 0, skins.length - 1);

  // ---- DOM + canvas ----
  let killFeedBaseTop = 0;
  let toastLayoutDirty = true;
  let lastKillFeedTop = -1;
  const dom = {
    hud: byId('hud'), toasts: byId('toasts'), killFeed: byId('killFeed'), board: byId('board'), boardMeta: byId('boardMeta'),
    statLength: byId('statLength'), statRank: byId('statRank'), statBest: byId('statBest'),
    statKills: byId('statKills'), boostPanel: byId('boostPanel'), boostLabel: byId('boostLabel'),
    boostKey: byId('boostKey'), boostFill: byId('boostFill'), hint: byId('hint'),
    respawn: byId('respawn'), respawnTitle: byId('respawnTitle'), respawnSub: byId('respawnSub'),
    relayStatus: byId('relayStatus'), relayStatusText: byId('relayStatusText'),
    brandMark: byId('brandMark'), brandName: byId('brandName'),
    arenaHelp: byId('arenaHelp'), arenaCam: byId('arenaCam'), arenaPlayers: byId('arenaPlayers'),
    statLabel: byId('statLabel'), statRankLabel: byId('statRankLabel'),
    statBestLabel: byId('statBestLabel'), statKillsLabel: byId('statKillsLabel'),
    spectatePrev: byId('spectatePrev'), spectateNext: byId('spectateNext'),
    spectateName: byId('spectateName'), spectateSearch: byId('spectateSearch')
  };
  if (!UI.hud) document.documentElement.classList.add('no-hud');
  applyBrand();
  loadBrandFromRelay();
  const canvas = byId('game');
  const ctx = canvas.getContext('2d', { alpha: true });
  const view = { w: 1920, h: 1080, dpr: 1 };

  function resize() {
    view.w = Math.max(1, window.innerWidth || 1920);
    view.h = Math.max(1, window.innerHeight || 1080);
    view.dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(view.w * view.dpr));
    canvas.height = Math.max(1, Math.round(view.h * view.dpr));
    if (dom.killFeed) { refreshKillFeedBase(); layoutKillFeed(); }
  }
  resize();
  window.addEventListener('resize', resize);

  // ---- Game state ----
  let player = null;
  let bots = [];
  let cameraTarget = null;
  const viewers = new Map();
  let lastJoinToastAt = -99;
  let commandsWithoutBang = CHAT_CFG.commandsWithoutBang !== false;
  let nextSnakeId = 1;
  let nextOrbId = 1;
  let gameTime = 0;
  let ambientOrbs = 0;
  let pendingBoost = 0;
  let respawnInfo = null;
  let hintGone = false;
  const orbs = [];
  // Event dots and death dots are tracked in Sets so AI food search stays cheap.
  const eventOrbs = new Set();
  const deathOrbs = new Set();
  const particles = [];
  const respawns = [];
  const killFeed = [];
  let killFeedDirty = false;
  const stats = { best: Math.max(1, Math.floor(Number(PLAYER_CFG.startScore) || 10)), kills: 0, deaths: 0 };
  const cam = { x: 0, y: 0, zoom: 1, shake: 0 };
  const bodyGrid = new Map();
  // Spatial grids rebuilt every frame so AI and orb checks only look at nearby objects.
  const ORB_GRID_CELL = 400, HEAD_GRID_CELL = 400, ORB_SNAKE_CELL = 128, HEAD_COLL_CELL = 128;
  const orbGrid = new Map();
  // orbGrid is rebuilt only when an orb is added, eaten, or moved (not every frame).
  let orbGridDirty = true;
  const headGrid = new Map();
  const gridKey = (cx, cy) => (cx + 2048) * 4096 + (cy + 2048);
  const orbSpriteCache = new Map();
  const snakeGlowCache = new Map();
  // Reusable spatial-grid buffers: the Map is cleared and its cell arrays are reused each frame.
  const gridPools = new WeakMap();
  function beginGrid(grid) {
    let st = gridPools.get(grid);
    if (!st) { st = { lists: [], n: 0 }; gridPools.set(grid, st); }
    grid.clear();
    for (let i = 0; i < st.n; i++) st.lists[i].length = 0;
    st.n = 0;
    return st;
  }
  function pushGrid(grid, st, cell, x, y, item) {
    const k = gridKey(Math.floor(x / cell), Math.floor(y / cell));
    let arr = grid.get(k);
    if (!arr) {
      arr = st.lists[st.n] || (st.lists[st.n] = []);
      st.n++;
      grid.set(k, arr);
    }
    arr.push(item);
    return arr;
  }
  const _bodyEntries = [];
  let _bodyEntryCount = 0;
  const _snakeOrbGrid = new Map();
  // Per-snake orb reach values, recomputed once per frame instead of once per orb.
  const _orbSnakeMag = [];
  const _orbSnakeEat = [];
  const _nameWidths = new Map();
  // Scratch buffers for bot steering so each think allocates no arrays or objects.
  const _STEER_REL_A = [0.32, -0.32, 0.68, -0.68, 1.1, -1.1, 1.6, -1.6, 2.15, -2.15];
  const _STEER_REL_B = [0.55, -0.55, 1.1, -1.1, 1.75, -1.75];
  const _steerCands = [];
  const _steerRankIdx = new Int32Array(32);
  const _steerRankCand = new Float64Array(32);
  const _steerRankBase = new Float64Array(32);
  const _steerRankUpper = new Float64Array(32);
  const _hazardPool = [];
  // Collision scratch maps, cleared every frame.
  const _deaths = new Map();
  const _resolvedPairs = new Set();
  const _headColGrid = new Map();
  const input = {
    px: view.w / 2, py: view.h / 2, pointerActive: false, usingKeys: false, pointerDown: false,
    keys: { left: false, right: false, up: false, space: false }
  };

  const pointsForScore = s => Math.min(760, Math.floor(24 + Math.max(0, s) * 0.82));
  const radiusForScore = s => Math.min(36, 8.6 + Math.sqrt(Math.max(0, s)) * 0.46);
  const turnRateForRadius = r => clamp(4.9 - r * 0.075, 2.2, 4.6);
  const orbRadius = v => 3.8 + Math.sqrt(Math.max(0.1, v)) * 1.25;
  const countAlive = () => (player && player.alive ? 1 : 0) + bots.length;
  // Viewers from chat are never capped. Only bots have a cap so the game stays fast.
  const BOT_MAX_TOTAL = Math.max(1, Math.floor(Number(BOTS_CFG.maxTotal) || 120));
  const countBots = () => { let n = 0; for (let i = 0; i < bots.length; i++) if (!bots[i].isViewer) n++; return n; };
  const atBotCap = () => countBots() >= BOT_MAX_TOTAL;
  function arenaRatio() { return (R * R) / (BASE_R * BASE_R); }
  function botTarget() {
    // Filler bots shrink as real viewers join, down to a small minimum.
    const base = Math.max(0, Math.floor(Number(BOTS_CFG.count) || 0));
    const minTotal = clamp(Math.floor(cfgNum(BOTS_CFG.minTotal, 2)), 0, base);
    const per = Math.max(0, cfgNum(BOTS_CFG.replacePerViewer, 1));
    const target = base - viewers.size * per;
    return Math.max(minTotal, Math.min(BOT_MAX_TOTAL, Math.min(base, Math.round(target))));
  }
  function maxOrbsNow() {
    return Math.round(Math.max(0, Math.floor(Number(WORLD.maxOrbs) || 1600)) * arenaRatio());
  }
  function ambientTarget() {
    const base = Math.max(0, Math.floor(Number(WORLD.ambientOrbs) || 420));
    return Math.min(maxOrbsNow(), Math.round(base * arenaRatio()));
  }
  function updateArenaSize() {
    const grown = BASE_R * Math.sqrt(1 + (viewers.size * AREA_PER_VIEWER) / ARENA_AREA_0);
    R = clamp(grown, BASE_R, ARENA_MAX_RADIUS);
  }
  function fillBots() {
    let regular = 0;
    for (let i = 0; i < bots.length; i++) {
      const b = bots[i];
      if (!b.isViewer && !b.named) regular++;
    }
    const target = botTarget();
    let added = 0;
    while (regular < target && added < 2) {
      if (!spawnBot({ grace: rand(0.9, 1.6) })) break;
      regular++; added++;
    }
    // Real viewers replace filler bots: quietly remove excess filler bots.
    let removed = 0;
    for (let i = bots.length - 1; i >= 0 && regular > target && removed < 2; i--) {
      const b = bots[i];
      if (b.isViewer || b.named || b === cameraTarget) continue;
      b.alive = false;
      bots.splice(i, 1);
      regular--; removed++;
    }
  }

  function aliveSnakes() {
    const list = [];
    if (player && player.alive) list.push(player);
    for (let i = 0; i < bots.length; i++) if (bots[i].alive) list.push(bots[i]);
    return list;
  }
  function buildOrbGrid() {
    const st = beginGrid(orbGrid);
    for (let i = 0; i < orbs.length; i++) {
      const o = orbs[i];
      pushGrid(orbGrid, st, ORB_GRID_CELL, o.x, o.y, o);
    }
  }
  function buildHeadGrid() {
    const st = beginGrid(headGrid);
    for (let i = 0; i < bots.length; i++) {
      const s = bots[i];
      if (s.alive) pushGrid(headGrid, st, HEAD_GRID_CELL, s.x, s.y, s);
    }
  }
  function zoomForRadius(r) {
    const sf = clamp(Math.sqrt((view.w * view.h) / (1600 * 900)), 0.8, 1.2);
    return clamp(CAM_CFG.zoom * Math.pow(11 / Math.max(8, r), 0.45), CAM_CFG.minZoom, CAM_CFG.maxZoom) * sf;
  }

  // ---- Particles + orbs ----
  function addParticle(x, y, vx, vy, hue, life, r) {
    if (particles.length > 440) particles.shift();
    particles.push({ x, y, vx, vy, hue, life, maxLife: life, r });
  }
  function burstParticles(x, y, hue, count) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU), sp = rand(45, 230);
      addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, (hue + rand(-28, 28) + 360) % 360, rand(0.35, 0.95), rand(2, 5.2));
    }
  }
  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      const damp = Math.exp(-dt * 2.8);
      p.vx *= damp; p.vy *= damp;
    }
  }

  function addOrb(x, y, value, opts = {}) {
    const o = {
      id: nextOrbId++, x, y, value, r: opts.r || orbRadius(value), hue: ((opts.hue ?? 46) % 360 + 360) % 360,
      kind: opts.kind || 'event', phase: rand(0, TAU), vx: opts.vx || 0, vy: opts.vy || 0, dead: false,
      killId: opts.killId || 0
    };
    orbs.push(o);
    orbGridDirty = true;
    if (o.kind === 'event') eventOrbs.add(o);
    else if (o.kind === 'death') deathOrbs.add(o);
    return o;
  }
  function spawnAmbientOrb() {
    const a = rand(0, TAU), rr = Math.sqrt(Math.random()) * R * 0.965;
    const av = Array.isArray(WORLD.ambientValue) ? WORLD.ambientValue : [0.5, 1];
    const lo = Math.max(0.1, Number(av[0]) || 0.5);
    const hi = Math.max(lo, Number(av[1]) || 1);
    const value = rand(lo, hi);
    addOrb(Math.cos(a) * rr, Math.sin(a) * rr, value, { kind: 'ambient', hue: rand(0, 360) });
    ambientOrbs++;
  }
  function replenishAmbient() {
    const target = ambientTarget();
    const cap = maxOrbsNow();
    if (ambientOrbs >= target || orbs.length >= cap) return;
    const n = Math.min(Math.floor(WORLD.spawnPerFrame) || 2, target - ambientOrbs, cap - orbs.length);
    for (let i = 0; i < n; i++) spawnAmbientOrb();
  }
  // Soft boost glow for a snake, baked once per skin glow color instead of a canvas gradient per frame.
  function getSnakeGlowSprite(color) {
    let sp = snakeGlowCache.get(color);
    if (sp) return sp;
    const S = 64, half = S / 2;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(half, half, half * 0.12, half, half, half);
    grad.addColorStop(0, hexToRgba(color, 0.42));
    grad.addColorStop(0.45, hexToRgba(color, 0.16));
    grad.addColorStop(1, hexToRgba(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, S, S);
    snakeGlowCache.set(color, c);
    return c;
  }
  function getOrbSprite(hue) {
    const h = (Math.round((((hue % 360) + 360) % 360) / 8) * 8) % 360;
    let sp = orbSpriteCache.get(h);
    if (sp) return sp;
    const c = document.createElement('canvas');
    c.width = c.height = ORB_SPRITE_SIZE;
    const g = c.getContext('2d');
    const half = ORB_SPRITE_SIZE / 2;
    const glow = g.createRadialGradient(half, half, 0, half, half, half);
    glow.addColorStop(0, 'rgba(255,255,255,0.98)');
    glow.addColorStop(0.16, `hsla(${h},100%,78%,0.98)`);
    glow.addColorStop(0.30, `hsla(${h},100%,62%,0.58)`);
    glow.addColorStop(0.58, `hsla(${h},100%,55%,0.16)`);
    glow.addColorStop(1, `hsla(${h},100%,55%,0)`);
    g.fillStyle = glow;
    g.fillRect(0, 0, ORB_SPRITE_SIZE, ORB_SPRITE_SIZE);
    const core = g.createRadialGradient(half, half, 0, half, half, half * 0.22);
    core.addColorStop(0, 'rgba(255,255,255,0.95)');
    core.addColorStop(0.55, `hsla(${h},100%,85%,0.55)`);
    core.addColorStop(1, `hsla(${h},100%,80%,0)`);
    g.fillStyle = core;
    g.fillRect(0, 0, ORB_SPRITE_SIZE, ORB_SPRITE_SIZE);
    orbSpriteCache.set(h, c);
    return c;
  }

  // ---- Snake ----
  class Snake {
    constructor(opts) {
      this.id = nextSnakeId++;
      this.name = opts.name;
      this.isPlayer = !!opts.isPlayer;
      this.isViewer = !!opts.isViewer;
      this.named = !!opts.named;
      this.viewerKey = '';
      this.kills = 0;
      this.skinIndex = clamp(opts.skinIndex | 0, 0, skins.length - 1);
      this.skin = skins[this.skinIndex];
      this.score = Math.max(8, Number(opts.score) || 10);
      this.radius = radiusForScore(this.score);
      this.x = opts.x; this.y = opts.y;
      // Previous head position, used for swept collision and orb checks between frames.
      this.prevX = this.x; this.prevY = this.y;
      this.angle = opts.angle || 0;
      this.targetAngle = this.angle;
      this.alive = true;
      this.boosting = false;
      this.freeBoost = false;
      this.bonusBoost = 0;
      this.wantBoost = false;
      this.spawnGrace = opts.grace ?? 1.5;
      this.trailTimer = 0;
      this.emberTimer = 0;
      this.targetPoints = pointsForScore(this.score);
      this.path = [];
      const bx = this.x - Math.cos(this.angle) * PATH_STEP;
      const by = this.y - Math.sin(this.angle) * PATH_STEP;
      for (let i = 0; i < 38; i++) this.path.push({ x: bx - Math.cos(this.angle) * PATH_STEP * i, y: by - Math.sin(this.angle) * PATH_STEP * i });
      this.ai = null;
      this.controller = null;
      if (!this.isPlayer) {
        // Two separate behaviour systems: viewer snakes get the advanced controller,
        // and every auto-spawned lobby bot (filler or named) gets the simple one.
        this.controller = this.isViewer ? new PlayerBotController(this, opts) : new LobbyBotController(this, opts);
        this.ai = this.controller.ai;
      }
    }
  }

  function findSpawnPoint(radius, preferred) {
    let best = null, bestClear = -1;
    const prefTries = preferred ? 14 : 0;
    const total = prefTries + 28;
    for (let i = 0; i < total; i++) {
      let x, y;
      if (i < prefTries) {
        const a = rand(0, TAU), d = rand(260, 560);
        x = preferred.x + Math.cos(a) * d; y = preferred.y + Math.sin(a) * d;
        if (x * x + y * y > (R * 0.88) * (R * 0.88)) continue;
      } else {
        const a = rand(0, TAU), rr = Math.sqrt(Math.random()) * R * 0.82;
        x = Math.cos(a) * rr; y = Math.sin(a) * rr;
      }
      let clearance = R - Math.hypot(x, y);
      const list = aliveSnakes();
      for (let s = 0; s < list.length; s++) {
        const sn = list[s];
        let d = Math.hypot(sn.x - x, sn.y - y);
        for (let k = 0; k < sn.path.length; k += 6) {
          const p = sn.path[k];
          const dd = Math.hypot(p.x - x, p.y - y);
          if (dd < d) d = dd;
        }
        if (d < clearance) clearance = d;
      }
      if (clearance > bestClear) {
        bestClear = clearance; best = { x, y };
        if (clearance > radius * 6 + 70) break;
      }
    }
    return best || { x: 0, y: 0 };
  }

  function addPlayer(startScore) {
    const score = Math.max(8, Number(startScore) || 10);
    const sp = findSpawnPoint(radiusForScore(score), null);
    const ang = Math.atan2(-sp.y, -sp.x) + rand(-0.5, 0.5);
    const s = new Snake({ name: playerName, skinIndex: playerSkin, isPlayer: true, score, x: sp.x, y: sp.y, angle: ang, grace: 1.8 });
    s.bonusBoost = Math.min(WORLD.freeBoostCap, pendingBoost);
    pendingBoost = 0;
    player = s;
    cam.x = sp.x; cam.y = sp.y; cam.zoom = zoomForRadius(s.radius); cam.shake = 0;
    return s;
  }

  function availableBotName() {
    const used = new Set();
    if (player) used.add(player.name.toLowerCase());
    for (const b of bots) used.add(b.name.toLowerCase());
    for (const q of respawns) if (q.name) used.add(q.name.toLowerCase());
    const avail = NAMES.filter(n => !used.has(n.toLowerCase()));
    if (avail.length) return pick(avail);
    let base = pick(NAMES), n = 2, name = base;
    while (used.has(name.toLowerCase())) name = `${base} ${n++}`;
    return name.slice(0, 18);
  }
  function chooseSkin(name, avoid) {
    let base = hashString(name) % skins.length;
    if (skins.length > 1 && base === avoid) base = (base + 1) % skins.length;
    return base;
  }
  function spawnBot(opts = {}) {
    if (atBotCap()) return null;
    const name = opts.name || availableBotName();
    let skinIndex = opts.skinIndex;
    if (skinIndex === undefined || skinIndex === null) {
      const used = new Set(bots.map(b => b.skinIndex));
      if (player) used.add(player.skinIndex);
      const free = [];
      for (let i = 0; i < skins.length; i++) if (!used.has(i)) free.push(i);
      skinIndex = free.length ? pick(free) : Math.floor(Math.random() * skins.length);
    }
    const score = opts.score ?? rand(BOTS_CFG.minScore, BOTS_CFG.maxScore);
    const sp = findSpawnPoint(radiusForScore(score), opts.preferred || null);
    const ang = Math.atan2(-sp.y, -sp.x) + rand(-0.6, 0.6);
    const bot = new Snake({
      name, skinIndex, isPlayer: false, named: !!opts.named, score,
      x: sp.x, y: sp.y, angle: ang, grace: opts.grace ?? 1.3, boostSeconds: opts.boostSeconds || 0
    });
    bots.push(bot);
    return bot;
  }

  function updateSnake(s, dt) {
    s.prevX = s.x; s.prevY = s.y;
    s.spawnGrace = Math.max(0, s.spawnGrace - dt);
    if (s.isPlayer) {
      if (s.bonusBoost > 0) {
        s.bonusBoost = Math.max(0, s.bonusBoost - dt);
        s.boosting = true;
        s.freeBoost = true;
      } else {
        s.freeBoost = false;
        s.boosting = !!s.wantBoost && s.score > WORLD.minBoostScore;
      }
    } else if (s.bonusBoost > 0) {
      // Free boost from a sub, bits, raid, or the boost command. The AI still steers.
      s.bonusBoost = Math.max(0, s.bonusBoost - dt);
      s.boosting = true;
      s.freeBoost = true;
    } else {
      const ai = s.ai;
      if (ai && ai.boostTime > 0) {
        ai.boostTime = Math.max(0, ai.boostTime - dt);
        s.boosting = s.score > WORLD.minBoostScore;
      } else s.boosting = false;
      s.freeBoost = false;
    }

    if (s.boosting && !s.freeBoost) {
      s.score = Math.max(8, s.score - WORLD.boostDrain * (s.isViewer ? BOT_VIEWER_DRAIN : 1) * dt);
      s.trailTimer -= dt;
      if (s.trailTimer <= 0) {
        s.trailTimer = WORLD.boostDropEvery;
        dropTrailOrb(s);
      }
    } else if (!s.boosting) {
      s.trailTimer = 0;
    }

    const targetRadius = radiusForScore(s.score);
    s.radius += (targetRadius - s.radius) * Math.min(1, dt * 5);

    const diff = angleDelta(s.targetAngle, s.angle);
    const maxTurn = turnRateForRadius(s.radius) * (s.boosting ? 0.82 : 1) * (s.isPlayer ? 1 : 0.95) * (s.isViewer ? BOT_VIEWER_TURN : 1) * dt;
    s.angle = norm(s.angle + clamp(diff, -maxTurn, maxTurn));

    const speed = (s.boosting ? WORLD.boostSpeed : WORLD.baseSpeed) * (s.isPlayer ? 1 : BOTS_CFG.speed) * (s.isViewer ? BOT_VIEWER_SPEED : 1);
    s.x += Math.cos(s.angle) * speed * dt;
    s.y += Math.sin(s.angle) * speed * dt;

    let guard = 0;
    while (guard++ < 8) {
      const p0 = s.path[0];
      const dx = s.x - p0.x, dy = s.y - p0.y;
      const d = Math.hypot(dx, dy);
      if (d < PATH_STEP) break;
      s.path.unshift({ x: p0.x + (dx / d) * PATH_STEP, y: p0.y + (dy / d) * PATH_STEP });
    }
    s.targetPoints = pointsForScore(s.score);
    const maxLen = s.targetPoints + 5;
    if (s.path.length > maxLen) s.path.length = maxLen;

    if (s.boosting) {
      s.emberTimer -= dt;
      if (s.emberTimer <= 0) {
        s.emberTimer = 0.045;
        addParticle(
          s.x - Math.cos(s.angle) * s.radius, s.y - Math.sin(s.angle) * s.radius,
          -Math.cos(s.angle) * rand(30, 100) + rand(-40, 40),
          -Math.sin(s.angle) * rand(30, 100) + rand(-40, 40),
          (s.skin.hue + rand(-16, 16) + 360) % 360, rand(0.25, 0.5), rand(2, 4.5)
        );
      }
    }
  }

  function dropTrailOrb(s) {
    if (orbs.length >= maxOrbsNow()) return;
    const idx = Math.min(s.path.length - 1, Math.max(0, s.targetPoints - 1));
    const p = s.path[idx] || { x: s.x, y: s.y };
    addOrb(p.x + rand(-3, 3), p.y + rand(-3, 3), 1.0, {
      kind: 'trail', hue: s.skin.hue, r: 4.6,
      vx: -Math.cos(s.angle) * rand(16, 46) + rand(-18, 18),
      vy: -Math.sin(s.angle) * rand(16, 46) + rand(-18, 18)
    });
  }

  function spawnOrbBurst(count, action, anchorOverride) {
    let anchor = anchorOverride && anchorOverride.alive ? anchorOverride : null;
    if (!anchor && cameraTarget && cameraTarget.alive) anchor = cameraTarget;
    if (!anchor) {
      const list = aliveSnakes();
      anchor = list.length ? list[Math.floor(Math.random() * list.length)] : null;
    }
    const cx = anchor ? anchor.x : 0, cy = anchor ? anchor.y : 0;
    let centerAngle = anchor ? anchor.angle + rand(-0.35, 0.35) : rand(0, TAU);
    const probeX = cx + Math.cos(centerAngle) * 320, probeY = cy + Math.sin(centerAngle) * 320;
    if (Math.hypot(cx, cy) > R * 0.84 || Math.hypot(probeX, probeY) > R * 0.95) {
      centerAngle = Math.atan2(-cy, -cx) + rand(-0.25, 0.25);
    }
    const totalSpread = count <= 2 ? 0.35 : Math.min(TAU * 0.92, 1.15 + count * 0.07);
    const baseValue = Math.max(0.5, Number(action.value ?? 4) || 4);
    let added = 0;
    for (let i = 0; i < count; i++) {
      if (orbs.length >= maxOrbsNow()) break;
      const ringT = count > 1 ? i / (count - 1) : 0.5;
      const a = centerAngle + (ringT - 0.5) * totalSpread + rand(-0.05, 0.05);
      const dist = 155 + Math.sqrt((i + 0.7) / count) * 150 + rand(0, 16);
      let x = cx + Math.cos(a) * dist, y = cy + Math.sin(a) * dist;
      const dr = Math.hypot(x, y);
      if (dr > R * 0.955) { const k = (R * 0.955) / dr; x *= k; y *= k; }
      const hue = action.style === 'rainbow' ? (i * 47 + 15) % 360 : 46;
      const radiusScale = action.style === 'gold' ? 1.12 : action.style === 'rainbow' ? 1.04 : 1;
      const o = addOrb(x, y, baseValue, { kind: 'event', hue, r: orbRadius(baseValue) * radiusScale });
      o.vx = Math.cos(a) * rand(8, 30);
      o.vy = Math.sin(a) * rand(8, 30);
      added++;
    }
    return added;
  }

  function grantPlayerBoost(seconds) {
    const cap = Math.max(0, Number(WORLD.freeBoostCap) || 12);
    const want = Math.max(0, Number(seconds) || 0);
    if (!player || !player.alive) {
      const granted = Math.min(want, Math.max(0, cap - pendingBoost));
      pendingBoost += granted;
      return granted;
    }
    const granted = Math.min(want, Math.max(0, cap - player.bonusBoost));
    player.bonusBoost += granted;
    return granted;
  }

  function evictOldestNamed() {
    const idx = bots.findIndex(b => b.alive && b.named && !b.isViewer);
    if (idx < 0) return false;
    bots.splice(idx, 1);
    return true;
  }
  function evictOldestRegularBot() {
    const idx = bots.findIndex(b => b.alive && !b.named && !b.isViewer);
    if (idx < 0) return false;
    bots.splice(idx, 1);
    return true;
  }

  function spawnNamedSnake(rawName, boostSeconds) {
    const name = sanitizeName(rawName) || 'Guest';
    const low = name.toLowerCase();
    const existing = aliveSnakes().find(s => s.name.toLowerCase() === low);
    if (existing) {
            existing.score += 15;
      if (existing.isViewer) {
        const rec = viewers.get(existing.viewerKey);
        if (rec) grantViewerBoost(rec, Math.min(2.2, Number(boostSeconds) || 1.8));
        return { spawned: false, snake: existing, message: `Boosted ${existing.name}’s snake` };
      }
      if (existing.isPlayer) {
        return { spawned: false, snake: existing, message: `Boosted ${existing.name}` };
      }
      existing.ai.boostTime = Math.max(existing.ai.boostTime, Math.min(2.2, Number(boostSeconds) || 1.8));
      return { spawned: false, snake: existing, message: `Boosted ${existing.name}’s snake` };
    }
    if (atBotCap()) {
      // Never remove a viewer snake; only named or regular bots make room.
      if (!evictOldestNamed() && !evictOldestRegularBot()) return null;
    }
    const preferred = player && player.alive ? { x: player.x, y: player.y } : null;
    const bot = spawnBot({
      name, named: true, skinIndex: chooseSkin(name, player ? player.skinIndex : -1),
      score: 28, preferred, grace: 1.7, boostSeconds: Math.min(3, Math.max(0, Number(boostSeconds) || 0))
    });
    if (!bot) return null;
    return { spawned: true, snake: bot, message: `Named snake “${name}” joined` };
  }

  // ---- Chat arena: every viewer gets their own AI snake ----
  const CAM_HOLD = Math.max(4, Number((CFG.camera || {}).viewerHoldSeconds) || 12);
  const CAM_FOCUS_GAP = Math.max(0, Number(CAM_CFG.focusGapSeconds) || 0);
  let camViewerKey = null;
  let camSwitchAt = 0;
  let spectateId = null;
  let lastFocusSwitchAt = -99;
  function focusViewer(rec) {
    if (!rec) return;
    // With many chatters, switch at most once per focus gap so the camera stays watchable.
    const cur = cameraTarget && cameraTarget.alive ? cameraTarget : null;
    const sameSnake = !!(cur && cur.isViewer && cur.viewerKey === rec.key);
    if (CAM_FOCUS_GAP > 0 && cur && cur.isViewer && !sameSnake && gameTime - lastFocusSwitchAt < CAM_FOCUS_GAP) return;
    spectateId = null;
    camViewerKey = rec.key;
    camSwitchAt = gameTime + CAM_HOLD;
    lastFocusSwitchAt = gameTime;
  }

  function removeViewer(key) {
    const rec = viewers.get(key);
    if (!rec) return;
    if (rec.snake) {
      const idx = bots.indexOf(rec.snake);
      if (idx >= 0) bots.splice(idx, 1);
      rec.snake = null;
    }
    viewers.delete(key);
  }

  function spawnViewerSnake(rec) {
    if (!rec || viewers.get(rec.key) !== rec) return null;
    const score = Math.max(8, Number(CHAT_CFG.viewerStartScore) || 25) + Math.max(0, rec.pendingScore || 0);
    rec.pendingScore = 0;
    const preferred = cameraTarget && cameraTarget.alive ? cameraTarget : null;
    const sp = findSpawnPoint(radiusForScore(score), preferred ? { x: preferred.x, y: preferred.y } : null);
    const ang = Math.atan2(-sp.y, -sp.x) + rand(-0.45, 0.45);
    const s = new Snake({
      name: rec.name, skinIndex: chooseSkin(rec.name, -1),
      isPlayer: false, isViewer: true, named: false, score, x: sp.x, y: sp.y, angle: ang, grace: 1.7
    });
    s.viewerKey = rec.key;
    s.kills = rec.kills;
    s.bonusBoost = Math.min(Math.max(0, Number(WORLD.freeBoostCap) || 12), Math.max(0, rec.pendingBoost || 0));
    rec.pendingBoost = 0;
    bots.push(s);
    rec.snake = s;
    rec.respawnAt = 0;
    return s;
  }

  function pushJoinToast(rec) {
    if (!rec || gameTime - lastJoinToastAt < 2.5) return;
    lastJoinToastAt = gameTime;
    pushToast('keyword', 'JOINED', rec.name, 'New snake in the arena · your snake plays by itself');
  }

  function ensureViewer(rawName, opts = {}) {
    const name = sanitizeName(rawName) || 'Guest';
    const key = name.toLowerCase();
    let rec = viewers.get(key);
    let created = false;
    if (!rec) {
      rec = {
        key, name, snake: null, lastActiveAt: gameTime, joinedAt: gameTime,
        kills: 0, deaths: 0, pendingBoost: 0, pendingScore: 0,
        respawnAt: gameTime, boostReadyAt: 0, orbsReadyAt: 0, emojiReadyAt: 0, chat: null
      };
      viewers.set(key, rec);
      created = true;
      updateArenaSize();
      spawnViewerSnake(rec);
      if (opts.toast !== false) { pushJoinToast(rec); sfx('join'); }
    } else {
      rec.name = name;
      rec.lastActiveAt = gameTime;
    }
    focusViewer(rec);
    return { rec, created };
  }

  function grantViewerBoost(rec, seconds) {
    if (!rec) return 0;
    const cap = Math.max(0, Number(WORLD.freeBoostCap) || 12);
    const want = Math.max(0, Number(seconds) || 0);
    if (rec.snake && rec.snake.alive) {
      const granted = Math.min(want, Math.max(0, cap - rec.snake.bonusBoost));
      rec.snake.bonusBoost += granted;
      return granted;
    }
    const granted = Math.min(want, Math.max(0, cap - (rec.pendingBoost || 0)));
    rec.pendingBoost = (rec.pendingBoost || 0) + granted;
    return granted;
  }

  function updateViewers() {
    for (const rec of viewers.values()) {
      if (rec.snake && rec.snake.alive) continue;
      if (gameTime >= rec.respawnAt) spawnViewerSnake(rec);
    }
  }

  function pickCameraTarget() {
    const alive = aliveSnakes();
    if (!alive.length) { cameraTarget = null; return; }
    // Manual spectate: stay on the chosen snake until it dies.
    if (spectateId != null) {
      const picked = alive.find(s => s.id === spectateId);
      if (picked) { cameraTarget = picked; return; }
      spectateId = null;
    }
    // Stay on the current viewer snake while its turn lasts.
    const current = camViewerKey ? viewers.get(camViewerKey) : null;
    if (current && current.snake && current.snake.alive && gameTime < camSwitchAt) {
      cameraTarget = current.snake;
      return;
    }
    // Rotate to the next alive viewer snake after the last camera viewer.
    let nextRec = null;
    let passedKey = !camViewerKey;
    if (!passedKey) {
      for (const [k, rec] of viewers) {
        if (k === camViewerKey) { passedKey = true; continue; }
        if (passedKey && rec.snake && rec.snake.alive) { nextRec = rec; break; }
      }
    }
    if (!nextRec) {
      for (const rec of viewers.values()) {
        if (rec.snake && rec.snake.alive) { nextRec = rec; break; }
      }
    }
    if (nextRec) {
      cameraTarget = nextRec.snake;
      camViewerKey = nextRec.key;
      camSwitchAt = gameTime + CAM_HOLD;
      return;
    }
    // No viewer snake is alive right now: show the leading bot.
    let best = null, bestScore = -Infinity;
    for (let i = 0; i < alive.length; i++) {
      if (alive[i].score > bestScore) { bestScore = alive[i].score; best = alive[i]; }
    }
    cameraTarget = best;
  }

  // ---- Spectate controls (arrow buttons + name search in the browser) ----
  function sortedAliveSnakes() {
    return aliveSnakes().sort((a, b) => (b.score - a.score) || (a.id - b.id));
  }
  function stepSpectate(dir) {
    const list = sortedAliveSnakes();
    if (!list.length) return false;
    const cur = cameraTarget && cameraTarget.alive ? cameraTarget : null;
    const idx = cur ? list.indexOf(cur) : -1;
    const next = idx < 0
      ? (dir > 0 ? list[0] : list[list.length - 1])
      : list[(idx + dir + list.length) % list.length];
    if (!next) return false;
    spectateId = next.id;
    cameraTarget = next;
    return true;
  }
  function findSnakeByName(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return null;
    const list = sortedAliveSnakes();
    let hit = list.find(s => s.name.toLowerCase() === q);
    if (hit) return hit;
    hit = list.find(s => s.name.toLowerCase().indexOf(q) === 0);
    if (hit) return hit;
    return list.find(s => s.name.toLowerCase().indexOf(q) !== -1) || null;
  }
  let spectateMissTimer = null;
  function flashSpectateMiss() {
    const el = dom.spectateSearch;
    if (!el) return;
    el.classList.add('miss');
    if (spectateMissTimer) window.clearTimeout(spectateMissTimer);
    spectateMissTimer = window.setTimeout(() => { el.classList.remove('miss'); spectateMissTimer = null; }, 600);
  }

  // Viewers type commands without "!". Moderators can turn that off with "!nobang off".
  function arenaMatch(text, pattern) {
    const re = commandsWithoutBang
      ? new RegExp('^!?(?:' + pattern + ')$', 'i')
      : new RegExp('^!(?:' + pattern + ')$', 'i');
    return re.test(text);
  }
  // Overlay background: 'clear' (transparent) or a hex color like '#101820'.
  // Priority: ?bg= in the page URL, then the relay live setting, then config ui.background.
  const bgPinnedUrl = params.get('bg') !== null ? cleanBackground(params.get('bg')) : null;
  let background = bgPinnedUrl || cleanBackground(UI_CFG.background) || 'clear';
  function setBackground(value) {
    // A ?bg= value in the URL pins the background for that one overlay.
    if (bgPinnedUrl) value = bgPinnedUrl;
    const bg = cleanBackground(value) || 'clear';
    background = bg;
    try {
      document.documentElement.style.setProperty('--overlay-bg', bg === 'clear' ? 'transparent' : bg);
    } catch (err) { /* page background is optional */ }
  }
  let requireJoin = CHAT_CFG.requireJoin !== false;
  // ?join=0 (or ?join=1) in the page URL pins the join gate for one overlay.
  const joinParam = params.get('join');
  const joinPinnedUrl = joinParam === null ? null : !/^(0|false|off|no|none)$/i.test(joinParam.trim());
  // Live join-gate toggle. The relay sends { type: 'settings', requireJoin } when the
  // streamer flips the switch in the control panel. Browser mode also sends it.
  function setRequireJoin(on) {
    if (joinPinnedUrl !== null) on = joinPinnedUrl;
    requireJoin = !!on;
    try {
      if (dom && dom.arenaHelp) {
        const chip = dom.arenaHelp.querySelector('.arena-cmd');
        if (chip) chip.style.display = requireJoin ? '' : 'none';
      }
    } catch (err) { /* HUD is optional */ }
  }
  const MOD_TOGGLE_RE = /^!nobang(?:\s+(on|off))?$/i;
  const CLANKER_CHEAT_RE = /^!?\s*kill\s+all\s+clankers!?\s*$/i;
  const ARENA_COMMAND_RE = /^!?(?:play|join|start|boost|go|zoom|speed|orbs?|food|feed|snack)$/i;
  const isArenaCommand = (text) => ARENA_COMMAND_RE.test(text) || MOD_TOGGLE_RE.test(text) || CLANKER_CHEAT_RE.test(text);
  function joinedViewer(user) {
    const key = sanitizeName(user).toLowerCase();
    return key ? viewers.get(key) || null : null;
  }

  // Emoji-only chat: at least one emoji and nothing else except emoji parts and spaces.
  // Twitch native emotes come from the relay as ev.emoji === true.
  let EMOJI_ONLY_RE = null;
  let EMOJI_PICT_RE = null;
  function isEmojiOnly(text) {
    const s = String(text == null ? '' : text).trim();
    if (!s) return false;
    if (EMOJI_ONLY_RE === null) {
      try {
        EMOJI_ONLY_RE = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\uFE0F|\u200D|\u20E3|\s)+$/u;
        EMOJI_PICT_RE = /\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]/u;
      } catch (err) {
        // Older browsers without Unicode property escapes: use common emoji ranges.
        EMOJI_ONLY_RE = true;
        EMOJI_PICT_RE = null;
      }
    }
    if (EMOJI_ONLY_RE === true) {
      let hasEmoji = false;
      for (const ch of Array.from(s)) {
        const cp = ch.codePointAt(0);
        if (cp === 0xFE0F || cp === 0x200D || cp === 0x20E3 || (cp >= 0x1F3FB && cp <= 0x1F3FF) || /\s/.test(ch)) continue;
        if ((cp >= 0x1F000 && cp <= 0x1FAFF) || (cp >= 0x2600 && cp <= 0x27BF) || (cp >= 0x2300 && cp <= 0x23BF) || (cp >= 0x2B00 && cp <= 0x2BFF)) {
          hasEmoji = true;
          continue;
        }
        return false;
      }
      return hasEmoji;
    }
    return EMOJI_PICT_RE.test(s) && EMOJI_ONLY_RE.test(s);
  }

  function handleArenaChat(ev) {
    const text = String(ev.text || '').trim();
    const user = ev.user || 'Viewer';
    const toggle = MOD_TOGGLE_RE.exec(text);
    if (toggle) {
      if (!ev.mod) return { ok: true, matched: true, applied: false, ruleId: 'arena-admin', modOnly: true };
      const arg = (toggle[1] || '').toLowerCase();
      commandsWithoutBang = arg === 'on' ? true : arg === 'off' ? false : !commandsWithoutBang;
      sfx('toggle');
      const details = [commandsWithoutBang ? 'Commands now work without !' : 'Commands now need ! again'];
      return { ok: true, matched: true, applied: true, ruleId: 'arena-admin', label: 'MOD', headline: user, details };
    }
    if (CLANKER_CHEAT_RE.test(text)) {
      // Cheat code: kill every bot snake only (never a viewer snake) and give all
      // of the killed bots' points to the chatter who typed it.
      const info = ensureViewer(user);
      const rec = info ? info.rec : null;
      if (!rec) return { ok: true, matched: true, applied: false, ruleId: 'arena-cheat' };
      rec.lastActiveAt = gameTime;
      focusViewer(rec);
      const killer = rec.snake && rec.snake.alive ? rec.snake : null;
      const targets = bots.filter(b => b && b.alive && !b.isViewer);
      let killed = 0, points = 0;
      for (let i = 0; i < targets.length; i++) {
        const b = targets[i];
        if (!b || !b.alive || b.isViewer) continue;
        points += b.score;
        killed++;
        killSnake(b, killer);
      }
      points = Math.round(points * 10) / 10;
      if (points > 0) {
        if (rec.snake && rec.snake.alive) rec.snake.score += points;
        else rec.pendingScore = Math.max(0, rec.pendingScore || 0) + points;
      }
      if (killed > 0) sfx('kill');
      const details = [
        `Killed ${killed} bot${killed === 1 ? '' : 's'}`,
        `+${formatNum(points)} points`
      ];
      return { ok: true, matched: true, applied: killed > 0 || points > 0, ruleId: 'arena-cheat', label: 'CHEAT', headline: rec.name, details };
    }
    if (arenaMatch(text, 'play|join|start')) {
      const info = ensureViewer(user);
      return { ok: true, matched: true, applied: !!info, ruleId: 'arena-join', silent: true };
    }
    if (arenaMatch(text, 'boost|go|zoom|speed')) {
      const rec = joinedViewer(user) || (requireJoin ? null : (ensureViewer(user) || {}).rec || null);
      if (!rec) return { ok: true, matched: true, applied: false, ruleId: 'arena-boost' };
      rec.lastActiveAt = gameTime;
      focusViewer(rec);
      const s = rec.snake;
      const cooldown = Math.max(0, Number(CHAT_CFG.boostCooldownSeconds) || 2.5);
      if (!s || !s.alive || s.score <= WORLD.minBoostScore || gameTime < rec.boostReadyAt) {
        return { ok: true, matched: true, applied: false, ruleId: 'arena-boost' };
      }
      const granted = grantViewerBoost(rec, CHAT_CFG.boostSeconds);
      if (granted <= 0) return { ok: true, matched: true, applied: false, ruleId: 'arena-boost' };
      rec.boostReadyAt = gameTime + cooldown;
      sfx('boost');
      const details = [`Boost +${Math.round(granted * 10) / 10}s`];
      return { ok: true, matched: true, applied: true, ruleId: 'arena-boost', label: 'BOOST', headline: rec.name, details };
    }
    if (arenaMatch(text, 'orbs?|food|feed|snack')) {
      const rec = joinedViewer(user) || (requireJoin ? null : (ensureViewer(user) || {}).rec || null);
      if (!rec) return { ok: true, matched: true, applied: false, ruleId: 'arena-orbs' };
      rec.lastActiveAt = gameTime;
      focusViewer(rec);
      const cooldown = Math.max(0, Number(CHAT_CFG.orbsCooldownSeconds) || 20);
      if (gameTime < rec.orbsReadyAt) return { ok: true, matched: true, applied: false, ruleId: 'arena-orbs' };
      const count = Math.max(1, Math.floor(Number(CHAT_CFG.orbsPerDrop) || 5));
      const feedValue = Math.max(1, Number(CHAT_CFG.feedOrbValue) || 12);
      const anchor = rec.snake && rec.snake.alive ? rec.snake : cameraTarget;
      const added = spawnOrbBurst(count, { value: feedValue, style: 'gold' }, anchor);
      if (added <= 0) return { ok: true, matched: true, applied: false, ruleId: 'arena-orbs' };
      rec.orbsReadyAt = gameTime + cooldown;
      sfx('orbs');
      const details = [`Dropped ${added} golden orb${added === 1 ? '' : 's'}`];
      return { ok: true, matched: true, applied: true, ruleId: 'arena-orbs', label: 'SNACK', headline: rec.name, details };
    }
    // Plain chat shows a bubble on an already-joined viewer's snake and moves the camera.
    // Chatters who never typed join stay out of the arena.
    if (isArenaCommand(text)) return { ok: true, matched: false };
    const bubble = text.replace(/\s+/g, ' ').slice(0, Math.max(8, Math.floor(Number(CHAT_CFG.bubbleMaxChars) || 60)));
    if (!bubble) return { ok: true, matched: false };
    let rec = joinedViewer(user);
    if (!rec && !requireJoin) { const info = ensureViewer(user); rec = info ? info.rec : null; }
    if (!rec) return { ok: true, matched: false };
    rec.lastActiveAt = gameTime;
    rec.chat = { text: bubble, at: gameTime };
    focusViewer(rec);
    // Emoji-only messages (or Twitch emote-only messages) give a bigger bonus and a short boost.
    const emojiMsg = ev.emoji === true || isEmojiOnly(text);
    if (emojiMsg && gameTime >= (rec.emojiReadyAt || 0)) {
      const emojiBonus = Math.max(0, Number(CHAT_CFG.emojiSizeBonus) || 0);
      if (emojiBonus > 0) {
        if (rec.snake && rec.snake.alive) rec.snake.score += emojiBonus;
        else rec.pendingScore = Math.max(0, rec.pendingScore || 0) + emojiBonus;
      }
      const boostSecs = Math.max(0, Number(CHAT_CFG.emojiBoostSeconds) || 0);
      const granted = boostSecs > 0 ? grantViewerBoost(rec, boostSecs) : 0;
      rec.emojiReadyAt = gameTime + Math.max(0, Number(CHAT_CFG.emojiCooldownSeconds) || 0);
      sfx('boost');
      const details = [];
      if (emojiBonus > 0) details.push(`+${Math.round(emojiBonus * 10) / 10} length`);
      if (granted > 0) details.push(`Boost +${Math.round(granted * 10) / 10}s`);
      return { ok: true, matched: true, applied: true, ruleId: 'arena-emoji', label: 'EMOJI', headline: rec.name, details };
    }
    // Every normal chat message from a joined viewer adds length to their snake.
    const sizeBonus = Math.max(0, Number(CHAT_CFG.chatSizeBonus) || 0);
    if (sizeBonus > 0) {
      if (rec.snake && rec.snake.alive) rec.snake.score += sizeBonus;
      else rec.pendingScore = Math.max(0, rec.pendingScore || 0) + sizeBonus;
    }
    return { ok: true, matched: false, sizeBonus };
  }

  let killSeq = 0;
  function dropSnakeOrbs(s, killId = 0) {
    const count = clamp(Math.round((s.score * 0.55) / 3), 5, 70);
    const value = clamp((s.score * 0.9) / count, 2.8, 10);
    const step = Math.max(1, Math.floor(s.path.length / count));
    for (let i = 0; i < count; i++) {
      if (orbs.length >= maxOrbsNow()) break;
      const p = s.path[Math.min(s.path.length - 1, i * step)] || { x: s.x, y: s.y };
      const hue = (s.skin.hue + (i % 3 === 1 ? 20 : i % 3 === 2 ? -20 : 0) + 360) % 360;
      addOrb(p.x + rand(-9, 9), p.y + rand(-9, 9), value, { kind: 'death', hue, r: orbRadius(value) * 1.03, killId });
    }
  }

  function killSnake(s, killer) {
    if (!s || !s.alive) return;
    s.alive = false;
    if (s === cameraTarget) { cam.shake = 12; sfx('death'); }
    let killId = 0;
    if (killer && killer !== s) {
      killId = ++killSeq;
      killFeed.push({
        killerName: killer.name, killerColor: killer.skin.glow,
        victimName: s.name, victimColor: s.skin.glow, at: gameTime
      });
      while (killFeed.length > KILL_FEED_MAX) killFeed.shift();
      killFeedDirty = true;
      killer.kills = (killer.kills || 0) + 1;
      if (killer.isViewer) {
        const krec = viewers.get(killer.viewerKey);
        if (krec) krec.kills++;
      }
      if (killer.alive && killer.ai && killer.isViewer) {
        // PlayerBotController only: feast on the dots from this kill before doing
        // anything else. Lobby bots have no feast behavior, so the simple lobby
        // controller is never switched into a player mode by a kill.
        // Only imminent danger can interrupt a viewer feast; hunting resumes right after.
        killer.ai.mode = 'feast';
        killer.ai.feast = { x: s.x, y: s.y, killId, size: s.score };
        // Bigger kills drop more dots, so the killer feasts longer (up to a cap).
        killer.ai.feastUntil = gameTime + Math.min(BOT_FEAST_MAX, BOT_FEAST_SECONDS + s.score * BOT_FEAST_PER_SCORE);
        killer.ai.feastStart = gameTime;
        killer.ai.target = null;
        killer.ai.risky = false;
        killer.ai.orbitDir = 0;
        killer.ai.ringClosed = false;
        killer.ai.ringAngle = 0;
        killer.ai.ringR = 0;
        killer.ai.food = null;
        killer.ai.wander = null;
        killer.ai.foodUntil = 0;
        killer.ai.huntUntil = gameTime + 0.1;
      }
      if (killer === cameraTarget) sfx('kill');
    }
    const idx = bots.indexOf(s);
    if (idx >= 0) bots.splice(idx, 1);
    if (s.isViewer) {
      const rec = viewers.get(s.viewerKey);
      if (rec) {
        rec.deaths++;
        rec.snake = null;
        rec.respawnAt = gameTime + Math.max(0.3, Number(CHAT_CFG.respawnSeconds) || 2.2);
      }
    } else if (s.isPlayer) {
      stats.deaths++;
      respawnInfo = {
        killer: killer ? killer.name : '',
        at: gameTime + Math.max(0.2, Number(PLAYER_CFG.respawnSeconds) || 1.6)
      };
      cam.shake = 12;
    } else {
      respawns.push(s.named ? {
        at: gameTime + rand(2.8, 4.8), name: s.name, named: true, skinIndex: s.skinIndex, score: 26
      } : {
        at: gameTime + rand(1.8, 4.2), named: false
      });
    }
    dropSnakeOrbs(s, killId);
    burstParticles(s.x, s.y, s.skin.hue, 22 + Math.min(24, Math.floor(s.radius)));
  }

  function respawnPlayerNow() {
    if (player && player.alive) return;
    addPlayer(Math.max(8, Number(PLAYER_CFG.startScore) || 10));
    respawnInfo = null;
    if (dom.respawn) dom.respawn.hidden = true;
  }

  // ---- Bot controllers ----
  // Two separate behaviour systems. Both share snake physics, rendering, collision,
  // spawning, and Twitch integration, but their movement decisions are independent:
  //   LobbyBotController  - simple, cheap rules for auto-spawned lobby bots.
  //   PlayerBotController - advanced rules for Twitch viewer snakes.
  function makePlayerAIState(s, opts = {}) {
    const boostSeconds = clamp(Number(opts.boostSeconds) || 0, 0, 3);
    return {
      controller: 'player',
      aggression: rand(BOT_AGGR[0], BOT_AGGR[1]),
      skill: BOT_VIEWER_SKILL,
      isViewer: true,
      // Viewer snakes always use the full advanced brain.
      cdFactor: BOT_VIEWER_BOOST_CD,
      clutchChance: Math.min(1, BOT_CLUTCH_CHANCE * BOT_VIEWER_CLUTCH),
      mode: 'food', target: null, food: null, wander: null, threat: null,
      thinkAt: Math.random() * 0.25, steerAt: Math.random() * 0.08,
      threatCheckAt: 0, fleeUntil: 0, wanderAt: 0,
      desiredAngle: s.angle, aimAngle: s.angle, lastClear: 220,
      boostTime: boostSeconds, boostCooldown: boostSeconds > 0 ? 5 : rand(2, 6),
      huntUntil: rand(1.2, 3.2),
      feast: null, feastUntil: 0, feastStart: 0, alone: false, nextHuntBoostAt: 0, orbitDir: 0, risky: false, foodUntil: 0,
      ringAngle: 0, ringLastAng: 0, ringClosed: false, ringUntil: 0, ringR: 0, ringLoop: false,
      foodDetour: null, foodStuck: 0, foodCheckAt: 0, skipOrb: null, skipUntil: 0,
      foodNext: null, foodWatchFor: null, foodAvgDist: 0, foodAvg0: 0, foodBestDist: 0, foodWatchAt: 0, foodAvgAt: 0,
      clutch: null, clutchUntil: 0, clutchCooldownUntil: 0, clutchCheckAt: 0, dodgeSide: 1, lungeCooldownUntil: 0,
      slipUntil: 0, slipDir: 1, slipReadyAt: 0
    };
  }

  function makeLobbyAIState(s, opts = {}) {
    const boostSeconds = clamp(Number(opts.boostSeconds) || 0, 0, 3);
    return {
      controller: 'lobby',
      aggression: 0,
      skill: BOT_FILLER_SKILL,
      isViewer: false,
      mode: 'wander', target: null, food: null, wander: null, threat: null,
      thinkAt: rand(0.05, 0.4), senseAt: rand(0.2, 0.9), avoidAt: rand(0.1, 0.5),
      wanderAt: 0, foodUntil: 0, fleeUntil: 0,
      avoidAngle: 0, avoidUntil: 0, avoiding: false,
      desiredAngle: s.angle, aimAngle: s.angle, lastClear: 200,
      boostTime: boostSeconds, boostCooldown: boostSeconds > 0 ? 5 : rand(2, 6),
      feast: null, feastUntil: 0, feastStart: 0, huntUntil: 0,
      orbitDir: 0, ringClosed: false, ringAngle: 0, ringR: 0, ringLoop: false, ringLastAng: 0, ringUntil: 0,
      risky: false, clutch: null, clutchUntil: 0, foodDetour: null, foodNext: null,
      foodStuck: 0, alone: false
    };
  }

  // LOBBY BOT CONTROLLER - simple, cheap, rule-based brain for auto-spawned snakes.
  // It wanders, picks a nearby dot now and then, reacts late to close snakes, sees
  // bodies only on one short straight line ahead, never hunts, and never predicts
  // enemy movement. Frequent mistakes keep lobby bots easy to defeat.
  class LobbyBotController {
    constructor(snake, opts = {}) {
      this.name = 'LobbyBotController';
      this.snake = snake;
      this.ai = makeLobbyAIState(snake, opts);
    }

    update(dt) {
      const bot = this.snake;
      const ai = this.ai;
      if (!bot || !bot.alive) return;
      ai.boostCooldown = Math.max(0, ai.boostCooldown - dt);

      // Slow decisions: wander, nearby food, and random direction changes.
      if (gameTime >= ai.thinkAt) {
        ai.thinkAt = gameTime + rand(BOT_LOBBY_THINK[0], BOT_LOBBY_THINK[1]);
        this.decide(bot, ai);
      }

      // Slow reaction to nearby snakes: only a bigger snake that is very close,
      // and only straight away from where it is now (no prediction).
      if (gameTime >= ai.senseAt) {
        ai.senseAt = gameTime + rand(BOT_LOBBY_SENSE[0], BOT_LOBBY_SENSE[1]);
        this.senseNearby(bot, ai);
      }

      // Poor collision avoidance: one short straight look ahead, late turn, and
      // often no turn at all, so lobby bots sometimes crash into bodies.
      if (gameTime >= ai.avoidAt) {
        ai.avoidAt = gameTime + rand(0.32, 0.52);
        const look = BOT_LOBBY_AVOID_LOOK;
        const clear = singleRayClear(bot, bot.x, bot.y, Math.cos(bot.angle), Math.sin(bot.angle), look, null);
        ai.avoiding = false;
        if (clear < look && Math.random() < BOT_LOBBY_AVOID_CHANCE) {
          ai.avoiding = true;
          ai.avoidAngle = norm(bot.angle + (Math.random() < 0.5 ? 1 : -1) * rand(0.7, 1.3));
          ai.avoidUntil = gameTime + rand(0.3, 0.55);
        }
      }

      let desired;
      if (ai.mode === 'flee' && ai.threat && ai.threat.alive) {
        desired = Math.atan2(bot.y - ai.threat.y, bot.x - ai.threat.x);
      } else if (ai.mode === 'food' && ai.food && !ai.food.dead) {
        desired = Math.atan2(ai.food.y - bot.y, ai.food.x - bot.x);
      } else if (ai.wander) {
        desired = Math.atan2(ai.wander.y - bot.y, ai.wander.x - bot.x);
      } else {
        desired = bot.angle;
      }
      if (ai.avoiding && gameTime < ai.avoidUntil) desired = ai.avoidAngle;

      // Clumsy wobble and a basic wall turn.
      desired = norm(desired + Math.sin(gameTime * 1.15 + bot.id * 1.9) * 0.3);
      const dc = Math.hypot(bot.x, bot.y);
      if (dc > R * 0.88) desired = Math.atan2(-bot.y, -bot.x);

      ai.desiredAngle = desired;
      ai.aimAngle = desired;
      bot.targetAngle = desired;
    }

    decide(bot, ai) {
      // A lobby bot never hunts. If a kill marked it as feasting, go back to wandering.
      if (ai.mode === 'hunt' || ai.mode === 'feast') {
        ai.mode = 'wander'; ai.food = null; ai.wander = null; ai.wanderAt = 0; ai.feast = null;
      }
      // Keep fleeing for a moment when a bigger snake is still close.
      if (ai.mode === 'flee') {
        if (gameTime < ai.fleeUntil && ai.threat && ai.threat.alive) return;
        ai.mode = 'wander'; ai.threat = null;
      }
      // Keep the current dot for a moment, then sometimes look for a nearby one.
      if (ai.mode === 'food' && ai.food && !ai.food.dead && gameTime < ai.foodUntil && Math.random() > 0.2) return;
      if (Math.random() < BOT_LOBBY_FOOD_CHANCE) {
        const orb = this.pickFood(bot);
        if (orb) {
          ai.mode = 'food'; ai.food = orb; ai.wander = null;
          ai.foodUntil = gameTime + rand(1.6, 3.4);
          return;
        }
      }
      ai.mode = 'wander'; ai.food = null;
      // Random direction changes: pick a new point now and then, or when the point is stale.
      if (!ai.wander || gameTime >= ai.wanderAt || Math.random() < 0.35) this.chooseWander(bot, ai);
    }

    chooseWander(bot, ai) {
      const a = rand(0, TAU), d = rand(160, 520);
      let wx = bot.x + Math.cos(a) * d, wy = bot.y + Math.sin(a) * d;
      const wr = Math.hypot(wx, wy);
      if (wr > R * 0.86) { const k = (R * 0.86) / wr; wx *= k; wy *= k; }
      ai.wander = { x: wx, y: wy };
      ai.wanderAt = gameTime + rand(BOT_LOBBY_WANDER[0], BOT_LOBBY_WANDER[1]);
    }

    // Simple nearest-dot pick inside a short range. No path checks, no trig scoring.
    pickFood(bot) {
      const range = BOT_LOBBY_FOOD_RANGE;
      let best = null, bestD2 = range * range;
      const g0x = Math.floor((bot.x - range) / ORB_GRID_CELL), g1x = Math.floor((bot.x + range) / ORB_GRID_CELL);
      const g0y = Math.floor((bot.y - range) / ORB_GRID_CELL), g1y = Math.floor((bot.y + range) / ORB_GRID_CELL);
      for (let gx = g0x; gx <= g1x; gx++) {
        for (let gy = g0y; gy <= g1y; gy++) {
          const arr = orbGrid.get(gridKey(gx, gy));
          if (!arr) continue;
          for (let j = 0; j < arr.length; j++) {
            const o = arr[j];
            if (o.dead) continue;
            const dx = o.x - bot.x, dy = o.y - bot.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < bestD2) { bestD2 = d2; best = o; }
          }
        }
      }
      return best;
    }

    // Slow, simple fear: only a bigger snake close by can scare a lobby bot.
    senseNearby(bot, ai) {
      const range = BOT_LOBBY_SENSE_RANGE;
      const minScore = bot.score * 1.15;
      let threat = null, bestD2 = range * range;
      const g0x = Math.floor((bot.x - range) / HEAD_GRID_CELL), g1x = Math.floor((bot.x + range) / HEAD_GRID_CELL);
      const g0y = Math.floor((bot.y - range) / HEAD_GRID_CELL), g1y = Math.floor((bot.y + range) / HEAD_GRID_CELL);
      for (let gx = g0x; gx <= g1x; gx++) {
        for (let gy = g0y; gy <= g1y; gy++) {
          const arr = headGrid.get(gridKey(gx, gy));
          if (!arr) continue;
          for (let j = 0; j < arr.length; j++) {
            const o = arr[j];
            if (o === bot || !o.alive || o.score < minScore) continue;
            const dx = o.x - bot.x, dy = o.y - bot.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < bestD2) { bestD2 = d2; threat = o; }
          }
        }
      }
      if (threat && Math.random() < 0.75) {
        ai.threat = threat;
        ai.mode = 'flee';
        ai.fleeUntil = gameTime + rand(0.5, 1.0);
        ai.food = null;
      } else if (ai.mode === 'flee' && gameTime >= ai.fleeUntil) {
        ai.mode = 'wander'; ai.threat = null;
      }
    }
  }

  function chooseWander(bot, ai) {
    // Idle snakes drift to a nearby point, not toward the middle of the map;
    // the edge pull still keeps them inside the arena.
    const a = rand(0, TAU), d = rand(280, 900);
    let wx = bot.x + Math.cos(a) * d, wy = bot.y + Math.sin(a) * d;
    const wr = Math.hypot(wx, wy);
    if (wr > R * 0.88) { const k = (R * 0.88) / wr; wx *= k; wy *= k; }
    ai.wander = { x: wx, y: wy };
    ai.wanderAt = gameTime + rand(3, 6);
    ai.mode = 'wander';
    ai.target = null;
    ai.food = null;
    ai.risky = false;
  }

  // Keep only the best few candidates in a tiny fixed-size list (descending by sc).
  function insertTop(list, item, max) {
    if (list.length >= max && item.sc <= list[list.length - 1].sc) return;
    let i = list.length;
    while (i > 0 && list[i - 1].sc < item.sc) i--;
    list.splice(i, 0, item);
    if (list.length > max) list.pop();
  }

  function pickReachable(bot, cands, limit) {
    cands.sort((a, b) => b.sc - a.sc);
    const n = Math.min(cands.length, limit);
    const ai = bot.ai;
    // An orb that was blocked for a moment is ignored for a short time so the snake re-picks.
    if (ai && ai.skipOrb && gameTime >= (ai.skipUntil || 0)) { ai.skipOrb = null; ai.skipUntil = 0; }
    const skipOrb = ai && ai.skipOrb ? ai.skipOrb : null;
    let fallback = null, fallbackRatio = 0;
    for (let i = 0; i < n; i++) {
      const c = cands[i];
      if (skipOrb && c.o === skipOrb) continue;
      // Check the whole line to the orb, not just the first 230 px, so a snake does not
      // pick a snack that sits behind a body wall.
      const rayLen = Math.min(520, c.d + 10);
      const clear = rayClearance(bot, c.angle, rayLen);
      if (clear >= c.d - 26) return c.o;
      const need = Math.max(24, Math.min(c.d * 0.8, 180));
      if (clear >= need) {
        const ratio = clear / Math.max(1, Math.min(c.d, rayLen));
        if (ratio > fallbackRatio) { fallback = c.o; fallbackRatio = ratio; }
      }
    }
    return fallback;
  }

  // ---- Viewer-only food pathfinding ----
  // Filler bots keep the simple closest-dot logic below. Viewer snakes use trig
  // math so they reach dots faster and never circle one dot forever.
  // cos of the heading error says how far a dot sits in front of the snake
  // (1 = dead ahead, -1 = straight behind), sin gives the sideways error, and tan
  // turns the turn angle into a path cost that grows fast for dots behind it.
  // The average distance to the last dots keeps the snake moving forward.
  function viewerOrbScore(bot, ai, o, d, ang) {
    const err = angleDelta(ang, bot.angle);
    const align = Math.cos(err);
    const lateral = Math.abs(Math.sin(err));
    const turnCost = Math.tan(Math.min(1.35, Math.abs(err))) * BOT_VIEWER_FOOD_TURN;
    const avg = ai && ai.foodAvgDist > 0 ? ai.foodAvgDist : d;
    const avgGain = 1 + clamp((avg - d) / Math.max(80, avg), -0.35, 0.35) * 0.25;
    return (o.value + 0.8) * (0.62 + 0.38 * align) * avgGain * 300 / (d + 60 + turnCost + lateral * 26);
  }

  // Pick the next dot on the way to the chosen dot: the step must mostly point
  // ahead (positive cos with the bot-to-dot direction) and stay within range.
  // Steering gives this dot a small bonus, which smooths the path between dots.
  function planFoodChain(bot, ai, first, cands, range) {
    ai.foodNext = null;
    if (!first || !cands || !cands.length || !(range > 0)) return;
    const fdx = first.x - bot.x, fdy = first.y - bot.y;
    const fd = Math.hypot(fdx, fdy) || 1;
    const cosA = fdx / fd, sinA = fdy / fd;
    let best = null, bestSc = 0;
    for (let i = 0; i < cands.length; i++) {
      const o = cands[i] && cands[i].o;
      if (!o || o === first || o.dead) continue;
      const dx = o.x - first.x, dy = o.y - first.y;
      const d = Math.hypot(dx, dy);
      if (d < 12 || d > range) continue;
      const along = dx * cosA + dy * sinA;
      const across = Math.abs(-dx * sinA + dy * cosA);
      if (along < d * 0.35) continue;
      const sc = (o.value + 0.8) / (d + across * 2 + 40);
      if (sc > bestSc) { bestSc = sc; best = o; }
    }
    ai.foodNext = best;
  }

  // Collect up to `limit` closest death dots around a snake. With only a few death dots
  // on the map it scans their small Set; with many it walks orbGrid rings outward, so the
  // work stays local even when hundreds of snakes die on a big map.
  function deathCandidates(bot, limit, maxRange, killId = 0) {
    const out = [];
    const maxRange2 = maxRange * maxRange;
    const wall = (R * 0.94) * (R * 0.94);
    const consider = (o) => {
      if (killId && o.killId !== killId) return;
      const dx = o.x - bot.x, dy = o.y - bot.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > maxRange2) return;
      if (d2 > 140 * 140 && o.x * o.x + o.y * o.y > wall) return;
      if (out.length >= limit && d2 >= out[out.length - 1].d2) return;
      let i = out.length;
      while (i > 0 && out[i - 1].d2 < d2) i--;
      out.splice(i, 0, { o, d2 });
      if (out.length > limit) out.pop();
    };
    if (deathOrbs.size <= 160) {
      for (const o of deathOrbs) consider(o);
    } else {
      const cx = Math.floor(bot.x / ORB_GRID_CELL), cy = Math.floor(bot.y / ORB_GRID_CELL);
      const maxRing = 16;
      for (let r = 0; r <= maxRing; r++) {
        if (r > 1 && (r - 1) * ORB_GRID_CELL > maxRange) break;
        if (r > 0 && out.length >= limit) {
          const gap = (r - 1) * ORB_GRID_CELL;
          if (gap * gap > out[out.length - 1].d2) break;
        }
        if (r === 0) {
          const arr = orbGrid.get(gridKey(cx, cy));
          if (arr) for (let j = 0; j < arr.length; j++) if (arr[j].kind === 'death') consider(arr[j]);
          continue;
        }
        for (let gx = cx - r; gx <= cx + r; gx++) {
          for (let side = 0; side < 2; side++) {
            const arr = orbGrid.get(gridKey(gx, side ? cy + r : cy - r));
            if (!arr) continue;
            for (let j = 0; j < arr.length; j++) if (arr[j].kind === 'death') consider(arr[j]);
          }
        }
        for (let gy = cy - r + 1; gy <= cy + r - 1; gy++) {
          for (let side = 0; side < 2; side++) {
            const arr = orbGrid.get(gridKey(side ? cx + r : cx - r, gy));
            if (!arr) continue;
            for (let j = 0; j < arr.length; j++) if (arr[j].kind === 'death') consider(arr[j]);
          }
        }
      }
      if (!out.length && deathOrbs.size <= 400) {
        for (const o of deathOrbs) consider(o);
      }
    }
    const cands = out.map(c => {
      const d = Math.sqrt(c.d2);
      return { o: c.o, d, angle: Math.atan2(c.o.y - bot.y, c.o.x - bot.x), sc: -d + Math.min(10, c.o.value) * 0.5 };
    });
    cands.sort((a, b) => b.sc - a.sc);
    return cands;
  }

  // Is any death dot from this kill still on the map?
  function hasKillOrbs(killId) {
    if (!killId) return false;
    for (const o of deathOrbs) if (o.killId === killId) return true;
    return false;
  }

  // Food priority: 1) event dots anywhere, 2) death dots anywhere (closest first),
  // 3) arena dots (ambient + boost trail) nearby. Strict order: a reachable orb in a
  // higher tier always wins, so snakes never skip a tier that has food.
  // mode: false = normal food, true = feast on our own kill (local range), 'alone' = wider local arena search.
  function findFoodFor(bot, mode) {
    const feast = mode === true;
    const alone = mode === 'alone';
    const ai = bot.ai || {};
    const viewer = !!ai.isViewer;
    const skill = ai.skill || 1;
    // A feast searches wider for big kills (the victim's body can be long), capped so
    // the scan stays local.
    const feastRange = Math.max(1150, Math.min(2600, ((bot.ai && bot.ai.feast && bot.ai.feast.size) || 0) * 14));
    const localRange = (feast ? feastRange : (alone ? BOT_ALONE_FOOD_RANGE : BOT_FOOD_RANGE)) * skill;
    const wall = (R * 0.94) * (R * 0.94);

    // Feasting: only eat the death dots from our own kill. Event dots, arena dots,
    // and other snakes' death dots do not distract a feasting snake.
    if (feast) {
      const killId = ai.feast ? ai.feast.killId : 0;
      if (!killId || !deathOrbs.size) { if (viewer) ai.foodNext = null; return null; }
      const cands = deathCandidates(bot, 6, localRange, killId);
      if (viewer) {
        for (let i = 0; i < cands.length; i++) {
          const c = cands[i];
          c.sc = viewerOrbScore(bot, ai, c.o, c.d, c.angle);
        }
      }
      const pick = pickReachable(bot, cands, 6);
      if (viewer) planFoodChain(bot, ai, pick, cands, BOT_VIEWER_FOOD_CHAIN);
      return pick;
    }

    // Tier 1: event dots (sub/bits/raid drops and feed/snack drops), anywhere on the map.
    if (eventOrbs.size) {
      const cands = [];
      for (const o of eventOrbs) {
        const dx = o.x - bot.x, dy = o.y - bot.y;
        const d2 = dx * dx + dy * dy;
        const d = Math.sqrt(d2);
        if (d > 140 && o.x * o.x + o.y * o.y > wall) continue;
        const ang = Math.atan2(dy, dx);
        const sc = viewer ? viewerOrbScore(bot, ai, o, d, ang) : (o.value + 1) * 900 / (d + 120);
        const maxCands = viewer ? 8 : 4;
        if (cands.length < maxCands || sc > cands[cands.length - 1].sc) insertTop(cands, { o, d, angle: ang, sc }, maxCands);
      }
      const pick = pickReachable(bot, cands, viewer ? 8 : 4);
      if (pick) {
        if (viewer) planFoodChain(bot, ai, pick, cands, BOT_VIEWER_FOOD_CHAIN);
        return pick;
      }
    }

    // Tier 2: death dots from any dead snake, anywhere on the map; nearest first.
    if (deathOrbs.size) {
      const cands = deathCandidates(bot, viewer ? 8 : 6, Infinity);
      if (viewer) {
        for (let i = 0; i < cands.length; i++) {
          const c = cands[i];
          c.sc = viewerOrbScore(bot, ai, c.o, c.d, c.angle);
        }
      }
      const pick = pickReachable(bot, cands, viewer ? 8 : 6);
      if (pick) {
        if (viewer) planFoodChain(bot, ai, pick, cands, BOT_VIEWER_FOOD_CHAIN);
        return pick;
      }
    }

    // Tier 3: arena dots near the snake (ambient spawns and boost trail dots).
    const scored = [];
    const range2 = localRange * localRange;
    const g0x = Math.floor((bot.x - localRange) / ORB_GRID_CELL), g1x = Math.floor((bot.x + localRange) / ORB_GRID_CELL);
    const g0y = Math.floor((bot.y - localRange) / ORB_GRID_CELL), g1y = Math.floor((bot.y + localRange) / ORB_GRID_CELL);
    for (let gx = g0x; gx <= g1x; gx++) {
      for (let gy = g0y; gy <= g1y; gy++) {
        const arr = orbGrid.get(gridKey(gx, gy));
        if (!arr) continue;
        for (let j = 0; j < arr.length; j++) {
          const o = arr[j];
          if (o.kind !== 'ambient' && o.kind !== 'trail') continue;
          const dx = o.x - bot.x, dy = o.y - bot.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > range2) continue;
          const d = Math.sqrt(d2);
          // Skip snacks pressed against the outer wall unless they are very close.
          if (d > 140 && o.x * o.x + o.y * o.y > wall) continue;
          const ang = Math.atan2(dy, dx);
          const sc = viewer ? viewerOrbScore(bot, ai, o, d, ang) : (o.value + 0.8) * 210 / (d + 85);
          const maxCands = viewer ? 16 : 12;
          if (scored.length < maxCands || sc > scored[scored.length - 1].sc) insertTop(scored, { o, d, angle: ang, sc }, maxCands);
        }
      }
    }
    const pick = pickReachable(bot, scored, Math.min(10, 8 + Math.round((skill - 1) * 4)));
    if (viewer) planFoodChain(bot, ai, pick, scored, BOT_VIEWER_FOOD_CHAIN);
    return pick;
  }

  function findHuntTarget(bot) {
    const skill = (bot.ai && bot.ai.skill) || 1;
    const huntRange = BOT_HUNT_RANGE * skill;
    const range2 = huntRange * huntRange;
    const lead = BOT_INTERCEPT_LEAD * skill;
    let best = null, bestScore = 0;
    const g0x = Math.floor((bot.x - huntRange) / HEAD_GRID_CELL), g1x = Math.floor((bot.x + huntRange) / HEAD_GRID_CELL);
    const g0y = Math.floor((bot.y - huntRange) / HEAD_GRID_CELL), g1y = Math.floor((bot.y + huntRange) / HEAD_GRID_CELL);
    for (let gx = g0x; gx <= g1x; gx++) {
      for (let gy = g0y; gy <= g1y; gy++) {
        const arr = headGrid.get(gridKey(gx, gy));
        if (!arr) continue;
        for (let j = 0; j < arr.length; j++) {
          const s = arr[j];
          if (s === bot || !s.alive) continue;
          // Only hunt prey smaller than us.
          if (s.score > bot.score * 0.97) continue;
          if (s.spawnGrace > 0.35) continue;
          const dx = s.x - bot.x, dy = s.y - bot.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 85 * 85 || d2 > range2) continue;
          const d = Math.sqrt(d2);
          if (s.x * s.x + s.y * s.y > (R - 70) * (R - 70)) continue;
          // Charge prey that is heading straight at us only if we would win the head-on by size.
          const preyToBot = Math.atan2(bot.y - s.y, bot.x - s.x);
          const charging = Math.cos(angleDelta(preyToBot, s.angle));
          if (charging > Math.cos(0.5) && bot.score < s.score * HEADON_SIZE_EDGE) continue;
          const tSpeed = (typeof s.speed === 'number' && s.speed > 0)
            ? s.speed
            : (s.boosting ? WORLD.boostSpeed : WORLD.baseSpeed) * (s.isPlayer ? 1 : BOTS_CFG.speed);
          const ix = s.x + Math.cos(s.angle) * tSpeed * lead;
          const iy = s.y + Math.sin(s.angle) * tSpeed * lead;
          const idx = ix - bot.x, idy = iy - bot.y;
          const id = Math.hypot(idx, idy) || 1;
          const aim = Math.atan2(idy, idx);
          const front = Math.max(0, Math.cos(angleDelta(aim, bot.angle)));
          const sizeAdv = clamp((bot.score - s.score) / (bot.score + 35), 0, 1);
          let sc = (0.8 + sizeAdv * 2.0) * (1 + front * 0.35) * 300 / (d + 150) + (s.isViewer ? 0.06 : 0);
          // Viewers look for bot prey first, and bots look for viewer prey last, so viewer
          // snakes keep the upper hand.
          if (bot.isViewer && !s.isViewer) sc *= 1.25;
          else if (!bot.isViewer && s.isViewer) sc *= 0.35;
          // Bigger snakes like prey they can circle: smaller and away from the wall.
          if (bot.score >= s.score * encircleEdgeFor(bot, s) && s.x * s.x + s.y * s.y < (R * 0.78) * (R * 0.78)) sc *= 1.12;
          if (sc <= bestScore) continue;
          // Need a safe path toward the intercept point (ignore the prey's own body).
          const look = Math.min(260, Math.max(90, id * 0.8));
          const clear = rayClearance(bot, aim, look, s);
          if (clear < Math.min(140, Math.max(45, id * 0.45))) continue;
          bestScore = sc; best = s;
        }
      }
    }
    return best;
  }

  // Smaller snakes take a risk: hunt a bigger snake by cutting across its front.
  function findRiskyTarget(bot) {
    const skill = (bot.ai && bot.ai.skill) || 1;
    const range = BOT_RISKY_RANGE * skill;
    const range2 = range * range;
    const minScore = bot.score * BOT_RISKY_MIN_EDGE;
    const lead = BOT_INTERCEPT_LEAD * skill * 1.25;
    const wall = (R - 70) * (R - 70);
    let best = null, bestSc = 0;
    const g0x = Math.floor((bot.x - range) / HEAD_GRID_CELL), g1x = Math.floor((bot.x + range) / HEAD_GRID_CELL);
    const g0y = Math.floor((bot.y - range) / HEAD_GRID_CELL), g1y = Math.floor((bot.y + range) / HEAD_GRID_CELL);
    for (let gx = g0x; gx <= g1x; gx++) {
      for (let gy = g0y; gy <= g1y; gy++) {
        const arr = headGrid.get(gridKey(gx, gy));
        if (!arr) continue;
        for (let j = 0; j < arr.length; j++) {
          const s = arr[j];
          if (s === bot || !s.alive) continue;
          if (s.score < minScore) continue;
          if (s.spawnGrace > 0.35) continue;
          const dx = s.x - bot.x, dy = s.y - bot.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 120 * 120 || d2 > range2) continue;
          if (s.x * s.x + s.y * s.y > wall) continue;
          const d = Math.sqrt(d2);
          // Strongly prefer the largest snake; distance only nudges the choice.
          const sc = (Math.min(s.score, 900) + 40) * (1 + 360 / (d + 280));
          if (sc <= bestSc) continue;
          const tSpeed = (typeof s.speed === 'number' && s.speed > 0)
            ? s.speed
            : (s.boosting ? WORLD.boostSpeed : WORLD.baseSpeed) * (s.isPlayer ? 1 : BOTS_CFG.speed);
          const ix = s.x + Math.cos(s.angle) * tSpeed * lead;
          const iy = s.y + Math.sin(s.angle) * tSpeed * lead;
          const idx = ix - bot.x, idy = iy - bot.y;
          const id = Math.hypot(idx, idy) || 1;
          const aim = Math.atan2(idy, idx);
          const look = Math.min(300, Math.max(100, id * 0.8));
          const clear = rayClearance(bot, aim, look, s);
          if (clear < Math.min(150, Math.max(50, id * 0.45))) continue;
          bestSc = sc; best = s;
        }
      }
    }
    return best;
  }

  function findThreat(bot) {
    const ai = bot.ai;
    const baseRange = (BOT_FEAR_RANGE - ai.aggression * 40) / (ai.skill || 1);
    let best = null, bestScore = 0;
    const searchR = baseRange * 1.45;
    const g0x = Math.floor((bot.x - searchR) / HEAD_GRID_CELL), g1x = Math.floor((bot.x + searchR) / HEAD_GRID_CELL);
    const g0y = Math.floor((bot.y - searchR) / HEAD_GRID_CELL), g1y = Math.floor((bot.y + searchR) / HEAD_GRID_CELL);
    for (let gx = g0x; gx <= g1x; gx++) {
      for (let gy = g0y; gy <= g1y; gy++) {
        const arr = headGrid.get(gridKey(gx, gy));
        if (!arr) continue;
        for (let j = 0; j < arr.length; j++) {
          const s = arr[j];
          if (s === bot || !s.alive) continue;
          // A smaller snake on a risky hunt does not run from its own target.
          if (ai.mode === 'hunt' && ai.risky && ai.target && s === ai.target) continue;
          const ratio = s.score / Math.max(1, bot.score);
          if (ratio < BOT_FEAR_RATIO) continue;
          const dx = s.x - bot.x, dy = s.y - bot.y;
          const d = Math.hypot(dx, dy);
          // Viewer snakes spot a ring forming around them from farther away, so they can
          // boost out through the gap before it closes.
          const ringed = ai.isViewer && s.ai && s.ai.orbitDir !== 0 && s.ai.target === bot;
          if (d > baseRange * Math.min(1.45, ratio) && !(ringed && d < BOT_ENCIRCLE_RANGE * 1.1)) continue;
          const headingToBot = Math.cos(angleDelta(Math.atan2(bot.y - s.y, bot.x - s.x), s.angle));
          const sc = ratio * (1 + Math.max(0, headingToBot) * 0.9) * 220 / (d + 70);
          if (sc > bestScore) { bestScore = sc; best = s; }
        }
      }
    }
    return best;
  }

  function singleRayClear(s, sx, sy, cos, sin, maxDist, ignore) {
    const headReach = s.radius * HEAD_BODY_HEAD_FACTOR + 11;
    const limit = R - 16;
    const limit2 = limit * limit;
    for (let d = 14; d <= maxDist; d += 11) {
      const px = sx + cos * d, py = sy + sin * d;
      if (px * px + py * py > limit2) return d;
      const cx = Math.floor(px / CELL), cy = Math.floor(py / CELL);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const arr = bodyGrid.get((cx + ox + 2048) * 4096 + (cy + oy + 2048));
          if (!arr) continue;
          for (let k = 0; k < arr.length; k++) {
            const e = arr[k];
            if (e.snake === s || e.snake === ignore || !e.snake.alive) continue;
            const rad = headReach + e.r * HEAD_BODY_BODY_FACTOR;
            const dx = px - e.x, dy = py - e.y;
            if (dx * dx + dy * dy < rad * rad) return d;
          }
        }
      }
    }
    return maxDist;
  }

  function rayClearance(s, angle, maxDist, ignore) {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const shoulder = s.radius * 0.64 + 4;
    const ox = -sin * shoulder, oy = cos * shoulder;
    let clear = singleRayClear(s, s.x, s.y, cos, sin, maxDist, ignore);
    if (clear < 24) return clear;
    const maxSide = Math.min(maxDist, clear + shoulder);
    const left = singleRayClear(s, s.x + ox, s.y + oy, cos, sin, maxSide, ignore);
    if (left < clear) clear = left;
    if (clear < 24) return clear;
    const right = singleRayClear(s, s.x - ox, s.y - oy, cos, sin, maxSide, ignore);
    return right < clear ? right : clear;
  }

  // True only when a bigger snake is close enough to hit us right now (used while feasting).
  function isImminentDanger(bot, threat) {
    const dx = bot.x - threat.x, dy = bot.y - threat.y;
    const d2 = dx * dx + dy * dy;
    const close = bot.radius + threat.radius + 48;
    if (d2 < close * close) return true;
    const cos = Math.cos(threat.angle), sin = Math.sin(threat.angle);
    const along = dx * cos + dy * sin;
    const lateral = Math.abs(-dx * sin + dy * cos);
    return along > -20 && along < 260 + threat.radius * 2 && lateral < threat.radius + bot.radius + 46;
  }

  // PLAYER BOT CONTROLLER - advanced brain for Twitch viewer snakes.
  // It seeks food with trig scoring, detects surrounding snakes, avoids collisions,
  // hunts smaller snakes and encircles them, flees and escapes danger, and boosts.
  // Occasional small steering slips keep it human-like.
  class PlayerBotController {
    constructor(snake, opts = {}) {
      this.name = 'PlayerBotController';
      this.snake = snake;
      this.ai = makePlayerAIState(snake, opts);
    }

    update(dt) {
    const bot = this.snake;
    const ai = this.ai;
    ai.boostCooldown = Math.max(0, ai.boostCooldown - dt);
    if (ai.clutch && gameTime >= ai.clutchUntil) ai.clutch = null;

    // Look for bigger snakes that are close enough to cut us off.
    if (gameTime >= ai.threatCheckAt) {
      ai.threatCheckAt = gameTime + 0.15;
      const threat = findThreat(bot);
      // A feasting snake only runs when it is about to be hit; otherwise it keeps eating its kill.
      if (threat && (ai.mode !== 'feast' || isImminentDanger(bot, threat))) {
        const fresh = ai.mode !== 'flee';
        ai.threat = threat;
        if (fresh) {
          ai.mode = 'flee';
          ai.fleeUntil = gameTime + rand(0.7, 1.25);
          ai.target = null;
          ai.orbitDir = 0;
          ai.ringClosed = false;
          ai.ringAngle = 0;
          ai.risky = false;
          ai.huntUntil = Math.max(ai.huntUntil, gameTime + rand(1.1, 2.2));
        } else {
          ai.fleeUntil = Math.max(ai.fleeUntil, gameTime + 0.35);
        }
      } else if (!threat && ai.mode === 'flee') {
        ai.threat = null;
        if (gameTime >= ai.fleeUntil) {
          ai.mode = ai.feast && gameTime < ai.feastUntil ? 'feast' : 'food';
          ai.target = null; ai.food = null; ai.risky = false;
          ai.clutch = null;
        }
      }
    }

    if (gameTime >= ai.thinkAt) {
      ai.thinkAt = gameTime + rand(BOT_THINK_SEC[0], BOT_THINK_SEC[1]) / (ai.skill || 1);

      // Occasional small mistake: a brief steering slip, then a cooldown.
      if (gameTime >= (ai.slipReadyAt || 0) && Math.random() < BOT_VIEWER_MISTAKE_CHANCE) {
        ai.slipUntil = gameTime + 0.22;
        ai.slipDir = Math.random() < 0.5 ? 1 : -1;
        ai.slipReadyAt = gameTime + rand(3, 7);
      }

      // Are we alone? With no other snake close by, bots stop hunting and sweep for orbs.
      let alone = true;
      const aloneR2 = BOT_ALONE_RADIUS * BOT_ALONE_RADIUS;
      {
        const ag0x = Math.floor((bot.x - BOT_ALONE_RADIUS) / HEAD_GRID_CELL), ag1x = Math.floor((bot.x + BOT_ALONE_RADIUS) / HEAD_GRID_CELL);
        const ag0y = Math.floor((bot.y - BOT_ALONE_RADIUS) / HEAD_GRID_CELL), ag1y = Math.floor((bot.y + BOT_ALONE_RADIUS) / HEAD_GRID_CELL);
        for (let gx = ag0x; gx <= ag1x && alone; gx++) {
          for (let gy = ag0y; gy <= ag1y && alone; gy++) {
            const arr = headGrid.get(gridKey(gx, gy));
            if (!arr) continue;
            for (let i = 0; i < arr.length; i++) {
              const o = arr[i];
              if (o === bot || !o.alive) continue;
              const ax = o.x - bot.x, ay = o.y - bot.y;
              if (ax * ax + ay * ay < aloneR2) { alone = false; break; }
            }
          }
        }
      }
      ai.alone = alone;

      // Track how far the head has swept around the prey. A nearly full sweep means
      // the body now loops around it, so the ring is closed.
                if (ai.mode === 'hunt' && ai.target && ai.target.alive && ai.orbitDir !== 0 && !ai.risky &&
          ai.target.score * encircleEdgeFor(bot, ai.target) <= bot.score) {
        const angNow = Math.atan2(bot.y - ai.target.y, bot.x - ai.target.x);
        const sweep = angleDelta(angNow, ai.ringLastAng) * ai.orbitDir;
        // A boosted step can cross more than half the ring between decisions. Count a
        // capped part of it instead of dropping it, so a fast wrap still closes the ring.
        if (sweep > 0) ai.ringAngle += Math.min(sweep, 2.6);
        ai.ringLastAng = angNow;
        // Viewers read the ring faster and close it much earlier.
        const closeAt = BOT_ENCIRCLE_CLOSE_ANGLE * (ai.isViewer ? 0.75 : 1);
        if (!ai.ringClosed && ai.ringAngle >= closeAt) ai.ringClosed = true;
      } else if (ai.orbitDir === 0) {
        ai.ringAngle = 0; ai.ringClosed = false;
      }

      if (ai.mode !== 'flee') {
        if (ai.mode === 'feast') {
          // Kill dots still on the map? Keep feasting until the hard cap.
          if (ai.feast && gameTime >= ai.feastUntil) {
            const feastElapsed = gameTime - (ai.feastStart || 0);
            if (feastElapsed < BOT_FEAST_MAX && hasKillOrbs(ai.feast.killId)) {
              ai.feastUntil = Math.min((ai.feastStart || 0) + BOT_FEAST_MAX, gameTime + 1.2);
            }
          }
          if (gameTime >= ai.feastUntil || !ai.feast) {
            ai.mode = 'food'; ai.feast = null; ai.target = null; ai.food = null; ai.wander = null; ai.risky = false;
          } else {
            ai.target = null; ai.risky = false;
            if (ai.food && ai.food.dead) ai.food = null;
            if (!ai.food || gameTime >= (ai.foodUntil || 0)) {
              ai.food = findFoodFor(bot, true);
              ai.foodUntil = gameTime + 0.35;
            }
            if (!ai.food && !hasKillOrbs(ai.feast.killId)) {
              // All dots from our kill are gone: leave the feast and hunt again.
              ai.mode = 'food'; ai.feast = null; ai.target = null; ai.food = null; ai.wander = null; ai.risky = false;
              ai.foodUntil = 0;
              ai.huntUntil = Math.min(ai.huntUntil || 0, gameTime + 0.1);
            } else if (ai.food) {
              ai.wander = null;
            } else {
              const fdx = ai.feast.x - bot.x, fdy = ai.feast.y - bot.y;
              if (Math.hypot(fdx, fdy) > 60) {
                ai.wander = { x: ai.feast.x, y: ai.feast.y };
              } else {
                const a = rand(0, TAU), d = rand(40, 220);
                let wx = ai.feast.x + Math.cos(a) * d, wy = ai.feast.y + Math.sin(a) * d;
                const wr = Math.hypot(wx, wy);
                if (wr > R * 0.9) { const k = (R * 0.9) / wr; wx *= k; wy *= k; }
                ai.wander = { x: wx, y: wy };
              }
              ai.wanderAt = gameTime + 0.8;
            }
          }
        } else {
          // All snakes hunt first, even when no other snake is close; when alone
          // and nothing is huntable, they eat dots in a wider range.
          const huntingBase = ai.mode === 'hunt' && ai.target && ai.target.alive &&
            (!ai.risky || ai.target.score >= bot.score * BOT_RISKY_MIN_EDGE);
          // A bigger snake that is circling its prey stays on the hunt until the prey
          // dies (or gets away), up to encircleMaxSeconds per wrap.
          if (huntingBase && ai.orbitDir !== 0 && !ai.risky && ai.target.score * encircleEdgeFor(bot, ai.target) <= bot.score) {
            const td = Math.hypot(ai.target.x - bot.x, ai.target.y - bot.y);
            if (td <= BOT_ENCIRCLE_RANGE * BOT_ENCIRCLE_ESCAPE_FACTOR && gameTime < (ai.ringUntil || 0)) {
              ai.huntUntil = Math.max(ai.huntUntil, gameTime + 0.6);
            } else {
              ai.orbitDir = 0; ai.ringClosed = false; ai.ringAngle = 0;
              ai.huntUntil = Math.min(ai.huntUntil, gameTime);
            }
          }
          const hunting = huntingBase && gameTime < ai.huntUntil;
          if (!hunting) {
            if (ai.mode === 'hunt') {
              // The hunt ended: take a short rest before hunting again.
              ai.target = null; ai.mode = 'food'; ai.orbitDir = 0; ai.risky = false;
              ai.ringClosed = false; ai.ringAngle = 0;
              ai.huntUntil = gameTime + rand(BOT_HUNT_CD[0], BOT_HUNT_CD[1]);
            }
            const huntReady = gameTime >= ai.huntUntil;
            let hunt = null;
            if (huntReady) {
              const aggroEff = clamp(ai.aggression * (ai.skill || 1), 0, 1);
              // Dumb bots often skip a hunt and just eat dots. Viewers always hunt when they can.
              const huntChance = clamp(BOT_HUNT_CHANCE_BASE + aggroEff * BOT_HUNT_CHANCE_AGGRO, 0, 1) *
                (ai.isViewer ? 1 : clamp(0.3 + (ai.skill || 1), 0, 1));
              if (Math.random() < huntChance) hunt = findHuntTarget(bot);
            }
            if (hunt) {
              // Kills first: a normal hunt on smaller prey.
              ai.mode = 'hunt'; ai.target = hunt; ai.risky = false;
              ai.huntUntil = gameTime + rand(BOT_HUNT_SEC[0], BOT_HUNT_SEC[1]);
              ai.food = null; ai.wander = null; ai.orbitDir = 0;
              ai.ringClosed = false; ai.ringAngle = 0;
            } else {
              // No normal prey. Smaller snakes flip a coin: hunt the biggest snake, or farm dots.
              let risky = null;
              if (huntReady && BOT_RISKY_CHANCE > 0 && Math.random() < BOT_RISKY_CHANCE * (ai.isViewer ? 1 : clamp(ai.skill || 1, 0, 1))) risky = findRiskyTarget(bot);
              if (risky) {
                ai.mode = 'hunt'; ai.target = risky; ai.risky = true;
                if (ai.threat === risky) ai.threat = null;
                ai.huntUntil = gameTime + rand(BOT_HUNT_SEC[0], BOT_HUNT_SEC[1]);
                ai.food = null; ai.wander = null; ai.orbitDir = 0;
                ai.ringClosed = false; ai.ringAngle = 0;
              } else {
                if (huntReady) {
                  ai.risky = false; ai.target = null;
                  ai.huntUntil = gameTime + rand(BOT_HUNT_CD[0], BOT_HUNT_CD[1]);
                }
                if (ai.food && ai.food.dead) ai.food = null;
                if (!(ai.mode === 'wander' && ai.wander && gameTime < ai.wanderAt)) {
                  // Keep a valid food target for a moment so snakes do not rescan every think.
                  if (!ai.food || gameTime >= (ai.foodUntil || 0)) {
                    ai.food = findFoodFor(bot, alone ? 'alone' : false);
                    ai.foodUntil = gameTime + (0.45 + Math.random() * 0.25) / Math.max(0.5, (ai.skill || 1) * 0.75);
                  }
                  if (ai.food) { ai.mode = 'food'; ai.target = null; ai.wander = null; }
                  else chooseWander(bot, ai);
                }
              }
            }
          }
        }
      }
    }

    // Clutch moves: short, risky plays that only trigger when the danger is close.
    const dc = Math.hypot(bot.x, bot.y);
    const margin = R - dc;
    if (ai.mode === 'flee' && ai.threat && ai.threat.alive) {
      const t = ai.threat;
      const tdx = bot.x - t.x, tdy = bot.y - t.y;
      const dThreat = Math.hypot(tdx, tdy);
      const headingToUs = Math.abs(angleDelta(Math.atan2(tdy, tdx), t.angle));
      if (margin < BOT_CLUTCH_ESCAPE_MARGIN && dThreat < 260) {
        // Cornered at the wall: slide out along the wall instead of crashing into it.
        ai.clutch = 'escape';
        ai.clutchUntil = gameTime + 0.25;
      } else if (gameTime >= ai.clutchCheckAt) {
        ai.clutchCheckAt = gameTime + 0.15;
        if (gameTime >= ai.clutchCooldownUntil && dThreat < 300 && headingToUs < 0.7 && Math.random() < (ai.clutchChance ?? BOT_CLUTCH_CHANCE)) {
          // Matador juke: cross the bigger snake's nose sideways at the last moment.
          const cross = Math.cos(t.angle) * tdy - Math.sin(t.angle) * tdx;
          ai.dodgeSide = cross >= 0 ? 1 : -1;
          ai.clutch = 'matador';
          ai.clutchUntil = gameTime + BOT_CLUTCH_SEC + 0.15;
          ai.clutchCooldownUntil = gameTime + rand(BOT_CLUTCH_CD[0], BOT_CLUTCH_CD[1]) * (ai.cdFactor || 1);
        }
      }
      if (ai.clutch && gameTime < ai.clutchUntil && ai.boostTime <= 0 && bot.score > WORLD.minBoostScore + 2 &&
          ((ai.clutch === 'matador' && ai.lastClear > 55) || (ai.clutch === 'escape' && ai.lastClear > 50))) {
        ai.boostTime = Math.max(ai.boostTime, BOT_CLUTCH_SEC);
        ai.boostCooldown = Math.max(ai.boostCooldown, 1.5);
      }
    }

    // Viewer-only: watch the average distance to the chosen dot. If a viewer does
    // not get closer for a while (for example a dot just behind it, or a race it
    // cannot win), it drops that dot for a moment and picks another one, so it
    // never circles food forever. Filler bots keep their dumb picking.
    if (ai.isViewer && (ai.mode === 'food' || ai.mode === 'feast') && ai.food) {
      const fdx = ai.food.x - bot.x, fdy = ai.food.y - bot.y;
      const fd = Math.hypot(fdx, fdy);
      if (ai.foodWatchFor !== ai.food) {
        ai.foodWatchFor = ai.food;
        ai.foodAvgDist = fd;
        ai.foodAvg0 = fd;
        ai.foodBestDist = fd;
        ai.foodWatchAt = gameTime + 0.35;
        ai.foodAvgAt = gameTime;
      }
      if (gameTime >= ai.foodWatchAt) {
        ai.foodWatchAt = gameTime + 0.35;
        ai.foodAvgDist = ai.foodAvgDist * 0.65 + fd * 0.35;
        if (fd < ai.foodBestDist) ai.foodBestDist = fd;
        // A clear approach refreshes the average window, so long runs still count.
        if (fd < ai.foodAvg0 * 0.75) {
          ai.foodAvg0 = fd; ai.foodAvgDist = fd; ai.foodBestDist = fd; ai.foodAvgAt = gameTime;
        }
        const elapsed = gameTime - ai.foodAvgAt;
        const noProgress = elapsed > BOT_VIEWER_FOOD_LAG * 0.6 && fd > ai.foodBestDist + 18;
        const avgStuck = elapsed > BOT_VIEWER_FOOD_LAG && ai.foodAvgDist > ai.foodAvg0 * 0.94;
        if (noProgress || avgStuck) {
          ai.skipOrb = ai.food;
          ai.skipUntil = gameTime + BOT_VIEWER_FOOD_SKIP;
          ai.food = null;
          ai.foodNext = null;
          ai.foodDetour = null;
          ai.foodUntil = 0;
          ai.foodStuck = 0;
          ai.foodWatchFor = null;
        }
      }
    }

    let desired = bot.angle;
    if (ai.mode === 'flee' && ai.threat && ai.threat.alive) {
      const t = ai.threat;
      const away = Math.atan2(bot.y - t.y, bot.x - t.x);
      const rel = angleDelta(away, t.angle);
      desired = norm(away + (rel >= 0 ? 1 : -1) * 0.36);
      if (ai.clutch === 'matador' && gameTime < ai.clutchUntil) {
        desired = norm(t.angle + ai.dodgeSide * 1.45);
      } else if (ai.clutch === 'escape' && gameTime < ai.clutchUntil) {
        const toCenter = Math.atan2(-bot.y, -bot.x);
        const along = norm(t.angle + (rel >= 0 ? 1 : -1) * 1.2);
        desired = norm(toCenter + angleDelta(along, toCenter) * 0.45);
      }
    } else if (ai.mode === 'hunt' && ai.target && ai.target.alive) {
      const t = ai.target;
      const tSpeed = (typeof t.speed === 'number' && t.speed > 0)
        ? t.speed
        : (t.boosting ? WORLD.boostSpeed : WORLD.baseSpeed) * (t.isPlayer ? 1 : BOTS_CFG.speed);
      const bSpeed = WORLD.baseSpeed * BOTS_CFG.speed * (bot.isViewer ? BOT_VIEWER_SPEED : 1);
      const dx = t.x - bot.x, dy = t.y - bot.y;
      const d = Math.hypot(dx, dy);
      const dirx = Math.cos(t.angle), diry = Math.sin(t.angle);
      const riskyHunt = !!ai.risky;
      const bigger = !riskyHunt && bot.score >= t.score * encircleEdgeFor(bot, t);
      const along = (bot.x - t.x) * dirx + (bot.y - t.y) * diry;
      const side = (bot.x - t.x) * (-diry) + (bot.y - t.y) * dirx;
      const orbR = (bot.radius + t.radius) * BOT_ORBIT_FACTOR + 36;
      const preyWall = R - Math.hypot(t.x, t.y);
      // Can the ring fit around this prey? It must be smaller, inside ring range, and
      // away from the arena wall (there is no room to circle there).
      const ringFits = bigger && preyWall > orbR * 0.9 + 40 && dc < R * 0.8;
      let wrapping = ringFits && ai.orbitDir !== 0 && d < BOT_ENCIRCLE_RANGE * BOT_ENCIRCLE_ESCAPE_FACTOR;
      if (!wrapping && ringFits && d < BOT_ENCIRCLE_RANGE) {
        // Start the circle only once we are in front of the prey (or the prey is
        // running into us). From behind, the cut-off chase runs first so the big
        // snake gets ahead, then curls across the prey's nose.
        const headingToBot = -(dx * dirx + dy * diry) / Math.max(1, d);
        if (along > 0 || headingToBot > 0.2 || d < orbR * 0.85) {
          // Curl across the nose: start on the side we are already on and sweep
          // toward the front, so the body closes the escape path.
          ai.orbitDir = side >= 0 ? -1 : 1;
          ai.ringAngle = 0;
          ai.ringClosed = false;
          ai.ringLastAng = Math.atan2(bot.y - t.y, bot.x - t.x);
          ai.ringUntil = gameTime + BOT_ENCIRCLE_MAX_SEC * (ai.isViewer ? 1 : clamp(ai.skill || 1, 0.25, 1));
          wrapping = true;
        }
      }
      if (wrapping) {
        // Circle around the prey. The ring is sized from the snake's own body length
        // (a full loop needs circumference <= body length), and once the loop is
        // closed it tightens so the prey has less room. The head aims a step ahead
        // along the ring, toward the prey's front, and the ring center leads the
        // moving prey a little.
        const clearanceR = (bot.radius + t.radius) * 1.55 + 14;
        // The tightest ring that still leaves the two heads apart; a closed ring may squeeze
        // down to this so the trapped prey is pushed into the body.
        const tightR = (bot.radius + t.radius) * 1.02 + 7;
        const wrapR = (bot.targetPoints * PATH_STEP * BOT_ENCIRCLE_COIL) / (2 * Math.PI);
        const loopFits = wrapR >= clearanceR;
        let ringR = loopFits
          ? Math.max(clearanceR, Math.min(orbR, wrapR * (ai.ringClosed ? BOT_ENCIRCLE_TIGHTEN : 1)))
          : Math.min(orbR, clearanceR);
        if (ai.ringClosed) {
          // Squeeze the closed loop: every extra radian of sweep tightens the ring until
          // the prey's head is forced into the body. Viewers squeeze faster.
          const closeAt = BOT_ENCIRCLE_CLOSE_ANGLE * (ai.isViewer ? 0.75 : 1);
          const squeeze = clamp(1 - Math.max(0, ai.ringAngle - closeAt) * 0.085 * (ai.isViewer ? 1.8 : 1), 0.5, 1);
          ringR = Math.max(tightR, ringR * squeeze);
        }
        ai.ringR = ringR;
        ai.ringLoop = loopFits;
        const lead = Math.min(0.35, d / Math.max(120, bSpeed + tSpeed)) * (ai.skill || 1);
        const cx = t.x + dirx * tSpeed * lead, cy = t.y + diry * tSpeed * lead;
        const ang = Math.atan2(bot.y - cy, bot.x - cx);
        const step = BOT_ENCIRCLE_SWEEP * (ai.ringClosed ? 1.05 : 0.8);
        const aimA = ang + ai.orbitDir * step;
        const ox = cx + Math.cos(aimA) * ringR, oy = cy + Math.sin(aimA) * ringR;
        desired = Math.atan2(oy - bot.y, ox - bot.x);
      } else {
        ai.orbitDir = 0;
        ai.ringR = 0;
        ai.ringLoop = false;
        // Aim at the cut-off point ahead of the prey, not at where it is now.
        let lead = BOT_INTERCEPT_LEAD * (ai.skill || 1) * (riskyHunt ? 1.25 : 1);
        if (tSpeed > 0) lead = Math.min(lead, riskyHunt ? 0.95 : 0.85, Math.max(0.1, d / Math.max(100, bSpeed + tSpeed)));
        let ax = t.x + dirx * tSpeed * lead;
        let ay = t.y + diry * tSpeed * lead;
        // If we are already ahead of the prey, curve across its front to cut it off.
        // Smaller snakes on a risky hunt start the cut earlier and wider so the big snake hits their body.
        if (along > 0 && d < (riskyHunt ? 420 : 300)) {
          const off = (side >= 0 ? 1 : -1) * (bot.radius + t.radius) * (riskyHunt ? 0.55 : 0.45);
          ax += -diry * off; ay += dirx * off;
        }
        desired = Math.atan2(ay - bot.y, ax - bot.x);
      }
    } else if ((ai.mode === 'wander' || ai.mode === 'feast') && ai.wander) {
      desired = Math.atan2(ai.wander.y - bot.y, ai.wander.x - bot.x);
    } else if (ai.food) {
      const fdx = ai.food.x - bot.x, fdy = ai.food.y - bot.y;
      const fd = Math.hypot(fdx, fdy);
      const fAng = Math.atan2(fdy, fdx);
      // The detour belongs to one orb: a new target starts a fresh approach.
      if (ai.foodDetour && ai.foodDetour.orb !== ai.food) ai.foodDetour = null;
      const probe = rayClearance(bot, fAng, Math.min(fd, 190));
      const blocked = probe < Math.min(fd * 0.75, 110);
      if (gameTime >= (ai.foodCheckAt || 0)) {
        ai.foodCheckAt = gameTime + 0.15;
        if (blocked && fd > 90) {
          ai.foodStuck = (ai.foodStuck || 0) + 1;
          if (ai.foodStuck >= 2) {
            // Still blocked after two checks: skip this orb for a moment and re-pick.
            ai.skipOrb = ai.food;
            ai.skipUntil = gameTime + rand(1.2, 2.2);
            ai.food = null;
            ai.foodUntil = 0;
            ai.foodDetour = null;
            ai.foodStuck = 0;
            ai.foodWatchFor = null;
            ai.foodNext = null;
          }
        } else {
          ai.foodStuck = 0;
        }
      }
      if (!ai.food) {
        desired = bot.angle;
      } else if (!ai.foodDetour || gameTime >= ai.foodDetour.until) {
        ai.foodDetour = null;
        if (blocked) {
          // Slide around the body that blocks the orb: probe both sides and pick the
          // clearest one, preferring the side the snake already faces.
          let bestA = null, bestSc = -1;
          for (const rel of [0.6, -0.6, 1.0, -1.0, 1.45, -1.45]) {
            const a = norm(fAng + rel);
            let sc = rayClearance(bot, a, 170);
            if (Math.cos(angleDelta(a, bot.angle)) > 0.2) sc *= 1.25;
            if (sc > bestSc) { bestSc = sc; bestA = a; }
          }
          if (bestA !== null && bestSc > 35) {
            ai.foodDetour = { angle: bestA, side: angleDelta(bestA, fAng) >= 0 ? 1 : -1, until: gameTime + rand(0.28, 0.45), orb: ai.food };
          }
        }
        desired = ai.foodDetour ? ai.foodDetour.angle : fAng;
      } else {
        desired = ai.foodDetour.angle;
      }
      if (ai.isViewer && !ai.foodDetour && ai.food) {
        if (ai.foodNext && !ai.foodNext.dead && fd < bot.radius + 40) {
          // Viewer path: when the first dot is almost eaten, curve toward the next
          // dot in the chain so the snake keeps moving between dots.
          const nAng = Math.atan2(ai.foodNext.y - bot.y, ai.foodNext.x - bot.x);
          if (ai.foodNext.x * ai.foodNext.x + ai.foodNext.y * ai.foodNext.y < (R * 0.94) * (R * 0.94)) {
            desired = norm(desired + angleDelta(nAng, desired) * clamp(1 - fd / (bot.radius + 40), 0, 1) * 0.65);
          }
        }
        // Smooth arc to the dot: tan of half the heading error gives the sideways
        // correction, so the head curves onto the dot instead of overshooting it.
        const err = angleDelta(fAng, bot.angle);
        if (Math.abs(err) > 0.18) {
          const tanHalf = Math.tan(clamp(err * 0.5, -1.1, 1.1));
          const side = clamp(tanHalf * 26, -46, 46);
          const ax = ai.food.x - Math.sin(fAng) * side;
          const ay = ai.food.y + Math.cos(fAng) * side;
          desired = Math.atan2(ay - bot.y, ax - bot.x);
        }
      }
      if (ai.mode !== 'food' && ai.mode !== 'feast') { ai.foodDetour = null; if (ai.isViewer) ai.foodNext = null; }
    }
    // Occasional mistake: a short steering slip (never while fleeing).
    if (gameTime < (ai.slipUntil || 0) && ai.mode !== 'flee') {
      desired = norm(desired + (ai.slipDir || 1) * BOT_VIEWER_MISTAKE_ANGLE);
    }
    const frac = dc / R;
    if (frac > BOT_CENTER_START) {
      const w = clamp((frac - BOT_CENTER_START) / (1 - BOT_CENTER_START), 0, 1) * BOT_CENTER_PULL * (ai.mode === 'flee' ? 0.4 : 1);
      desired = norm(desired + angleDelta(Math.atan2(-bot.y, -bot.x), desired) * w);
    }
    if (ai.mode !== 'flee' && dc > R * 0.84) desired = Math.atan2(-bot.y, -bot.x);

    // Filler bots are clumsy: a slow, gentle drift makes them easier for smart snakes to beat.
    if (ai.mode !== 'hunt') { ai.orbitDir = 0; ai.ringClosed = false; ai.ringAngle = 0; ai.ringR = 0; }
    const clumsiness = Math.max(0, 1 - (ai.skill || 1));
    if (clumsiness > 0) {
      desired = norm(desired + Math.sin(gameTime * 0.8 + bot.id * 2.1) * clumsiness * 0.35);
    }
    // Smoothed aim line: the steering target eases toward the wanted direction so paths stay straight.
    const clutchJuke = ai.clutch === 'matador' && gameTime < ai.clutchUntil;
    const foodAimRate = ai.isViewer ? 2.6 : 1;
    const aimRate = BOT_AIM_SMOOTH * (ai.mode === 'flee' ? (clutchJuke ? 7 : 4) : ai.mode === 'hunt' ? 2 : (ai.mode === 'food' || ai.mode === 'feast' ? foodAimRate : 1));
    ai.aimAngle = norm(ai.aimAngle + angleDelta(desired, ai.aimAngle) * clamp(dt * aimRate, 0, 1));
    const steerAngle = ai.aimAngle;

    if (gameTime >= ai.steerAt) {
      ai.steerAt = gameTime + rand(0.08, 0.13);
      const look = (195 + bot.radius * 1.9 + (ai.boostTime > 0 ? 45 : 0)) * (1 + ((ai.skill || 1) - 1) * 0.35);
      const turnRate = turnRateForRadius(bot.radius) * 0.95 * (bot.isViewer ? BOT_VIEWER_TURN : 1) * (ai.boostTime > 0 ? 0.82 : 1);
      const feasible = Math.max(0.55, turnRate * 0.33);
      const prev = ai.desiredAngle;
      const candidates = _steerCands;
      candidates.length = 0;
      candidates.push(steerAngle, bot.angle, prev);
      for (let ri = 0; ri < _STEER_REL_A.length; ri++) candidates.push(norm(steerAngle + _STEER_REL_A[ri]));
      for (let ri = 0; ri < _STEER_REL_B.length; ri++) candidates.push(norm(bot.angle + _STEER_REL_B[ri]));

      // Predict nearby enemy heads so we do not turn into a head-on crash.
      const aheadT = 0.34;
      const bSpeedEst = (ai.boostTime > 0 ? WORLD.boostSpeed : WORLD.baseSpeed) * BOTS_CFG.speed * (bot.isViewer ? BOT_VIEWER_SPEED : 1);
      let hazardCount = 0;
      const hazardReach = (bot.radius + 36) * BOT_HAZARD_MARGIN + 26 + WORLD.boostSpeed * BOTS_CFG.speed * aheadT + 24;
      const hg0x = Math.floor((bot.x - hazardReach) / HEAD_GRID_CELL), hg1x = Math.floor((bot.x + hazardReach) / HEAD_GRID_CELL);
      const hg0y = Math.floor((bot.y - hazardReach) / HEAD_GRID_CELL), hg1y = Math.floor((bot.y + hazardReach) / HEAD_GRID_CELL);
      for (let gx = hg0x; gx <= hg1x; gx++) {
        for (let gy = hg0y; gy <= hg1y; gy++) {
          const arr = headGrid.get(gridKey(gx, gy));
          if (!arr) continue;
          for (let i = 0; i < arr.length; i++) {
            const o = arr[i];
            if (o === bot || !o.alive) continue;
            // While circling, the prey's head is the centre of the ring: do not let
            // the head-avoidance push the snake out of its own loop.
            if (ai.orbitDir !== 0 && o === ai.target) continue;
            const os = (o.boosting ? WORLD.boostSpeed : WORLD.baseSpeed) * (o.isPlayer ? 1 : BOTS_CFG.speed);
            const oa = o.angle;
            let hz = _hazardPool[hazardCount];
            if (!hz) { hz = { x: 0, y: 0, r: 0, w: 0 }; _hazardPool[hazardCount] = hz; }
            hz.x = o.x + Math.cos(oa) * os * aheadT;
            hz.y = o.y + Math.sin(oa) * os * aheadT;
            hz.r = (bot.radius + o.radius) * BOT_HAZARD_MARGIN + 26;
            hz.w = o.score > bot.score * 1.15 ? 110 : 55;
            hazardCount++;
          }
        }
      }

      // Eating: turn onto nearby orbs instead of sliding past them. The clearance score
      // below still keeps the snake away from bodies.
      let foodAim = null, foodBonus = 0, nextAim = null, nextBonus = 0;
      if ((ai.mode === 'food' || ai.mode === 'feast') && ai.food) {
        const fdx = ai.food.x - bot.x, fdy = ai.food.y - bot.y;
        const fdNow = Math.hypot(fdx, fdy);
        foodAim = Math.atan2(fdy, fdx);
        foodBonus = fdNow < 120 ? 26 : 16;
        if (ai.isViewer) {
          foodBonus = fdNow < 120 ? 34 : 22;
          if (ai.foodNext && !ai.foodNext.dead) {
            nextAim = Math.atan2(ai.foodNext.y - bot.y, ai.foodNext.x - bot.x);
            nextBonus = fdNow < 100 ? 10 : 5;
          }
        }
      }
      let bestScore = -Infinity, bestAngle = prev, bestClear = 0;
      // Rank angles cheaply first, then test clearance only for angles that can still win.
      // Reuses module-scope buffers; the stable insertion sort matches a stable Array sort by upper bound.
      const cn = candidates.length;
      for (let i = 0; i < cn; i++) {
        const cand = norm(candidates[i]);
        const off = Math.abs(angleDelta(cand, steerAngle));
        const offPrev = Math.abs(angleDelta(cand, prev));
        const offCurrent = Math.abs(angleDelta(cand, bot.angle));
        let base = -off * 24 - offPrev * 6 - Math.max(0, offCurrent - feasible) * 80;
        if (off < 0.06) base += 14;
        // Small straight-line bonus: a clear straight path beats slight unnecessary turns.
        base += Math.max(0, Math.cos(angleDelta(cand, bot.angle))) * 6;
        if (foodAim !== null) base += Math.max(0, Math.cos(angleDelta(cand, foodAim))) * foodBonus;
        if (nextAim !== null) base += Math.max(0, Math.cos(angleDelta(cand, nextAim))) * nextBonus;
        _steerRankCand[i] = cand;
        _steerRankBase[i] = base;
        _steerRankUpper[i] = base + look * 1.55;
        _steerRankIdx[i] = i;
      }
      for (let i = 1; i < cn; i++) {
        const v = _steerRankIdx[i];
        const vu = _steerRankUpper[v];
        let j = i - 1;
        while (j >= 0 && _steerRankUpper[_steerRankIdx[j]] < vu) { _steerRankIdx[j + 1] = _steerRankIdx[j]; j--; }
        _steerRankIdx[j + 1] = v;
      }
      for (let ri = 0; ri < cn; ri++) {
        const idx = _steerRankIdx[ri];
        if (_steerRankUpper[idx] <= bestScore) break;
        const cand = _steerRankCand[idx];
        const clear = rayClearance(bot, cand, look);
        let sc = _steerRankBase[idx] + Math.min(clear, look) * 1.55;
        if (clear < 30) sc -= 1000;
        else if (clear < 72) sc -= (72 - clear) * 6;
        const px = bot.x + Math.cos(cand) * bSpeedEst * aheadT;
        const py = bot.y + Math.sin(cand) * bSpeedEst * aheadT;
        for (let h = 0; h < hazardCount; h++) {
          const hz = _hazardPool[h];
          const hd = Math.hypot(px - hz.x, py - hz.y);
          if (hd < hz.r) sc -= (1 - hd / hz.r) * hz.w;
        }
        if (sc > bestScore) { bestScore = sc; bestAngle = cand; bestClear = clear; }
      }
      ai.desiredAngle = bestAngle;
      ai.lastClear = bestClear;
    }
    bot.targetAngle = ai.desiredAngle;

    // Spend length to close a hunt, finish prey, trap it, grab a valuable orb, or escape a bigger snake,
    // but only with open space ahead.
    const threatDist = ai.threat && ai.threat.alive ? Math.hypot(ai.threat.x - bot.x, ai.threat.y - bot.y) : Infinity;
    const noThreat = threatDist > 300;
    // Clutch kill lunge: prey is very close, so spend a short burst to finish it now.
    // It has its own cooldown and can fire even when the normal sprint cooldown is not ready.
    if (ai.mode === 'hunt' && ai.target && ai.target.alive && ai.boostTime <= 0 &&
        gameTime >= (ai.lungeCooldownUntil || 0)) {
      const t = ai.target;
      const d = Math.hypot(t.x - bot.x, t.y - bot.y);
      const riskyHunt = !!ai.risky;
      const aheadOfTarget = (bot.x - t.x) * Math.cos(t.angle) + (bot.y - t.y) * Math.sin(t.angle) > 0;
      const aimToPrey = Math.atan2(t.y - bot.y, t.x - bot.x);
      const lungeAim = Math.min(Math.abs(angleDelta(aimToPrey, bot.angle)), Math.abs(angleDelta(aimToPrey, ai.desiredAngle)));
      const lungeRange = BOT_LUNGE_RANGE * (ai.isViewer ? 1 : clamp(ai.skill || 0.35, 0.3, 1));
      if (d < lungeRange && d > 30 && (!riskyHunt || aheadOfTarget) && lungeAim < 0.95 &&
          ai.lastClear > 70 && margin > 90 && bot.score > WORLD.minBoostScore) {
        ai.boostTime = Math.max(ai.boostTime, BOT_LUNGE_SEC);
        ai.boostCooldown = Math.max(ai.boostCooldown, rand(1.0, 1.8));
        ai.lungeCooldownUntil = gameTime + rand(2.0, 3.5) * (ai.cdFactor || 1);
        ai.clutch = 'lunge';
        ai.clutchUntil = gameTime + 1.0;
      }
    }
    if (ai.mode === 'hunt' && ai.target && ai.target.alive && ai.boostCooldown <= 0 && ai.boostTime <= 0 &&
        gameTime >= (ai.nextHuntBoostAt || 0) && noThreat) {
      const t = ai.target;
      const d = Math.hypot(t.x - bot.x, t.y - bot.y);
      const tSpeed = (typeof t.speed === 'number' && t.speed > 0)
        ? t.speed
        : (t.boosting ? WORLD.boostSpeed : WORLD.baseSpeed) * (t.isPlayer ? 1 : BOTS_CFG.speed);
      const riskyHunt = !!ai.risky;
      // A smaller snake only sprints once it is ahead of the big snake, to cross its path.
      const aheadOfTarget = (bot.x - t.x) * Math.cos(t.angle) + (bot.y - t.y) * Math.sin(t.angle) > 0;
      if (ai.orbitDir !== 0) {
        // Circle sprint: boost to close the loop while it is still open, or to
        // pull the prey back in when it is slipping out of a closed ring.
        const ringR = ai.ringR || ((bot.radius + t.radius) * BOT_ORBIT_FACTOR + 36);
        const slipping = ai.ringClosed ? d > ringR * 1.22 : d > ringR * 1.02;
        const aimErr = Math.min(Math.abs(angleDelta(ai.desiredAngle, bot.angle)), Math.abs(angleDelta(ai.desiredAngle, ai.aimAngle)));
        if (slipping && aimErr < 0.85 && bot.score > WORLD.minBoostScore + 2 && ai.lastClear > 80 &&
            margin > BOT_HUNT_BOOST_MARGIN * 0.55 * (ai.isViewer ? 0.85 : 1)) {
          ai.boostTime = BOT_ORBIT_BOOST_SEC * (ai.ringClosed ? 1 : 1.25);
          ai.boostCooldown = rand(BOT_ORBIT_BOOST_CD[0], BOT_ORBIT_BOOST_CD[1]) * (ai.cdFactor || 1);
          ai.nextHuntBoostAt = gameTime + rand(BOT_ORBIT_BOOST_CD[0], BOT_ORBIT_BOOST_CD[1]) * (ai.cdFactor || 1);
        }
      } else {
        const boostLead = BOT_INTERCEPT_LEAD * (ai.skill || 1) * (riskyHunt ? 1.25 : 1);
        const ax = t.x + Math.cos(t.angle) * tSpeed * boostLead;
        const ay = t.y + Math.sin(t.angle) * tSpeed * boostLead;
        const aim = Math.atan2(ay - bot.y, ax - bot.x);
        const aheadClear = rayClearance(bot, aim, 150, t);
        if ((!riskyHunt || aheadOfTarget) && ai.lastClear > 95 && aheadClear > 80 && margin > BOT_HUNT_BOOST_MARGIN * (ai.isViewer ? 0.85 : 1) && d > 55 &&
            d < BOT_CUTOFF_BOOST_RANGE * (ai.skill || 1) &&
            Math.abs(angleDelta(aim, bot.angle)) < BOT_HUNT_BOOST_ANGLE && bot.score > WORLD.minBoostScore + 1) {
          ai.boostTime = BOT_HUNT_BOOST_SEC;
          ai.boostCooldown = rand(BOT_HUNT_BOOST_CD[0], BOT_HUNT_BOOST_CD[1]) * (ai.cdFactor || 1);
          ai.nextHuntBoostAt = gameTime + rand(BOT_HUNT_BOOST_CD[0], BOT_HUNT_BOOST_CD[1]) * (ai.cdFactor || 1);
        }
      }
    } else if (ai.mode === 'flee' && ai.threat && ai.threat.alive && ai.boostCooldown <= 0 && ai.boostTime <= 0) {
      const t = ai.threat;
      const d = Math.hypot(t.x - bot.x, t.y - bot.y);
      // A viewer snake in a closing ring spends a cheap boost to break out through the gap.
      // The ring body can be close, so this boost needs much less open space ahead.
      const ringed = ai.isViewer && t.ai && t.ai.orbitDir !== 0 && t.ai.target === bot;
      const boostScoreMin = ringed ? WORLD.minBoostScore + 2 : WORLD.minBoostScore + 12;
      const needClear = ringed ? 42 : 100;
      if ((d < 165 || (ringed && d < BOT_ENCIRCLE_RANGE * 1.1)) && ai.lastClear > needClear && bot.score > boostScoreMin) {
        ai.boostTime = ringed ? rand(0.45, 0.6) : rand(0.35, 0.5);
        ai.boostCooldown = rand(4.5, 8.5) * (ai.cdFactor || 1);
      }
    } else if ((ai.mode === 'food' || ai.mode === 'feast') && ai.food && ai.food.value >= (ai.mode === 'feast' ? 3 : BOT_ORB_BOOST_VALUE) &&
        ai.boostCooldown <= 0 && ai.boostTime <= 0 && noThreat) {
      // Goal: get big. Boost to grab a valuable orb (kill orb or feed orb) nearby.
      // Feasting snakes boost for smaller kill dots too, so they eat their kill faster.
      const odx = ai.food.x - bot.x, ody = ai.food.y - bot.y;
      const od = Math.hypot(odx, ody);
      const boostScoreMin = WORLD.minBoostScore + (ai.mode === 'feast' ? 4 : 6);
      const orbBoostRange = BOT_ORB_BOOST_RANGE * (ai.isViewer ? 1 : clamp(ai.skill || 0.35, 0.3, 1));
      if (od > 120 && od < orbBoostRange && bot.score > boostScoreMin && ai.lastClear > 100 &&
          Math.abs(angleDelta(Math.atan2(ody, odx), bot.angle)) < 0.5) {
        ai.boostTime = 0.35;
        ai.boostCooldown = rand(2.2, 3.6);
      }
    }
    }
  }

  // One entry point for the game loop: every snake runs its own controller.
  function botThink(bot, dt) {
    if (bot && bot.controller) bot.controller.update(dt);
  }

  // ---- Food and collisions ----
  function updateOrbs(dt, snakesArg) {
    const snakes = snakesArg || aliveSnakes();
    const magnetBase = cfgNum(WORLD.orbMagnetBase, 6);
    const magnetPerRadius = cfgNum(WORLD.orbMagnetPerRadius, 0.2);
    const pullImpulse = cfgNum(WORLD.orbPullImpulse, 600);
    const pullCap = cfgNum(WORLD.orbPullMaxSpeed, 150);
    const eatSnakeF = cfgNum(WORLD.orbEatSnakeFactor, 1.25);
    const eatOrbF = cfgNum(WORLD.orbEatOrbFactor, 0.95);
    // Only snakes in the 3x3 cells around an orb can reach it.
    const sst = beginGrid(_snakeOrbGrid);
    for (let j = 0; j < snakes.length; j++) {
      const s = snakes[j];
      if (!s.alive) continue;
      _orbSnakeMag[j] = s.radius * magnetPerRadius + magnetBase + (s.boosting ? 4 : 0);
      _orbSnakeEat[j] = s.radius * eatSnakeF;
      pushGrid(_snakeOrbGrid, sst, ORB_SNAKE_CELL, s.x, s.y, j);
    }
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      let eater = null;
      let pullDx = 0, pullDy = 0, pullD = 1;
      let bestPull = 0;
      const ogx = Math.floor(o.x / ORB_SNAKE_CELL), ogy = Math.floor(o.y / ORB_SNAKE_CELL);
      orbLoop:
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const arr = _snakeOrbGrid.get(gridKey(ogx + ox, ogy + oy));
          if (!arr) continue;
          for (let j = 0; j < arr.length; j++) {
            const si = arr[j];
            const s = snakes[si];
            if (!s || !s.alive) continue;
            const dx = s.x - o.x, dy = s.y - o.y;
            const d2 = dx * dx + dy * dy;
            const magnet = _orbSnakeMag[si];
            const eatR = _orbSnakeEat[si] + o.r * eatOrbF;
            // Eat first: the eat radius is larger than the magnet radius, so orbs are
            // picked up on contact and never pulled from far away.
            const reach = Math.max(magnet, eatR);
            if (d2 >= reach * reach) continue;
            const d = Math.sqrt(d2) || 1;
            // Swept eat check: a fast head covers the whole line between last and
            // current position, so it cannot skip over an orb on a slow frame.
            if (d < eatR || pointSegDist2(o.x, o.y, s.prevX, s.prevY, s.x, s.y) < eatR * eatR) { eater = s; break orbLoop; }
            if (d >= magnet) continue;
            const pull = (1 - d / magnet) * (1 - d / magnet);
            if (pull > bestPull) { bestPull = pull; pullDx = dx; pullDy = dy; pullD = d; }
          }
        }
      }
      if (eater) {
        o.dead = true;
        orbGridDirty = true;
        if (o.kind === 'event') eventOrbs.delete(o);
        else if (o.kind === 'death') deathOrbs.delete(o);
        else if (o.kind === 'ambient') ambientOrbs = Math.max(0, ambientOrbs - 1);
        const last = orbs.length - 1;
        if (i !== last) orbs[i] = orbs[last];
        orbs.pop();
        // Bot rewards: map dots are worth less, kill dots are worth more.
        let gain = o.value;
        if (o.kind === 'ambient') gain = o.value * AMBIENT_BOT_VALUE;
        else if (o.kind === 'death') gain = Math.min(BOT_KILL_CAP, o.value * KILL_BOT_VALUE);
        eater.score += gain;
        if (eater === cameraTarget && gameTime - lastEatSfxAt >= 0.07) {
          lastEatSfxAt = gameTime;
          if (gain >= 4.5) sfx('bigEat', { pitch: clamp(gain / 12, 0.8, 1.5) });
          else sfx('eat', { pitch: rand(0.9, 1.15) });
        }
        if (eater.isPlayer) {
          const len = Math.floor(eater.score);
          if (len > stats.best) stats.best = len;
        }
        const amount = o.kind === 'ambient' ? 3 : 5;
        for (let k = 0; k < amount; k++) {
          addParticle(o.x, o.y, rand(-75, 75), rand(-75, 75), (o.hue + rand(-15, 15) + 360) % 360, rand(0.22, 0.45), rand(1.5, 3.2));
        }
        continue;
      }
      if (bestPull > 0) {
        const k = pullImpulse * bestPull * dt;
        o.vx += (pullDx / pullD) * k;
        o.vy += (pullDy / pullD) * k;
        const sp = Math.hypot(o.vx, o.vy);
        if (sp > pullCap) { const kk = pullCap / sp; o.vx *= kk; o.vy *= kk; }
      }
      if (o.vx !== 0 || o.vy !== 0) {
        orbGridDirty = true;
        o.x += o.vx * dt; o.y += o.vy * dt;
        const damp = Math.exp(-dt * 3.0);
        o.vx *= damp; o.vy *= damp;
        if (Math.abs(o.vx) < 0.8) o.vx = 0;
        if (Math.abs(o.vy) < 0.8) o.vy = 0;
        const rr = Math.hypot(o.x, o.y);
        if (rr > R * 0.985) { const k = (R * 0.985) / rr; o.x *= k; o.y *= k; o.vx = 0; o.vy = 0; }
      }
    }
  }

  // Squared distance from point P to segment A-B (zero if P lies on the segment).
  function pointSegDist2(px, py, ax, ay, bx, by) {
    const abx = bx - ax, aby = by - ay;
    const len2 = abx * abx + aby * aby;
    let t = len2 > 1e-9 ? ((px - ax) * abx + (py - ay) * aby) / len2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = px - (ax + abx * t), dy = py - (ay + aby * t);
    return dx * dx + dy * dy;
  }

  // Squared distance between segments A-B and C-D (zero when they cross).
  function segSegDist2(ax, ay, bx, by, cx, cy, dx, dy) {
    const d1x = bx - ax, d1y = by - ay, d2x = dx - cx, d2y = dy - cy;
    const den = d1x * d2y - d1y * d2x;
    if (den !== 0) {
      const t = ((cx - ax) * d2y - (cy - ay) * d2x) / den;
      const u = ((cx - ax) * d1y - (cy - ay) * d1x) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return 0;
    }
    let m = pointSegDist2(ax, ay, cx, cy, dx, dy);
    let d = pointSegDist2(bx, by, cx, cy, dx, dy); if (d < m) m = d;
    d = pointSegDist2(cx, cy, ax, ay, bx, by); if (d < m) m = d;
    d = pointSegDist2(dx, dy, ax, ay, bx, by); if (d < m) m = d;
    return m;
  }

  // Body sample spacing along the path: at most 33 px, so the segments below cover
  // the whole drawn body with no gaps.
  function bodySampleStep(radius) {
    return Math.min(6, Math.max(2, 2 * Math.round((radius * 0.5) / PATH_STEP)));
  }

  function buildBodyGrid(listArg) {
    const list = listArg || aliveSnakes();
    const st = beginGrid(bodyGrid);
    _bodyEntryCount = 0;
    for (let s = 0; s < list.length; s++) {
      const sn = list[s];
      const p = sn.path;
      const plen = p.length;
      const kStep = bodySampleStep(sn.radius);
      for (let k = 0; k < plen; k += kStep) {
        const pt = p[k];
        const nxt = p[k + kStep < plen ? k + kStep : plen - 1];
        // Reuse entry objects from the pool instead of allocating one per sampled point per frame.
        let e = _bodyEntries[_bodyEntryCount];
        if (!e) { e = { x: 0, y: 0, x2: 0, y2: 0, r: 0, snake: null, idx: 0 }; _bodyEntries[_bodyEntryCount] = e; }
        _bodyEntryCount++;
        e.x = pt.x; e.y = pt.y; e.x2 = nxt.x; e.y2 = nxt.y; e.r = sn.radius; e.snake = sn; e.idx = k;
        pushGrid(bodyGrid, st, CELL, pt.x, pt.y, e);
      }
    }
  }

  // Numeric pair key (snake ids stay far below the 4M multiplier), so no string is built per check.
  const PAIR_MUL = 4194304;
  function pairKey(a, b) { return a.id < b.id ? a.id * PAIR_MUL + b.id : b.id * PAIR_MUL + a.id; }

  function detectCollisions(listArg) {
    const list = listArg || aliveSnakes();
    if (!list.length) return;
    // Phase 1 collects every death for this frame, phase 2 applies each death once.
    // A snake marked for death cannot kill another snake later in the same frame.
    const deaths = _deaths; deaths.clear();
    const resolvedPairs = _resolvedPairs; resolvedPairs.clear();
    const mark = (sn, killer) => {
      if (!sn || !sn.alive || deaths.has(sn)) return;
      deaths.set(sn, killer || null);
    };

    // 1a. Head-on clashes first, so a head-on pair is not also judged by its bodies.
    // A small grid keeps this near-linear instead of checking every pair of snakes.
    const headColGrid = _headColGrid;
    const hst = beginGrid(headColGrid);
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      pushGrid(headColGrid, hst, HEAD_COLL_CELL, s.x, s.y, s);
    }
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const agx = Math.floor(a.x / HEAD_COLL_CELL), agy = Math.floor(a.y / HEAD_COLL_CELL);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const arr = headColGrid.get(gridKey(agx + ox, agy + oy));
          if (!arr) continue;
          for (let m = 0; m < arr.length; m++) {
            const b = arr[m];
            if (b.id <= a.id) continue;
            if (a.spawnGrace > 0 || b.spawnGrace > 0) continue;
            // Swept head-on check: compare the two head moves for this frame.
            const rad = (a.radius + b.radius) * HEADON_FACTOR;
            if (segSegDist2(a.prevX, a.prevY, a.x, a.y, b.prevX, b.prevY, b.x, b.y) >= rad * rad) continue;
            resolvedPairs.add(pairKey(a, b));
            // A snake already marked dead this frame cannot kill its partner.
            if (deaths.has(a) || deaths.has(b)) continue;
            if (a.score >= b.score * HEADON_SIZE_EDGE) mark(b, a);
            else if (b.score >= a.score * HEADON_SIZE_EDGE) mark(a, b);
            else { mark(a, null); mark(b, null); }
          }
        }
      }
    }

    // 1b. Head vs body. Dying bodies and head-on pairs are ignored.
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.spawnGrace > 0 || deaths.has(a)) continue;
      // Wall: the head dies when its drawn circle touches the arena ring at R.
      if (Math.hypot(a.x, a.y) + a.radius > R) { mark(a, null); continue; }
      const cx = Math.floor(a.x / CELL), cy = Math.floor(a.y / CELL);
      let hitKiller = null;
      outer:
      // 5x5 cells: sample spacing plus one frame of head movement can reach two cells.
      for (let ox = -2; ox <= 2; ox++) {
        for (let oy = -2; oy <= 2; oy++) {
          const arr = bodyGrid.get((cx + ox + 2048) * 4096 + (cy + oy + 2048));
          if (!arr) continue;
          for (let k = 0; k < arr.length; k++) {
            const e = arr[k];
            if (e.snake === a || !e.snake.alive) continue;
            if (e.snake.spawnGrace > 0) continue;
            if (deaths.has(e.snake)) continue;
            if (resolvedPairs.size !== 0 && resolvedPairs.has(pairKey(a, e.snake))) continue;
            // Other snakes' necks are solid too: the whole drawn body can kill.
            const rad = a.radius * HEAD_BODY_HEAD_FACTOR + e.r * HEAD_BODY_BODY_FACTOR;
            if (segSegDist2(a.prevX, a.prevY, a.x, a.y, e.x, e.y, e.x2, e.y2) < rad * rad) {
              hitKiller = e.snake; break outer;
            }
          }
        }
      }
      if (hitKiller) mark(a, hitKiller);
    }

    // Phase 2: apply each death once.
    if (!deaths.size) return;
    for (const [sn, killer] of deaths) {
      if (!sn.alive) continue;
      // A dying snake does not get kill credit (no feast trigger for a dead killer).
      killSnake(sn, killer && !deaths.has(killer) ? killer : null);
    }
  }

  function processRespawns() {
    for (let i = respawns.length - 1; i >= 0; i--) {
      if (gameTime < respawns[i].at) continue;
      const q = respawns.splice(i, 1)[0];
      if (q.named) {
        const low = q.name.toLowerCase();
        if (bots.some(b => b.name.toLowerCase() === low)) continue;
        if (player && player.alive && player.name.toLowerCase() === low) continue;
        if (atBotCap() && !evictOldestNamed()) continue;
        spawnBot({
          name: q.name, named: true, skinIndex: q.skinIndex, score: q.score || 26, grace: 1.5,
          preferred: player && player.alive ? { x: player.x, y: player.y } : null
        });
      } else {
        let regular = 0;
        for (const b of bots) if (!b.named && !b.isViewer) regular++;
        if (regular >= botTarget()) continue;
        spawnBot({ grace: 1.2 });
      }
    }
  }

  // ---- Chat / alert event rules ----
  const TYPE_ALIASES = {
    subscription: 'sub', sub: 'sub',
    resub: 'resub', resubscription: 'resub',
    subgift: 'subgift', giftsub: 'subgift', gift_sub: 'subgift', gift: 'subgift',
    submysterygift: 'submysterygift', communitygift: 'submysterygift', mysterygift: 'submysterygift', massgift: 'submysterygift',
    cheer: 'bits', bits: 'bits', raid: 'raid',
    follow: 'follow', follower: 'follow',
    redeem: 'redeem', redemption: 'redeem', channelpoints: 'redeem',
    keyword: 'keyword', chat: 'keyword', message: 'keyword', command: 'keyword'
  };
  function normalizeType(value) {
    const t = String(value || '').trim().toLowerCase();
    return TYPE_ALIASES[t] || t;
  }
  function firstValue(obj, keys) {
    for (let i = 0; i < keys.length; i++) {
      const v = obj[keys[i]];
      if (v !== undefined && v !== null && typeof v !== 'object') return v;
    }
    return '';
  }
  function normalizeEvent(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const type = normalizeType(firstValue(raw, ['type', 'kind', 'event', 'eventType']));
    if (!type) return null;
    const amountRaw = Number(firstValue(raw, ['amount', 'bits', 'months', 'count', 'viewers', 'qty']));
    const amount = Number.isFinite(amountRaw) ? clamp(amountRaw, 0, 1e7) : 0;
    const idRaw = firstValue(raw, ['id', 'eventId']);
    const modRaw = raw.mod !== undefined ? raw.mod : raw.moderator;
    const mod = modRaw === true || modRaw === 1 || /^(1|true|yes|mod|moderator|broadcaster)$/i.test(String(modRaw ?? ''));
    return {
      type,
      user: sanitizeName(firstValue(raw, ['user', 'username', 'name', 'login', 'displayName'])),
      amount,
      text: String(firstValue(raw, ['text', 'message', 'keyword', 'command'])).slice(0, 200),
      id: idRaw ? String(idRaw).slice(0, 80) : '',
      mod,
      emoji: raw.emoji === true || raw.emoteOnly === true || raw.emote === true
    };
  }

  const seenIds = new Set();
  const seenQueue = [];

  function buildHeadline(rule, ev) {
    const who = ev.user;
    if (ev.type === 'bits') {
      return who ? `${who} · ${formatNum(ev.amount)} bits` : `${formatNum(ev.amount)} bits`;
    }
    if (ev.type === 'raid') {
      if (who) return ev.amount > 0 ? `${who} raided · ${formatNum(ev.amount)} raiders` : `${who} raided`;
      return ev.amount > 0 ? `Raid · ${formatNum(ev.amount)} raiders` : 'Raid';
    }
    if (ev.type === 'sub') {
      if (who) return who;
      return ev.amount > 0 ? `Sub · ${formatNum(ev.amount)} months` : 'New subscriber';
    }
    if (ev.type === 'resub') {
      if (!who) return ev.amount > 0 ? `Resub · ${formatNum(ev.amount)} months` : 'Resub';
      return ev.amount > 0 ? `${who} · ${formatNum(ev.amount)} months` : who;
    }
    if (ev.type === 'subgift') {
      return who ? `${who} got a gifted sub` : 'Gifted sub';
    }
    if (ev.type === 'submysterygift') {
      if (who) return ev.amount > 0 ? `${who} gifted ${formatNum(ev.amount)} subs` : `${who} gifted subs`;
      return ev.amount > 0 ? `${formatNum(ev.amount)} gifted subs` : 'Community gift';
    }
    if (ev.type === 'follow') {
      return who ? `${who} followed` : 'New follower';
    }
    if (ev.type === 'redeem') {
      return who ? `${who} redeemed` : 'Redemption';
    }
    if (ev.type === 'keyword') return who || `“${ev.text.slice(0, 28)}”`;
    return who || rule.label || ev.type;
  }

  function applyRule(rule, ev, match, viewerRec) {
    const details = [];
    let applied = false;
    const actions = Array.isArray(rule.actions) ? rule.actions : [];
    for (let i = 0; i < actions.length; i++) {
      const action = actions[i];
      if (!action || typeof action !== 'object') continue;
      if (action.type === 'orbs') {
        if (action.perAmount !== undefined && ev.amount <= 0) continue;
        let count;
        const per = Number(action.perAmount);
        if (per > 0) count = Math.ceil(ev.amount / per);
        else count = Number(action.count ?? 1);
        if (!Number.isFinite(count)) count = 1;
        count = Math.floor(clamp(count, 1, Math.max(1, Number(action.max) || (per > 0 ? 20 : 50))));
        const anchor = viewerRec && viewerRec.snake && viewerRec.snake.alive ? viewerRec.snake : cameraTarget;
        const added = spawnOrbBurst(count, action, anchor);
        if (added > 0) {
          const style = action.style === 'rainbow' ? 'rainbow' : action.style === 'gold' ? 'golden' : 'bonus';
          details.push(`Dropped ${added} ${style} orb${added === 1 ? '' : 's'}`);
          applied = true;
        }
      } else if (action.type === 'boost') {
        if (action.minAmount !== undefined && ev.amount < Number(action.minAmount)) continue;
        let secs = Number(action.seconds ?? 2.5);
        if (!Number.isFinite(secs)) secs = 2.5;
        const per = Number(action.perAmount);
        if (action.perAmount !== undefined) {
          if (!(per > 0)) continue;
          secs *= ev.amount / per;
        }
        if (!Number.isFinite(secs) || secs <= 0) continue;
        secs = Math.min(secs, Math.max(0, Number(action.maxSeconds ?? 12) || 12));
        secs = Math.round(secs * 10) / 10;
        const granted = viewerRec ? grantViewerBoost(viewerRec, secs) : 0;
        const shown = Math.round(granted * 10) / 10;
        if (shown > 0) {
          details.push(`Boost +${shown.toFixed(1)}s`);
          applied = true;
        }
      } else if (action.type === 'nameSnake') {
        // Only viewers who already typed join in chat have a snake to reward.
        const key = sanitizeName(ev.user).toLowerCase();
        const rec = key ? viewers.get(key) || null : null;
        if (rec) {
          if (rec.snake && rec.snake.alive) {
            rec.snake.score += 12;
            details.push(`${rec.name}’s snake +12`);
          } else {
            rec.pendingScore = Math.max(0, rec.pendingScore || 0) + 12;
            details.push(`${rec.name} joins next spawn`);
          }
          applied = true;
        } else {
          const who = sanitizeName(ev.user) || 'Viewer';
          details.push(`${who}: type join in chat to get a snake`);
          applied = true;
        }
      }
    }
    return { applied, details };
  }

  function triggerEvent(raw) {
    try {
      let data = raw;
      if (typeof data === 'string') {
        try { data = JSON.parse(data); } catch (e) { data = null; }
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, matched: false, error: 'Invalid event' };
      if (data.type === 'settings') {
        let changed = false;
        if (typeof data.requireJoin === 'boolean') { setRequireJoin(data.requireJoin); changed = true; }
        if (typeof data.background === 'string') { setBackground(data.background); changed = true; }
        if (changed) return { ok: true, applied: true, control: 'settings', requireJoin, background };
      }
      const ev = normalizeEvent(data);
      if (!ev) return { ok: false, matched: false, error: 'Missing event type' };
      if (ev.id) {
        if (seenIds.has(ev.id)) return { ok: true, matched: false, duplicate: true };
        seenIds.add(ev.id);
        seenQueue.push(ev.id);
        if (seenQueue.length > 100) seenIds.delete(seenQueue.shift());
      }
      let viewerRec = null;
      if (ev.type === 'keyword') {
        const arena = handleArenaChat(ev);
        if (arena && arena.matched) {
          if (arena.applied && !arena.silent) {
            pushToast('keyword', arena.label || 'CHAT', arena.headline || ev.user || 'CHAT', (arena.details || []).join(' · '));
          }
          return arena;
        }
      } else if (ev.user) {
        // Event rules only reward viewers who already typed join in chat.
        const key = sanitizeName(ev.user).toLowerCase();
        viewerRec = key ? viewers.get(key) || null : null;
      }
      for (let r = 0; r < RULES.length; r++) {
        const rule = RULES[r];
        if (!rule || typeof rule !== 'object') continue;
        if (normalizeType(rule.on) !== ev.type) continue;
        if (ev.type === 'bits' && ev.amount <= 0) continue;
        let match = null;
        if (rule.match) {
          const patterns = Array.isArray(rule.match) ? rule.match : [rule.match];
          let hit = false;
          for (let p = 0; p < patterns.length; p++) {
            try {
              const m = new RegExp(String(patterns[p]), 'i').exec(ev.text);
              if (m) { match = m; hit = true; break; }
            } catch (e) { /* Ignore a bad pattern in config. */ }
          }
          if (!hit) continue;
        }
        const result = applyRule(rule, ev, match, viewerRec);
        if (!result.applied) return { ok: true, matched: true, applied: false, ruleId: rule.id || '' };
        const headline = buildHeadline(rule, ev);
        const badge = String(rule.label || ev.type.toUpperCase());
        const subLike = ev.type === 'sub' || ev.type === 'resub' || ev.type === 'subgift' || ev.type === 'submysterygift';
        const kind = subLike ? 'sub' : (ev.type === 'bits' || ev.type === 'raid') ? ev.type : 'keyword';
        pushToast(kind, badge, headline, result.details.join(' · '));
        if (subLike) sfx('sub');
        else if (ev.type === 'bits' || ev.type === 'raid') sfx(ev.type);
        else if (ev.type === 'follow' || ev.type === 'redeem') sfx('orbs');
        return { ok: true, matched: true, applied: true, ruleId: rule.id || '', details: result.details, headline };
      }
      return { ok: true, matched: false };
    } catch (err) {
      return { ok: false, matched: false, error: String((err && err.message) || err) };
    }
  }

  function pushToast(kind, badge, title, detail) {
    if (!UI.hud || !dom.toasts) return;
    const wrap = dom.toasts;
    while (wrap.children.length >= 4) wrap.removeChild(wrap.firstElementChild);
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.dataset.kind = kind;
    const b = document.createElement('span');
    b.className = 'toast-badge'; b.textContent = badge;
    const body = document.createElement('div');
    body.className = 'toast-body';
    const t = document.createElement('strong');
    t.className = 'toast-title'; t.textContent = title;
    const d = document.createElement('span');
    d.className = 'toast-detail'; d.textContent = detail;
    body.appendChild(t); body.appendChild(d);
    toast.appendChild(b); toast.appendChild(body);
    wrap.appendChild(toast);
    toastLayoutDirty = true;
    const ttl = Math.max(1000, (Number(UI_CFG.toastSeconds) || 4.6) * 1000);
    window.setTimeout(() => {
      if (!toast.isConnected) return;
      toast.classList.add('out');
      window.setTimeout(() => {
        if (toast.parentNode) { toast.parentNode.removeChild(toast); toastLayoutDirty = true; }
      }, 340);
    }, ttl);
  }

  // ---- Live events: relay when it answers, else direct Twitch (browser-only) ----
  // Browser-only mode runs with no relay and no exe: the page reads public Twitch
  // chat itself (twitch-direct.js) and keeps settings in localStorage, shared with
  // the control panel through a BroadcastChannel on the same origin.
  const LOCAL_SETTINGS_KEY = 'chatsnake.settings.v1';
  const SETTINGS_CHANNEL = 'chatsnake-settings';
  let relayBase = null;
  let relayConfigured = false;
  let relayConnected = false;
  let eventSource = null;
  let browserMode = false;
  let settingsChannel = null;
  let twitchReader = null;
  let directChatStatus = 'off';
  let directChatChannel = '';

  function readLocalSettings() {
    try {
      const raw = window.localStorage.getItem(LOCAL_SETTINGS_KEY);
      if (!raw) return {};
      const data = JSON.parse(raw);
      return data && typeof data === 'object' ? data : {};
    } catch (err) { return {}; }
  }

  function cleanChannelName(value) {
    const raw = String(value == null ? '' : value).trim()
      .replace(/^https?:\/\/(www\.)?twitch\.tv\//i, '')
      .replace(/^[@#]+/, '')
      .replace(/\/+$/, '')
      .toLowerCase();
    return /^[a-z0-9_]{2,25}$/.test(raw) ? raw : '';
  }

  function resolveRelay() {
    let raw = params.get('relay');
    if (raw === null || raw === '') raw = EVENTS_CFG.relay;
    if (raw === null || raw === undefined || raw === '') {
      raw = /^https?:$/.test(location.protocol) ? '1' : 'off';
    }
    raw = String(raw).trim();
    if (!raw || /^(0|off|false|no|none)$/i.test(raw)) return null;
    if (/^(1|true|on|yes)$/i.test(raw)) {
      return /^https?:$/.test(location.protocol) ? location.origin : 'http://127.0.0.1:8787';
    }
    return raw.replace(/\/+$/, '').replace(/\/events$/i, '');
  }

  function setRelayStatus(live, label) {
    relayConnected = !!live;
    const el = dom.relayStatus;
    if (!el) return;
    if (!relayConfigured && !browserMode) { el.hidden = true; return; }
    el.hidden = false;
    el.dataset.state = live ? 'live' : 'offline';
    if (dom.relayStatusText) dom.relayStatusText.textContent = label || (live ? 'EVENTS LIVE' : 'EVENTS OFFLINE');
  }

  function browserChannel() {
    return cleanChannelName(params.get('channel') || params.get('streamer'))
      || cleanChannelName(readLocalSettings().twitchChannel)
      || cleanChannelName(brandState.streamer)
      || '';
  }

  function showChatStatus() {
    if (!browserMode) return;
    const ch = directChatChannel;
    if (directChatStatus === 'live') setRelayStatus(true, 'CHAT LIVE' + (ch ? ' #' + ch : ''));
    else if (directChatStatus === 'connecting' || directChatStatus === 'reconnecting') setRelayStatus(false, 'CHAT CONNECTING…');
    else if (directChatStatus === 'unsupported') setRelayStatus(false, 'CHAT NOT SUPPORTED');
    else setRelayStatus(false, 'CHAT OFFLINE');
  }

  function applyBrowserSettings(settings) {
    if (!settings || typeof settings !== 'object') return;
    if (typeof settings.requireJoin === 'boolean') setRequireJoin(settings.requireJoin);
    if (typeof settings.background === 'string') setBackground(settings.background);
  }

  // Without ?channel= or config brand.streamer, the saved Twitch name becomes the site name.
  function brandFromChat() {
    if (brandState.pinnedUrl || brandState.pinnedConfig) return;
    const next = cleanBrand(browserChannel(), '');
    if (next && brandState.streamer !== next) { brandState.streamer = next; applyBrand(); }
  }

  function startDirectChat() {
    if (!browserMode) return;
    brandFromChat();
    directChatChannel = browserChannel();
    if (typeof window.ChatSnakeTwitchReader === 'undefined') {
      directChatStatus = 'unsupported';
      showChatStatus();
      return;
    }
    if (!twitchReader) {
      twitchReader = window.ChatSnakeTwitchReader.create({
        onEvent: ev => triggerEvent(ev),
        onStatus: (status, ch) => {
          directChatStatus = status;
          if (ch) directChatChannel = ch;
          showChatStatus();
        }
      });
    }
    twitchReader.setChannel(directChatChannel);
    if (!directChatChannel) { directChatStatus = 'off'; showChatStatus(); }
  }

  function refreshBrowserSettings() {
    if (!browserMode) return;
    applyBrowserSettings(readLocalSettings());
    if (!twitchReader) { startDirectChat(); return; }
    if (browserChannel() !== twitchReader.getChannel()) startDirectChat();
  }

  function enterBrowserMode() {
    if (browserMode) return;
    browserMode = true;
    relayConfigured = false;
    applyBrowserSettings(readLocalSettings());
    if (!settingsChannel) {
      try {
        if (typeof BroadcastChannel === 'function') {
          settingsChannel = new BroadcastChannel(SETTINGS_CHANNEL);
          settingsChannel.onmessage = (e) => {
            const data = e && e.data;
            if (!data || typeof data !== 'object') return;
            if (data.type === 'settings') {
              applyBrowserSettings(data.settings);
              if (data.twitchChannel !== undefined) startDirectChat();
            } else if (data.type === 'event' && data.event) {
              triggerEvent(data.event);
            }
          };
        }
      } catch (err) { settingsChannel = null; }
      window.addEventListener('storage', (e) => {
        if (e.key === LOCAL_SETTINGS_KEY) refreshBrowserSettings();
      });
      window.addEventListener('focus', refreshBrowserSettings);
    }
    startDirectChat();
    showChatStatus();
  }

  function startRelayStream() {
    setRelayStatus(false);
    if (typeof EventSource === 'undefined') { enterBrowserMode(); return; }
    try {
      eventSource = new EventSource(relayBase + '/events');
      const syncSettings = () => {
        fetch(relayBase + '/api/settings', { cache: 'no-store' })
          .then(r => (r.ok ? r.json() : null))
          .then(d => {
            if (!d) return;
            if (typeof d.requireJoin === 'boolean') setRequireJoin(d.requireJoin);
            if (typeof d.background === 'string') setBackground(d.background);
          })
          .catch(() => {});
      };
      eventSource.onopen = () => { setRelayStatus(true); syncSettings(); };
      eventSource.onerror = () => setRelayStatus(false);
      eventSource.onmessage = e => {
        let data;
        try { data = JSON.parse(e.data); } catch (err) { return; }
        if (data && typeof data === 'object') triggerEvent(data);
      };
    } catch (err) {
      eventSource = null;
      enterBrowserMode();
    }
  }

  function setupRelay() {
    relayBase = resolveRelay();
    relayConfigured = !!relayBase;
    if (!relayConfigured) { enterBrowserMode(); return; }
    setRelayStatus(false);
    // Is a relay really there? A static host (GitHub Pages) answers /api/health
    // with 404; a stopped relay refuses the connection. Both mean: browser-only.
    let settled = false;
    const fallback = () => { if (settled) return; settled = true; enterBrowserMode(); };
    try {
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = window.setTimeout(() => {
        try { if (ctl) ctl.abort(); } catch (err) { /* ignore */ }
        fallback();
      }, 2500);
      fetch(relayBase + '/api/health', ctl ? { cache: 'no-store', signal: ctl.signal } : { cache: 'no-store' })
        .then(r => {
          window.clearTimeout(timer);
          if (settled) return;
          if (r && r.ok) { settled = true; startRelayStream(); }
          else fallback();
        })
        .catch(() => { window.clearTimeout(timer); fallback(); });
    } catch (err) { fallback(); }
  }

  window.addEventListener('pagehide', () => {
    if (eventSource) { try { eventSource.close(); } catch (e) { /* ignore */ } eventSource = null; }
    if (twitchReader) { try { twitchReader.close(); } catch (e) { /* ignore */ } twitchReader = null; }
    if (settingsChannel) { try { settingsChannel.close(); } catch (e) { /* ignore */ } settingsChannel = null; }
  });

  // ---- Public API ----
  function getState() {
    const list = aliveSnakes().sort((a, b) => b.score - a.score);
    const camSnake = cameraTarget && cameraTarget.alive ? cameraTarget : null;
    const rank = camSnake ? list.indexOf(camSnake) + 1 : 0;
    return {
      version: VERSION,
      mode: 'chat-arena',
      brand: { streamer: brandState.streamer, gameName: brandState.gameName, title: brandTitle() },
      commandsWithoutBang,
      requireJoin,
      background,
      viewerAdvantage: {
        speed: BOT_VIEWER_SPEED, turn: BOT_VIEWER_TURN, boostDrain: BOT_VIEWER_DRAIN,
        skill: BOT_VIEWER_SKILL, fillerSkill: BOT_FILLER_SKILL,
        huntBoostCooldown: BOT_VIEWER_BOOST_CD, clutchChance: BOT_VIEWER_CLUTCH
      },
      relay: { configured: relayConfigured, connected: relayConnected, url: relayBase },
      browser: browserMode,
      chat: browserMode ? { mode: 'browser', channel: directChatChannel, status: directChatStatus } : { mode: 'relay' },
      cameraTarget: camSnake ? {
        name: camSnake.name, isViewer: !!camSnake.isViewer, score: Math.round(camSnake.score * 10) / 10,
        rank, kills: camSnake.kills || 0
      } : null,
      spectate: { manual: spectateId != null, id: spectateId },
      snakes: list.map(s => ({
        id: s.id, name: s.name, score: Math.round(s.score * 10) / 10,
        isPlayer: false, isViewer: !!s.isViewer, named: s.named, kills: s.kills || 0, boosting: !!s.boosting,
        controller: s.controller ? s.controller.name : null,
        ai: s.ai ? {
          mode: s.ai.mode,
          skill: s.ai.skill,
          foodValue: s.ai.food ? Math.round(s.ai.food.value * 10) / 10 : null,
          target: s.ai.target && s.ai.target.name ? s.ai.target.name : null,
          alone: !!s.ai.alone,
          orbit: !!s.ai.orbitDir,
          encircle: s.ai.orbitDir ? (s.ai.ringClosed ? 'ring' : 'closing') : null,
          ring: Math.round((s.ai.ringAngle || 0) * 100) / 100,
          risky: !!s.ai.risky,
          foodKind: s.ai.food ? s.ai.food.kind : null,
          foodDist: s.ai.food ? Math.round(Math.hypot(s.ai.food.x - s.x, s.ai.food.y - s.y) * 10) / 10 : null,
          foodDetour: !!(s.ai.foodDetour && gameTime < s.ai.foodDetour.until),
          killId: s.ai.feast ? s.ai.feast.killId : null,
          clutch: s.ai.clutch || null
        } : null
      })),
      viewers: Array.from(viewers.values()).map(rec => {
        const s = rec.snake && rec.snake.alive ? rec.snake : null;
        return {
          name: rec.name, alive: !!s,
          score: s ? Math.round(s.score * 10) / 10 : 0,
          kills: rec.kills, deaths: rec.deaths,
          boosting: !!(s && s.boosting),
          chat: rec.chat ? rec.chat.text : null,
          respawnIn: s ? 0 : Math.max(0, Math.round((rec.respawnAt - gameTime) * 10) / 10)
        };
      }),
      orbs: orbs.length,
      orbKinds: { event: eventOrbs.size, death: deathOrbs.size, ambient: ambientOrbs },
      ambientOrbs,
      movingOrbs: orbs.reduce((n, o) => n + (Math.hypot(o.vx, o.vy) > 20 ? 1 : 0), 0),
      killFeed: killFeed.map(e => ({ killer: e.killerName, victim: e.victimName, at: Math.round((gameTime - e.at) * 10) / 10 })),
      arena: {
        radius: Math.round(R * 100) / 100,
        baseRadius: BASE_R,
        viewers: viewers.size,
        botsTarget: botTarget(),
        bots: countBots(),
        areaPerViewer: AREA_PER_VIEWER,
        maxRadius: ARENA_MAX_RADIUS
      }
    };
  }

  window.SlitherWidget = { version: VERSION, trigger: triggerEvent, getState };
  window.addEventListener('message', event => {
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'slither:event' || data.type === 'slither-event') {
      triggerEvent(data.event !== undefined ? data.event : (data.payload !== undefined ? data.payload : data));
    }
  });

  // ---- Input ----
  let hintTimer = null;
  function dismissHint() {
    if (hintGone) return;
    hintGone = true;
    if (hintTimer) { window.clearTimeout(hintTimer); hintTimer = null; }
    if (dom.hint) dom.hint.classList.add('gone');
  }
  function startHintTimer() {
    if (!UI.hud || !dom.hint) return;
    hintTimer = window.setTimeout(dismissHint, Math.max(1, Number(UI_CFG.hintSeconds) || 7) * 1000);
  }
  function clearInputs() {
    input.pointerDown = false;
    input.keys.left = input.keys.right = input.keys.up = input.keys.space = false;
  }
  function setupInput() {
    window.addEventListener('pointermove', e => {
      input.px = e.clientX; input.py = e.clientY;
      input.pointerActive = true; input.usingKeys = false;
      dismissHint();
    }, { passive: true });
    window.addEventListener('pointerdown', e => {
      if (e.button !== 0 && e.button !== 2) return;
      const t = e.target;
      if (t && t.closest && t.closest('a,button,input,select,textarea')) return;
      input.px = e.clientX; input.py = e.clientY;
      input.pointerActive = true; input.usingKeys = false; input.pointerDown = true;
      dismissHint();
    });
    window.addEventListener('pointerup', e => {
      if (e.pointerType === 'touch' || e.button === 0 || e.button === 2) input.pointerDown = false;
    });
    window.addEventListener('pointercancel', () => { input.pointerDown = false; });
    document.documentElement.addEventListener('pointerleave', () => { input.pointerDown = false; }, { passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) clearInputs(); });
    window.addEventListener('blur', clearInputs);
    window.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t && t.closest && t.closest('input,textarea,select')) return;
      switch (e.code) {
        case 'ArrowLeft': input.keys.left = true; input.usingKeys = true; e.preventDefault(); dismissHint(); break;
        case 'ArrowRight': input.keys.right = true; input.usingKeys = true; e.preventDefault(); dismissHint(); break;
        case 'ArrowUp': input.keys.up = true; e.preventDefault(); dismissHint(); break;
        case 'Space': input.keys.space = true; e.preventDefault(); dismissHint(); break;
        case 'KeyR':
          if (player && !player.alive && PLAYER_CFG.autoRespawn === false) { e.preventDefault(); respawnPlayerNow(); }
          break;
        default: break;
      }
    });
    window.addEventListener('keyup', e => {
      switch (e.code) {
        case 'ArrowLeft': input.keys.left = false; break;
        case 'ArrowRight': input.keys.right = false; break;
        case 'ArrowUp': input.keys.up = false; break;
        case 'Space': input.keys.space = false; break;
        default: break;
      }
    });
  }

  function updatePlayerInput() {
    if (!player || !player.alive) return;
    if (input.usingKeys) {
      const dir = (input.keys.right ? 1 : 0) - (input.keys.left ? 1 : 0);
      player.targetAngle = dir !== 0 ? player.angle + dir * 1.05 : player.angle;
    } else if (input.pointerActive) {
      const wx = cam.x + (input.px - view.w / 2) / cam.zoom;
      const wy = cam.y + (input.py - view.h / 2) / cam.zoom;
      const dx = wx - player.x, dy = wy - player.y;
      if (dx * dx + dy * dy > 144) player.targetAngle = Math.atan2(dy, dx);
    }
    player.wantBoost = !!(input.pointerDown || input.keys.space || input.keys.up);
  }

  // ---- HUD (DOM) ----
  // Leaderboard rows are pooled: reuse the same DOM nodes and only write what changed.
  const _boardPool = [];
  const _boardOrder = [];
  function updateBoardRow(i, s, rank, isCam) {
    let row = _boardPool[i];
    if (!row) {
      const li = document.createElement('li');
      const r = document.createElement('span'); r.className = 'rank';
      const d = document.createElement('span'); d.className = 'dot';
      const n = document.createElement('span'); n.className = 'pname';
      const l = document.createElement('span'); l.className = 'plen';
      li.appendChild(r); li.appendChild(d); li.appendChild(n); li.appendChild(l);
      row = _boardPool[i] = { li, r, d, n, l, glow: '', cls: '', name: '', len: '', rank: '' };
    }
    const cls = 'board-row' + (isCam ? ' you' : '') + (s.isViewer ? ' viewer' : '');
    if (row.cls !== cls) { row.cls = cls; row.li.className = cls; }
    const rankText = String(rank);
    if (row.rank !== rankText) { row.rank = rankText; row.r.textContent = rankText; }
    if (row.glow !== s.skin.glow) {
      row.glow = s.skin.glow;
      row.d.style.background = s.skin.glow; row.d.style.boxShadow = `0 0 8px ${s.skin.glow}`;
    }
    const nameText = (s.named && !s.isViewer ? '★ ' : '') + s.name;
    if (row.name !== nameText) { row.name = nameText; row.n.textContent = nameText; }
    const lenText = String(Math.floor(s.score));
    if (row.len !== lenText) { row.len = lenText; row.l.textContent = lenText; }
    return row.li;
  }

  // Keep the kill feed below any stacked alert toasts so the rows never overlap.
  function refreshKillFeedBase() {
    const el = dom.killFeed;
    if (!el) return;
    el.style.top = '';
    const t = parseFloat(getComputedStyle(el).top);
    killFeedBaseTop = Number.isFinite(t) ? t : 0;
    lastKillFeedTop = -1;
  }
  function layoutKillFeed() {
    const el = dom.killFeed;
    if (!el) return;
    if (!killFeedBaseTop) refreshKillFeedBase();
    let top = killFeedBaseTop;
    if (dom.toasts && dom.toasts.firstElementChild) {
      top = Math.max(top, Math.round(dom.toasts.getBoundingClientRect().bottom + 8));
    }
    if (top !== lastKillFeedTop) { lastKillFeedTop = top; el.style.top = top + 'px'; }
  }

  function updateKillFeed() {
    if (!KILL_FEED_ON) return;
    const before = killFeed.length;
    while (killFeed.length && gameTime - killFeed[0].at > KILL_FEED_SECONDS) killFeed.shift();
    const changed = killFeed.length !== before;
    const el = dom.killFeed;
    if (!el) return;
    if (!killFeedDirty && !changed) return;
    killFeedDirty = false;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < killFeed.length; i++) {
      const e = killFeed[i];
      const row = document.createElement('div');
      row.className = 'kill-row';
      const k = document.createElement('span');
      k.className = 'kill-killer'; k.textContent = e.killerName; k.style.color = e.killerColor;
      const x = document.createElement('span');
      x.className = 'kill-x'; x.textContent = '⚔';
      const v = document.createElement('span');
      v.className = 'kill-victim'; v.textContent = e.victimName; v.style.color = e.victimColor;
      row.appendChild(k); row.appendChild(x); row.appendChild(v);
      frag.appendChild(row);
    }
    el.replaceChildren(frag);
  }

  // Cache the last HUD text so unchanged values cause no DOM writes.
  const _hudCache = Object.create(null);
  function setHudText(el, key, val) {
    if (!el || _hudCache[key] === val) return;
    _hudCache[key] = val;
    el.textContent = val;
  }
  function updateHud() {
    if (!UI.hud) return;
    const camSnake = cameraTarget && cameraTarget.alive ? cameraTarget : null;
    const list = aliveSnakes().sort((a, b) => b.score - a.score);
    const pIndex = camSnake ? list.indexOf(camSnake) : -1;
    const pRank = pIndex + 1;
    setHudText(dom.statLabel, 'statLabel', 'ON CAMERA');
    setHudText(dom.statRankLabel, 'statRankLabel', 'RANK');
    setHudText(dom.statBestLabel, 'statBestLabel', 'TOP');
    setHudText(dom.statKillsLabel, 'statKillsLabel', 'KILLS');
    setHudText(dom.statLength, 'statLength', String(camSnake ? Math.floor(camSnake.score) : 0));
    setHudText(dom.statRank, 'statRank', camSnake ? '#' + pRank : '#—');
    setHudText(dom.statBest, 'statBest', String(list.length ? Math.floor(list[0].score) : 0));
    setHudText(dom.statKills, 'statKills', String(camSnake ? (camSnake.kills || 0) : 0));
    const topN = clamp(Math.floor(Number(UI_CFG.leaderboardSize) || 5), 1, 12);
    setHudText(dom.boardMeta, 'boardMeta', `TOP ${topN} · ${list.length} IN ARENA`);
    if (dom.board) {
      const shown = Math.min(topN, list.length);
      _boardOrder.length = 0;
      let sig = '';
      for (let i = 0; i < shown; i++) {
        const s = list[i];
        _boardOrder.push(updateBoardRow(_boardOrder.length, s, i + 1, s === camSnake));
        sig += s.id + (s === camSnake ? 'c' : '') + (s.isViewer ? 'v' : '') + '|';
      }
      if (camSnake && pRank > topN) {
        _boardOrder.push(updateBoardRow(_boardOrder.length, camSnake, pRank, true));
        sig += camSnake.id + 'c' + (camSnake.isViewer ? 'v' : '') + '|';
      }
      // Only reorder the DOM when the rows or their order changed; rows update in place.
      if (_hudCache.boardSig !== sig) { _hudCache.boardSig = sig; dom.board.replaceChildren(..._boardOrder); }
    }
    // Only re-measure the toast stack when it changed (a toast was added or removed).
    if (toastLayoutDirty) { toastLayoutDirty = false; layoutKillFeed(); }
    updateKillFeed();
    if (dom.respawn && !dom.respawn.hidden) dom.respawn.hidden = true;
    let botCount = 0;
    for (const b of bots) if (!b.isViewer && b.alive) botCount++;
    setHudText(dom.arenaCam, 'arenaCam', camSnake ? `CAM · ${camSnake.name.toUpperCase()}` : 'CAM · —');
    setHudText(dom.spectateName, 'spectateName', camSnake ? camSnake.name : '—');
    setHudText(dom.arenaPlayers, 'arenaPlayers', `${viewers.size} PLAYERS · ${botCount} BOTS`);
  }

  let lastBoostState = '', lastBoostLabel = '', lastBoostKey = '';
  function updateBoostMeter() {
    if (!UI.hud || !dom.boostPanel || !dom.boostFill) return;
    const p = player;
    let state = 'empty', label = 'BOOST', key = 'RESPAWNING…', fill = 0;
    if (p && p.alive) {
      key = 'HOLD CLICK / SPACE';
      if (p.bonusBoost > 0.005) {
        state = 'bonus'; label = `BOOST +${p.bonusBoost.toFixed(1)}s`; key = 'FREE BOOST';
        fill = clamp(p.bonusBoost / 4, 0.06, 1);
      } else if (p.score > WORLD.minBoostScore) {
        state = 'ready'; label = 'BOOST READY'; fill = 1;
      } else {
        state = 'empty'; label = 'GROW TO BOOST';
        fill = clamp((p.score - 8) / Math.max(0.1, WORLD.minBoostScore - 8), 0.02, 1);
      }
    }
    if (state !== lastBoostState) { dom.boostPanel.dataset.state = state; lastBoostState = state; }
    if (label !== lastBoostLabel && dom.boostLabel) { dom.boostLabel.textContent = label; lastBoostLabel = label; }
    if (key !== lastBoostKey && dom.boostKey) { dom.boostKey.textContent = key; lastBoostKey = key; }
    dom.boostFill.style.transform = `scaleX(${fill.toFixed(3)})`;
  }

  // ---- Rendering (transparent canvas) ----
  // Render scratch + tiny caches, reused every frame to avoid allocations in hot loops.
  const _renderOthers = [];
  const _byScoreAsc = (a, b) => a.score - b.score;
  const _pulseLut = new Float32Array(32);
  for (let i = 0; i < 32; i++) _pulseLut[i] = Math.sin((i / 32) * TAU) * 0.08;
  const _particleStyles = [];
  for (let i = 0; i < 36; i++) _particleStyles.push(`hsl(${i * 10},100%,68%)`);

  function drawArenaRing() {
    ctx.save();
    // Soft outer glow with cheap wide translucent strokes instead of a shadowBlur arc.
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.strokeStyle = 'rgba(255,45,85,0.10)';
    ctx.lineWidth = 30;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.strokeStyle = 'rgba(255,45,85,0.18)';
    ctx.lineWidth = 16;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.strokeStyle = 'rgba(255,55,95,0.78)';
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, R - 44, 0, TAU);
    ctx.strokeStyle = 'rgba(255,150,175,0.2)';
    ctx.lineWidth = 2;
    ctx.setLineDash([16, 22]);
    ctx.stroke();
    ctx.restore();
  }

  function drawOrbs(bounds) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g0x = Math.floor(bounds.left / ORB_GRID_CELL), g1x = Math.floor(bounds.right / ORB_GRID_CELL);
    const g0y = Math.floor(bounds.top / ORB_GRID_CELL), g1y = Math.floor(bounds.bottom / ORB_GRID_CELL);
    for (let gx = g0x; gx <= g1x; gx++) {
      for (let gy = g0y; gy <= g1y; gy++) {
        const arr = orbGrid.get(gridKey(gx, gy));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const o = arr[i];
          // orbGrid may hold orbs removed or moved since it was last built; skip eaten ones.
          if (o.dead) continue;
          const cull = o.r * 4.5 + 8;
          if (o.x < bounds.left - cull || o.x > bounds.right + cull || o.y < bounds.top - cull || o.y > bounds.bottom + cull) continue;
          const sprite = o.sprite || (o.sprite = getOrbSprite(o.hue));
          // 32-step sine lookup replaces Math.sin per orb per frame.
          const pulse = 1 + _pulseLut[Math.floor((o.phase + gameTime * 4) * 5.092958) & 31];
          const size = (o.r / 7.2) * ORB_SPRITE_SIZE * pulse;
          ctx.drawImage(sprite, o.x - size / 2, o.y - size / 2, size, size);
        }
      }
    }
    ctx.restore();
  }

  function drawParticles(bounds) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.x < bounds.left - 20 || p.x > bounds.right + 20 || p.y < bounds.top - 20 || p.y > bounds.bottom + 20) continue;
      const k = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = k * 0.85;
      ctx.fillStyle = _particleStyles[((Math.round(p.hue / 10) % 36) + 36) % 36];
      const rr = Math.max(0.2, p.r * k);
      // Tiny particles are drawn as squares (much cheaper than arcs).
      if (rr < 1.6) {
        ctx.fillRect(p.x - rr, p.y - rr, rr * 2, rr * 2);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, rr, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawSnakeName(s, zoom) {
    ctx.save();
    // Quantize the font size so the browser can reuse the parsed font between frames.
    const fs = Math.max(1, Math.round((13 / zoom) * 2) / 2);
    ctx.font = `800 ${fs}px "Segoe UI", system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineJoin = 'round';
    const label = (s.named && !s.isPlayer ? '★ ' : '') + s.name;
    const x = s.x, y = s.y - s.radius - 11 / zoom;
    ctx.lineWidth = 3.8 / zoom;
    ctx.strokeStyle = 'rgba(3,7,18,0.82)';
    if (s.isViewer) {
      // Small gold crown before the name: viewer snakes are easy to spot among bots.
      const wkey = fs + '|' + label;
      let tw = _nameWidths.get(wkey);
      if (tw === undefined) {
        tw = ctx.measureText(label).width;
        if (_nameWidths.size > 600) _nameWidths.clear();
        _nameWidths.set(wkey, tw);
      }
      const cw = fs * 0.82, ch = fs * 0.62;
      const cx0 = x - tw / 2 - cw - fs * 0.28;
      const cy1 = y - 1 / zoom;
      const cy0 = cy1 - ch;
      ctx.beginPath();
      ctx.moveTo(cx0, cy1);
      ctx.lineTo(cx0, cy0 + ch * 0.28);
      ctx.lineTo(cx0 + cw * 0.25, cy0 + ch * 0.62);
      ctx.lineTo(cx0 + cw * 0.5, cy0);
      ctx.lineTo(cx0 + cw * 0.75, cy0 + ch * 0.62);
      ctx.lineTo(cx0 + cw, cy0 + ch * 0.28);
      ctx.lineTo(cx0 + cw, cy1);
      ctx.closePath();
      ctx.lineWidth = 3.2 / zoom;
      ctx.stroke();
      ctx.fillStyle = '#ffd23f';
      ctx.fill();
      ctx.lineWidth = 3.8 / zoom;
    }
    ctx.strokeText(label, x, y);
    ctx.fillStyle = s.isViewer ? (s === cameraTarget ? '#d9ff8a' : '#c9f3ff') : s.named ? '#ffe27a' : 'rgba(255,255,255,0.93)';
    ctx.fillText(label, x, y);
    ctx.restore();
  }

  function roundRectPath(c, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + rr, y);
    c.lineTo(x + w - rr, y);
    c.arcTo(x + w, y, x + w, y + rr, rr);
    c.lineTo(x + w, y + h - rr);
    c.arcTo(x + w, y + h, x + w - rr, y + h, rr);
    c.lineTo(x + rr, y + h);
    c.arcTo(x, y + h, x, y + h - rr, rr);
    c.lineTo(x, y + rr);
    c.arcTo(x, y, x + rr, y, rr);
    c.closePath();
  }

  function drawSnakeBubble(s, zoom) {
    if (!s.isViewer) return;
    const rec = viewers.get(s.viewerKey);
    const chat = rec && rec.chat;
    if (!chat) return;
    const ttl = Math.max(1, Number(CHAT_CFG.bubbleSeconds) || 7);
    const age = gameTime - chat.at;
    if (age < 0 || age > ttl) return;
    const alpha = age > ttl - 0.6 ? Math.max(0, (ttl - age) / 0.6) : 1;
    const fs = 13 / zoom;
    const maxW = 190 / zoom;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `700 ${fs}px "Segoe UI", system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    // Cache the fitted label and its width on the chat record (recomputed only on a new message or zoom change).
    const cacheKey = chat.text + '|' + Math.round(maxW) + '|' + Math.round(fs * 10);
    let label, tw;
    if (chat.fitKey === cacheKey) {
      label = chat.fitLabel;
      tw = chat.fitWidth;
    } else {
      label = chat.text;
      if (ctx.measureText(label).width > maxW) {
        while (label.length > 1 && ctx.measureText(label + '…').width > maxW) label = label.slice(0, -1);
        label = label.replace(/\s+$/, '') + '…';
      }
      tw = ctx.measureText(label).width;
      chat.fitKey = cacheKey;
      chat.fitLabel = label;
      chat.fitWidth = tw;
    }
    const padX = 9 / zoom, padY = 6 / zoom;
    const bw = tw + padX * 2, bh = fs + padY * 2;
    const nameTop = s.y - s.radius - 24 / zoom;
    const bx = s.x - bw / 2;
    const by = nameTop - bh - 5 / zoom;
    const rad = 10 / zoom;
    const tail = 6 / zoom;
    roundRectPath(ctx, bx, by, bw, bh, rad);
    ctx.fillStyle = 'rgba(6,10,24,0.84)';
    ctx.fill();
    ctx.lineWidth = 1.5 / zoom;
    ctx.strokeStyle = 'rgba(255,255,255,0.24)';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s.x - tail, by + bh - 0.6 / zoom);
    ctx.lineTo(s.x, by + bh + tail * 1.35);
    ctx.lineTo(s.x + tail, by + bh - 0.6 / zoom);
    ctx.closePath();
    ctx.fillStyle = 'rgba(6,10,24,0.84)';
    ctx.fill();
    ctx.fillStyle = '#f1f5f9';
    ctx.fillText(label, bx + padX, by + bh / 2 + 0.5 / zoom);
    ctx.restore();
  }

  function drawSnake(s, bounds, zoom) {
    const r = s.radius, skin = s.skin;
    const pad = r + 26;
    const inView = (x, y) => x >= bounds.left - pad && x <= bounds.right + pad && y >= bounds.top - pad && y <= bounds.bottom + pad;
    let end = s.path.length;
    while (end > 0 && !inView(s.path[end - 1].x, s.path[end - 1].y)) end--;
    const headIn = inView(s.x, s.y);
    if (end === 0 && !headIn) return;

    ctx.save();
    if (s.spawnGrace > 0) ctx.globalAlpha = 0.58 + 0.3 * Math.sin(gameTime * (s.isPlayer ? 18 : 9));
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (s.boosting) {
      const gr = r * 3.4;
      // Baked glow sprite per skin glow color instead of a radial gradient every frame.
      ctx.drawImage(getSnakeGlowSprite(skin.glow), s.x - gr, s.y - gr, gr * 2, gr * 2);
    }

    if (end > 0) {
      // Very long snakes stroke every 2nd path point for the outline and ridge (same shape, half the lineTo calls).
      const lineStep = end > 200 ? 2 : 1;
      // Dark outline under the whole visible body.
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      for (let k = 0; k < end; k += lineStep) ctx.lineTo(s.path[k].x, s.path[k].y);
      if (lineStep > 1 && (end - 1) % lineStep !== 0) ctx.lineTo(s.path[end - 1].x, s.path[end - 1].y);
      ctx.strokeStyle = skin.outline;
      ctx.lineWidth = r * 2 + 5.5;
      ctx.stroke();

      // Alternating bands, tail first so the head end overlaps cleanly.
      // Long bodies use longer bands: fewer strokes per frame for big snakes.
      const chunk = end > 400 ? 40 : end > 200 ? 20 : CHUNK;
      const chunkCount = Math.ceil(end / chunk);
      for (let c = chunkCount - 1; c >= 0; c--) {
        const start = c * chunk;
        const stop = Math.min(end, (c + 1) * chunk);
        ctx.beginPath();
        if (c === 0) ctx.moveTo(s.x, s.y);
        else { const p0 = s.path[start - 1]; ctx.moveTo(p0.x, p0.y); }
        for (let k = start + 1; k <= stop; k++) {
          const p = s.path[k - 1];
          ctx.lineTo(p.x, p.y);
        }
        ctx.strokeStyle = skin.colors[c % skin.colors.length];
        ctx.lineWidth = r * 2;
        ctx.stroke();
      }

      // Soft ridge highlight down the middle.
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      for (let k = 0; k < end; k += lineStep) ctx.lineTo(s.path[k].x, s.path[k].y);
      if (lineStep > 1 && (end - 1) % lineStep !== 0) ctx.lineTo(s.path[end - 1].x, s.path[end - 1].y);
      ctx.strokeStyle = 'rgba(255,255,255,0.10)';
      ctx.lineWidth = r * 0.62;
      ctx.stroke();
    }

    if (headIn) {
      const hx = s.x, hy = s.y;
      ctx.beginPath();
      ctx.arc(hx, hy, r + 1.8, 0, TAU);
      ctx.fillStyle = skin.colors[0];
      ctx.fill();
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = skin.outline;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hx - r * 0.26, hy - r * 0.3, r * 0.4, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,0.13)';
      ctx.fill();

      const fx = Math.cos(s.angle), fy = Math.sin(s.angle);
      const px = -fy, py = fx;
      const fwd = r * 0.42, side = r * 0.46, eyeR = r * 0.37;
      const lookA = Math.abs(angleDelta(s.targetAngle, s.angle)) < 1.0 ? s.targetAngle : s.angle;
      const lx = Math.cos(lookA), ly = Math.sin(lookA);
      for (let e = -1; e <= 1; e += 2) {
        const ex = hx + fx * fwd + px * e * side;
        const ey = hy + fy * fwd + py * e * side;
        ctx.beginPath();
        ctx.arc(ex, ey, eyeR, 0, TAU);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.lineWidth = Math.max(1.4, r * 0.13);
        ctx.strokeStyle = skin.outline;
        ctx.stroke();
        const puR = eyeR * 0.52;
        const pux = ex + lx * eyeR * 0.34, puy = ey + ly * eyeR * 0.34;
        ctx.beginPath();
        ctx.arc(pux, puy, puR, 0, TAU);
        ctx.fillStyle = '#0b1020';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pux - puR * 0.32, puy - puR * 0.32, puR * 0.3, 0, TAU);
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fill();
      }
    }
    ctx.restore();

    if (headIn) {
      drawSnakeName(s, zoom);
      drawSnakeBubble(s, zoom);
    }
  }

  function drawMinimap() {
    const Rm = clamp(Math.min(view.w, view.h) * 0.062, 44, 64);
    const cx = view.w - Rm - 24, cy = view.h - Rm - 24;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, Rm, 0, TAU);
    ctx.fillStyle = 'rgba(6,10,24,0.58)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.stroke();
    ctx.clip();
    const scale = (Rm - 8) / R;
    ctx.beginPath();
    ctx.arc(cx, cy, Rm - 6, 0, TAU);
    ctx.strokeStyle = 'rgba(255,63,94,0.5)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    const plotDot = (s) => {
      const x = cx + s.x * scale, y = cy + s.y * scale;
      const r = s.named || s.isViewer ? 2.6 : 1.8;
      ctx.globalAlpha = s.named ? 1 : 0.85;
      ctx.fillStyle = s.named ? '#ffd76a' : s.skin.glow;
      // Small squares are much cheaper to draw than arcs when hundreds of snakes are alive.
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    if (player && player.alive) plotDot(player);
    for (let i = 0; i < bots.length; i++) if (bots[i].alive) plotDot(bots[i]);
    const camSnake = cameraTarget && cameraTarget.alive ? cameraTarget : null;
    if (camSnake) {
      const x = cx + camSnake.x * scale, y = cy + camSnake.y * scale;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(x, y, Rm * 0.085 + 2, 0, TAU);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, Rm * 0.085, 0, TAU);
      ctx.fillStyle = camSnake.skin.glow;
      ctx.fill();
    }
    ctx.restore();
  }

  function render() {
    const w = view.w, h = view.h, dpr = view.dpr, zoom = cam.zoom;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sx = cam.shake > 0.05 ? (Math.random() - 0.5) * cam.shake : 0;
    const sy = cam.shake > 0.05 ? (Math.random() - 0.5) * cam.shake : 0;
    ctx.translate(w / 2 + sx, h / 2 + sy);
    ctx.scale(zoom, zoom);
    ctx.translate(-cam.x, -cam.y);
    const margin = 70 / zoom + 30;
    const bounds = {
      left: cam.x - w / 2 / zoom - margin, right: cam.x + w / 2 / zoom + margin,
      top: cam.y - h / 2 / zoom - margin, bottom: cam.y + h / 2 / zoom + margin
    };
    drawArenaRing();
    drawOrbs(bounds);
    drawParticles(bounds);
    const camSnake = cameraTarget && cameraTarget.alive ? cameraTarget : null;
    const others = _renderOthers;
    others.length = 0;
    if (player && player.alive && player !== camSnake) others.push(player);
    for (let i = 0; i < bots.length; i++) {
      const s = bots[i];
      if (s.alive && s !== camSnake) others.push(s);
    }
    others.sort(_byScoreAsc);
    for (let i = 0; i < others.length; i++) drawSnake(others[i], bounds, zoom);
    if (camSnake) drawSnake(camSnake, bounds, zoom);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (UI.hud) drawMinimap();
  }

  // ---- Camera + main loop ----
  let camFollowId = 0;
  function updateCamera(dt) {
    const t = cameraTarget && cameraTarget.alive ? cameraTarget : null;
    if (t) {
      const newTarget = t.id !== camFollowId;
      const far = newTarget || Math.hypot(t.x - cam.x, t.y - cam.y) > 1200;
      camFollowId = t.id;
      if (far) {
        cam.x = t.x; cam.y = t.y;
      } else {
        const k = 1 - Math.exp(-dt * 4.2);
        cam.x += (t.x - cam.x) * k;
        cam.y += (t.y - cam.y) * k;
      }
      const zTarget = zoomForRadius(t.radius);
      cam.zoom += (zTarget - cam.zoom) * (1 - Math.exp(-dt * 2));
    }
    cam.shake *= Math.exp(-dt * 5.5);
    if (cam.shake < 0.05) cam.shake = 0;
  }

  let lastTs = 0;
  let hudAcc = 0;
  function frame(ts) {
    window.requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    let dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (!(dt > 0)) dt = 1 / 60;
    if (dt > 0.05) dt = 0.05;
    gameTime += dt;
    updateArenaSize();
    fillBots();
    if (orbGridDirty) { buildOrbGrid(); orbGridDirty = false; }
    buildHeadGrid();

    for (let i = 0; i < bots.length; i++) {
      const b = bots[i];
      if (b.ai) botThink(b, dt);
    }
    const snakes = aliveSnakes();
    for (let i = 0; i < snakes.length; i++) updateSnake(snakes[i], dt);
    updateOrbs(dt, snakes);
    buildBodyGrid(snakes);
    detectCollisions(snakes);
    updateParticles(dt);
    processRespawns();
    updateViewers();
    replenishAmbient();
    pickCameraTarget();
    updateCamera(dt);
    hudAcc += dt;
    if (hudAcc >= 0.125) { hudAcc = 0; updateHud(); }
    render();
  }

  function setupSpectate() {
    const prev = dom.spectatePrev, next = dom.spectateNext, input = dom.spectateSearch;
    if (prev) prev.addEventListener('click', () => { stepSpectate(-1); });
    if (next) next.addEventListener('click', () => { stepSpectate(1); });
    if (input) {
      input.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const hit = findSnakeByName(input.value);
        if (hit) { spectateId = hit.id; cameraTarget = hit; input.blur(); }
        else flashSpectateMiss();
      });
    }
  }

  function init() {
    document.documentElement.classList.add('chat-arena-on');
    if (dom.arenaHelp) dom.arenaHelp.hidden = false;
    if (dom.hint) dom.hint.hidden = true;
    if (dom.respawn) dom.respawn.hidden = true;
    if (dom.boostPanel) dom.boostPanel.hidden = true;
    updateArenaSize();
    const baseBots = Math.max(0, Math.floor(Number(BOTS_CFG.count) || 0));
    for (let i = 0; i < baseBots; i++) spawnBot({ grace: rand(0.9, 1.8) });
    const initialAmbient = Math.min(ambientTarget(), maxOrbsNow());
    for (let i = 0; i < initialAmbient; i++) spawnAmbientOrb();
    buildBodyGrid();
    pickCameraTarget();
    if (cameraTarget) {
      cam.x = cameraTarget.x; cam.y = cameraTarget.y;
      cam.zoom = zoomForRadius(cameraTarget.radius);
      camFollowId = cameraTarget.id;
    }
    setRequireJoin(requireJoin);
    setBackground(background);
    setupSpectate();
    setupRelay();
    updateHud();
    window.requestAnimationFrame(frame);
  }

  init();
})();
