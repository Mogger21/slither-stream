/*
 * ChatSnake — main configuration.
 * Edit the values below, then reload the OBS Browser Source.
 * Event rules are at the bottom under `events.rules`.
 */
window.SLITHER_CONFIG = {
  version: '1.25.0',

  /* Site name shown on the overlay, the control panel, the browser tab, and the relay log.
     title = streamer + gameName (for example "Maddogo_66 ChatSnake").
     streamer: your Twitch name (e.g. 'Maddogo_66'). Leave empty to use your relay
               STREAMER_NAME or TWITCH_CHANNEL name, or add ?channel=Name to the page URL.
     gameName: the game word shown after your name (default 'ChatSnake').
     accent: highlight color used for the icon and favicon (hex color). */
  brand: {
    streamer: '',
    gameName: 'ChatSnake',
    accent: '#a3ff12'
  },

  arena: {
    radius: 2700,              // base map radius in game units
    areaPerViewer: 1500000,    // extra map area in px² for each joined viewer snake from chat (grows faster)
    maxRadius: 20000           // safety cap for the map radius when the chat grows
  },

  player: {
    name: 'Viewer',
    skin: 0,
    startScore: 10,
    autoRespawn: true,
    respawnSeconds: 1.6
  },

  /* Sound effects. Made in the browser with Web Audio; no audio files.
     Add ?sfx=0 to the overlay URL to mute one overlay without editing this file. */
  sound: {
    enabled: true,
    volume: 0.5
  },

  /* Chat arena: every Twitch viewer gets their own snake. There is no mouse player,
     and every snake steers itself with programmed rules. A chatter must type join (or play/start)
     before they get a snake; plain chat and boost/orbs do nothing until then.
     After joining, plain chat shows a bubble on their snake. Set requireJoin to false
     to let plain chat and boost/orbs join the viewer again.
     Moderators can turn off commands without "!" with "!nobang off" and turn it
     back on with "!nobang on" in chat. Orbs from kills are worth more than random
     spawn orbs, and feed orbs are worth the most. Viewers are unlimited.
     Cheat code: a chatter who types "kill all clankers" kills every bot snake
     (filler and named bots only, never viewer snakes) and gets all their points. */
  chatArena: {
    requireJoin: true,         // default: chatters must type join/play/start before they get a snake; toggle live from the control panel
    viewerStartScore: 25,
    respawnSeconds: 2.2,
    boostSeconds: 1.3,
    boostCooldownSeconds: 2.5,
    orbsPerDrop: 5,
    orbsCooldownSeconds: 20,
    feedOrbValue: 12,          // value of each orb from the feed/orbs command (highest in the game)
    chatSizeBonus: 10,         // length added to a joined viewer's snake for each normal chat message
    emojiSizeBonus: 25,        // length added for an emoji-only or Twitch-emote-only chat message (replaces chatSizeBonus)
    emojiBoostSeconds: 1,      // free boost for an emoji-only chat message
    emojiCooldownSeconds: 8,   // seconds before the same viewer gets the emoji reward again (normal chat bonus in the meantime)
    commandsWithoutBang: true,
    bubbleSeconds: 7,
    bubbleMaxChars: 60
  },

  /* Bot controllers. There are two separate behaviour systems, both written with
     ordinary rules (if/else, distance checks, vectors, steering). No machine learning.
     LobbyBotController runs every auto-spawned lobby bot (filler bots and named event
     bots). It is simple and cheap: it wanders, picks random directions, sometimes
     moves to the nearest dot in a short range, reacts slowly to nearby bigger snakes,
     and only checks a short straight line ahead for bodies, so it often makes mistakes
     and crashes. It never hunts, never predicts enemy movement, and uses no pathfinding.
     PlayerBotController runs every Twitch viewer snake (from the join command). It puts
     kills first: it hunts smaller snakes, aims ahead, cuts across the prey's front, and
     uses short boosts. A bigger snake wraps around a smaller one: it gets in front,
     curls across the nose, sprints to close the loop, tightens the ring until the prey
     dies (up to encircleMaxSeconds), then feasts on its own kill dots (up to
     feastMaxSeconds). A smaller snake with no smaller prey splits 50/50: attack the
     largest snake (cross its front, never head-on) or eat dots. Dot priority: 1) event
     dots anywhere, 2) death dots anywhere (closest first), 3) arena dots nearby. It
     flees bigger snakes, does clutch moves (matador juke, wall escape), steers to the
     middle only near the edge, and now and then makes a small steering mistake.
     Viewer snakes also use trig-based food pathfinding: sin, cos, and tan score each dot
     (ahead, sideways, turn cost), they chain a second dot on the way to the first, and
     an average-distance check drops a dot they cannot reach, so they never circle food
     forever. Viewer snakes are also faster, turn tighter, boost cheaper, and dodge more.
     The hunting, encircle, risk, clutch, boost, fear, and center keys below apply to
     PlayerBotController (viewer snakes) only; lobby bots use the lobby* keys.
     Lobby bots shrink as real viewers join: target = count − joined viewers ×
     replacePerViewer, clamped between minTotal and count. maxTotal is the hard cap
     for all non-viewer bots (filler + named); viewers are never capped. */
  bots: {
    count: 14,                     // filler bot target with 0 joined viewers
    minTotal: 2,                   // fewest filler bots kept when many viewers join
    replacePerViewer: 1,           // each joined viewer removes this many filler bots from the target
    maxTotal: 120,                 // hard cap for all non-viewer bots (filler + named); viewers are never capped
    minScore: 14,
    maxScore: 150,
    speed: 0.9,
    aggression: [0.5, 0.98],
    huntRange: 1150,               // max distance to look for prey
    huntChanceBase: 1,             // viewer snakes hunt whenever a hunt target is available (base + aggression × aggro = 1)
    huntChanceAggro: 0,            // extra hunt chance scaled by aggression (0 keeps the hunt chance at 1)
    smallRiskyHuntChance: 0.5,     // chance a smaller snake with no smaller prey attacks the largest snake instead of eating dots
    riskyHuntRange: 1600,          // max distance for a smaller snake to look for a bigger snake to attack
    riskyHuntMinEdge: 1.12,        // a target must be at least this much bigger (score ratio) to be a risky-hunt target
    huntSeconds: [4.5, 8.5],       // min/max seconds a hunt lasts
    huntCooldownSeconds: [0.4, 1.1], // min/max seconds before a bot hunts again
    interceptLeadSeconds: 0.65,    // how far ahead of prey the bot aims
    cutOffBoostRange: 680,         // distance under which bots sprint (boost) to cut off prey
    huntBoostSeconds: 0.7,         // sprint burst in seconds when closing on prey
    huntBoostAngle: 0.62,          // max aim error (radians) for a hunt sprint
    huntBoostMinMargin: 110,       // min distance from the arena wall needed to sprint
    huntBoostCooldownSeconds: [1.1, 2.2], // min/max seconds before the next hunt sprint
    orbitBoostSeconds: 0.5,        // sprint burst to close the circle around prey again
    orbitBoostCooldownSeconds: [1.2, 2.2], // min/max seconds before the next circle sprint
    lungeRange: 260,               // prey this close triggers a clutch kill lunge
    lungeSeconds: 0.5,             // kill lunge burst in seconds
    clutchChance: 0.45,            // chance per check to try a clutch juke (matador) while fleeing
    clutchSeconds: 0.5,            // clutch move burst in seconds
    clutchCooldownSeconds: [3, 6], // min/max seconds before the next clutch juke
    clutchEscapeMargin: 260,       // distance from the wall that triggers a clutch escape
    aimSmoothing: 6,               // how fast the aim line follows the target per second (higher = tighter, straighter path)
    encircleEdge: 1.25,            // a snake this much bigger than its prey (score ratio) tries to circle around it
    viewerEncircleEdgeFactor: 1.7,  // extra size lead needed to circle a viewer snake (viewers are harder to trap)
    encircleRange: 520,            // max distance to start circling prey
    orbitRadiusFactor: 3.4,        // outer circle radius = (bot radius + prey radius) * this + 36 px (ring shrinks to fit the body length)
    encircleCoilFactor: 0.9,       // ring circumference = body length * this (0.9 = loop closes with a small overlap; bigger = tighter)
    encircleSweepAngle: 0.75,      // how far ahead along the ring the head aims (radians; bigger = tighter turn)
    encircleTightenFactor: 0.8,    // ring radius multiplier once the loop is closed (smaller = tighter trap)
    encircleCloseAngle: 4.6,       // radians swept around the prey that count as a closed ring (about 264 degrees)
    encircleMaxSeconds: 18,        // hard cap for one wrap attempt; the hunt lasts this long at most while circling
    encircleEscapeRangeFactor: 1.8, // give up the circle when the prey gets farther than encircleRange * this
    feastSeconds: 8,               // base seconds a killer keeps eating the dots from its own kill before hunting again
    feastSecondsPerScore: 0.06,    // extra feast seconds per point of the victim's score (bigger kills drop more dots)
    feastMaxSeconds: 16,           // hard cap for one feast, even if kill dots are still on the map
    orbBoostMinValue: 5,           // bots boost to grab an orb worth at least this much
    orbBoostRange: 320,            // ...when the orb is within this distance (and at least 120 px away)
    aloneRadius: 700,              // no other snake closer than this means the bot is alone
    aloneFoodRange: 1700,          // orb search range when alone
    foodRange: 900,                // orb search range in normal food mode
    thinkSeconds: [0.12, 0.22],    // min/max seconds between AI decisions
    centerStart: 0.78,             // fraction of arena radius where the pull to the map center starts (only near the edge)
    centerPull: 0.7,               // strength of the pull to the map center near the edge (0 to 1)
    viewerSkill: 2.2,              // PlayerBotController brain multiplier for viewer snakes (faster thinking, wider search, longer lead, less fear)
    fillerSkill: 0.35,             // kept for compatibility and status output only; lobby bots are controlled by the lobby* keys below
    lobbyThinkSeconds: [0.45, 0.95], // min/max seconds between lobby bot decisions
    lobbyWanderSeconds: [2.2, 4.8],  // min/max seconds before a lobby bot picks a new wander point
    lobbyFoodRange: 300,            // lobby bots only notice dots within this distance
    lobbyFoodChance: 0.25,          // chance per decision to look for nearby food (mostly wandering)
    lobbySenseRange: 170,           // nearby bigger snakes trigger a slow flee only inside this range
    lobbySenseSeconds: [0.8, 1.4],  // min/max seconds between nearby snake checks
    lobbyAvoidLook: 85,             // look-ahead distance for the simple lobby turn-away check
    lobbyAvoidChance: 0.5,          // chance a lobby bot turns away when it sees a body ahead (else it crashes)
    viewerMistakeChance: 0.05,      // chance per viewer decision to make a small steering mistake (then 3 to 7 s cooldown)
    viewerMistakeAngle: 0.4,        // steering slip in radians for that mistake
    viewerSpeedBonus: 1.2,         // viewer snake movement speed multiplier (physical edge over bots)
    viewerTurnBonus: 1.18,         // viewer snake turn rate multiplier (physical edge over bots)
    viewerBoostDrainFactor: 0.6,   // viewer snakes lose this fraction of the normal score cost while boosting
    viewerHuntBoostCooldownFactor: 0.5, // viewer hunt sprint, lunge, and clutch cooldowns are this much shorter
    viewerClutchChanceBonus: 2,    // viewer clutch chance multiplier (capped at 1)
    viewerFoodTurn: 70,            // viewer food pathfinding: path cost of an off-axis dot (tan of the turn angle × this)
    viewerFoodLagSeconds: 1.6,     // viewer drops a dot when its average distance to it stops falling for this many seconds
    viewerFoodSkipSeconds: 3,      // how long a viewer ignores a dot it dropped
    viewerFoodChainRange: 520,     // viewer chains a second dot on the way to the first dot within this distance
    fearRatio: 1.25,               // bots only flee from snakes this much bigger than them
    fearRange: 200,                // base distance for spotting a bigger snake (minus aggression * 40, divided by skill)
    hazardMargin: 1.35             // steering safety buffer around other heads (lower means more risk taking)
  },

  // Collision rules. Hitboxes match the drawn snake: heads and bodies touch before they die.
  collision: {
    headOnFactor: 0.97,        // head-on hit radius = (a.radius + b.radius) * this; covers the head-vs-body reach so heads always use the head-on rule
    headOnSizeEdge: 1.12,      // a snake this much bigger (score ratio) wins a head-on; closer scores kill both
    headBodyHeadFactor: 0.94,  // head hit radius vs a body = head radius * this
    headBodyBodyFactor: 0.97   // body hit radius vs a head = body radius * this
  },

  world: {
    ambientOrbs: 420,          // base ambient orb count for the base arena; scales up as the map grows
    maxOrbs: 1600,             // base orb cap for the base arena; scales up as the map grows
    ambientValue: [0.5, 1],    // value range of random spawn orbs; low on purpose
    spawnPerFrame: 2,
    baseSpeed: 180,
    boostSpeed: 320,
    boostDrain: 7.5,
    minBoostScore: 13,
    boostDropEvery: 0.24,
    freeBoostCap: 12,
    orbMagnetBase: 6,          // tiny magnet radius in pixels; orbs stay still
    orbMagnetPerRadius: 0.2,   // magnet radius multiplier by snake radius (very small)
    orbPullImpulse: 600,       // weak orb pull strength (magnet is smaller than eat radius)
    orbPullMaxSpeed: 150,      // max speed of a pulled orb
    orbEatSnakeFactor: 1.25,   // orbs are eaten as soon as a head comes near: radius * this
    orbEatOrbFactor: 0.95,     // plus orb radius * this
    ambientBotValueFactor: 0.5, // all snakes gain only this much from random spawn orbs
    killBotValueFactor: 1.5,    // all snakes gain this much from orbs dropped by a dead snake
    botKillValueCap: 11.5       // max score a snake gets from one kill orb (keeps feed orbs at 12 the highest)
  },

  camera: {
    zoom: 1.05,
    minZoom: 0.44,
    maxZoom: 1.15,
    viewerHoldSeconds: 12,
    focusGapSeconds: 2        // while watching a viewer, chat can switch the camera to a different viewer at most this often
  },

  ui: {
    hud: true,
    background: 'clear',      // overlay background behind the arena: 'clear' (transparent) or a hex color like '#101820'; live switch in the control panel, or ?bg= in the page URL
    leaderboardSize: 5,
    toastSeconds: 4.6,
    hintSeconds: 7,
    killFeed: true,            // show recent kills on the left side of the screen
    killFeedSeconds: 6,        // how many seconds each kill stays in the feed
    killFeedMax: 5             // most kill rows shown at once
  },

  events: {
    /* Leave null to auto-connect when served by relay.mjs. When no relay answers
       (GitHub Pages, any static host, or a local file), the page runs browser-only:
       it reads public Twitch chat itself with twitch-direct.js.
       From a local file, use ?relay=http://127.0.0.1:8787
       Set 'off' to force browser-only mode. */
    relay: null,
    /* Twitch events from the relay: sub (new sub), resub, subgift (one gifted sub),
       submysterygift (community gift batch), bits (cheer), raid. Follows and channel
       point redemptions are not sent by Twitch chat: send them yourself with
       POST /event, for example {"type":"follow","user":"Sam"} or
       {"type":"redeem","user":"Sam","text":"Hydrate"}. */
    rules: [
      {
        id: 'sub',
        on: 'sub',
        label: 'SUB',
        actions: [
          { type: 'nameSnake', source: 'user', boostSeconds: 3 },
          { type: 'orbs', count: 6, value: 4.5, style: 'gold', placement: 'near' },
          { type: 'boost', seconds: 3 }
        ]
      },
      {
        id: 'resub',
        on: 'resub',
        label: 'RESUB',
        includeAmount: true,
        actions: [
          { type: 'nameSnake', source: 'user', boostSeconds: 4 },
          { type: 'orbs', count: 8, value: 4.5, style: 'gold', placement: 'near' },
          { type: 'boost', seconds: 4 }
        ]
      },
      {
        id: 'subgift',
        on: 'subgift',
        label: 'GIFT',
        actions: [
          { type: 'nameSnake', source: 'user', boostSeconds: 2 },
          { type: 'orbs', count: 4, value: 4.5, style: 'gold', placement: 'near' },
          { type: 'boost', seconds: 2 }
        ]
      },
      {
        id: 'submysterygift',
        on: 'submysterygift',
        label: 'GIFT BOMB',
        includeAmount: true,
        actions: [
          { type: 'orbs', perAmount: 1, max: 20, value: 3.6, style: 'rainbow', placement: 'near' },
          { type: 'boost', seconds: 1, perAmount: 1, maxSeconds: 6 }
        ]
      },
      {
        id: 'bits',
        on: 'bits',
        label: 'BITS',
        includeAmount: true,
        actions: [
          { type: 'nameSnake', source: 'user' },
          { type: 'orbs', perAmount: 10, max: 20, value: 3.6, style: 'rainbow', placement: 'near' },
          { type: 'boost', minAmount: 100, seconds: 1.5, perAmount: 100, maxSeconds: 4 }
        ]
      },
      {
        id: 'raid',
        on: 'raid',
        label: 'RAID',
        includeAmount: true,
        actions: [
          { type: 'nameSnake', source: 'user', boostSeconds: 3 },
          { type: 'orbs', count: 8, value: 4.5, style: 'gold', placement: 'near' },
          { type: 'orbs', perAmount: 10, max: 20, value: 3.6, style: 'rainbow', placement: 'near' },
          { type: 'boost', seconds: 3 },
          { type: 'boost', seconds: 1, perAmount: 10, maxSeconds: 9 }
        ]
      },
      {
        id: 'follow',
        on: 'follow',
        label: 'FOLLOW',
        actions: [
          { type: 'nameSnake', source: 'user', boostSeconds: 2 },
          { type: 'orbs', count: 3, value: 4.5, style: 'gold', placement: 'near' },
          { type: 'boost', seconds: 1.5 }
        ]
      },
      {
        id: 'redeem',
        on: 'redeem',
        label: 'REDEEM',
        actions: [
          { type: 'nameSnake', source: 'user', boostSeconds: 2 },
          { type: 'orbs', count: 5, value: 4.5, style: 'gold', placement: 'near' },
          { type: 'boost', seconds: 2 }
        ]
      }
    ]
  },

  names: [
    'Noodle', 'Mamba', 'Zigzag', 'Cosmo', 'Pickle', 'Pixel', 'Wasabi', 'Turbo',
    'Mochi', 'Bandit', 'Fizz', 'Danger', 'Nimbus', 'Sushi', 'Ramen', 'Gizmo',
    'Onyx', 'Kiwi', 'Bubbles', 'Tango', 'Static', 'Moss', 'Comet', 'Dizzy'
  ],

  skins: [
    { name: 'Neon Lime', colors: ['#a3ff12', '#5fe000', '#d4ff7a'], glow: '#84ff00', outline: '#1f3d00' },
    { name: 'Cyan Wave', colors: ['#22d3ee', '#0ea5e9', '#a5f3fc'], glow: '#22d3ee', outline: '#083344' },
    { name: 'Hot Pink', colors: ['#ff4fa3', '#ff1f8f', '#ffb3d9'], glow: '#ff3da5', outline: '#4a0525' },
    { name: 'Sunset', colors: ['#ff8a3d', '#ff4d4d', '#ffd166'], glow: '#ff7a2f', outline: '#451305' },
    { name: 'Grape', colors: ['#a855f7', '#7c3aed', '#d8b4fe'], glow: '#a855f7', outline: '#2e1065' },
    { name: 'Gold', colors: ['#ffd23f', '#ffb703', '#fff3b0'], glow: '#ffd23f', outline: '#4a2c00' },
    { name: 'Ice', colors: ['#e0f2fe', '#93c5fd', '#ffffff'], glow: '#bae6fd', outline: '#1e3a5f' },
    { name: 'Lava', colors: ['#ef4444', '#f97316', '#fde047'], glow: '#ff5722', outline: '#450a0a' },
    { name: 'Mint', colors: ['#34d399', '#10b981', '#a7f3d0'], glow: '#34d399', outline: '#064e3b' },
    { name: 'Bubblegum', colors: ['#f472b6', '#c084fc', '#fbcfe8'], glow: '#f472b6', outline: '#500724' },
    { name: 'Blue Steel', colors: ['#60a5fa', '#3b82f6', '#bfdbfe'], glow: '#60a5fa', outline: '#172554' },
    { name: 'Rose', colors: ['#fb7185', '#f43f5e', '#fecdd3'], glow: '#fb7185', outline: '#4c0519' }
  ]
};
