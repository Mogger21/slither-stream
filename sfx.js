/*
 * Slither Stream — small Web Audio sound effects engine (no audio files).
 * Exposes window.SlitherSfx = { play(name, opts), unlock(), setEnabled(on), isEnabled() }.
 * Mute with ?sfx=0 on the overlay URL, or set sound.enabled / sound.volume in config.js.
 */
(function () {
  'use strict';

  var CFG = window.SLITHER_CONFIG || {};
  var SOUND = CFG.sound || {};
  var params = null;
  try { params = new URLSearchParams(window.location.search); } catch (e) { params = null; }

  function flagOn(name, fallback) {
    if (!params) return fallback;
    var v = params.get(name);
    if (v === null) return fallback;
    return !/^(0|false|off|no|none)$/i.test(String(v).trim());
  }

  var enabled = flagOn('sfx', SOUND.enabled !== false);
  var rawVolume = SOUND.volume === undefined ? 0.5 : Number(SOUND.volume);
  var volume = isFinite(rawVolume) ? Math.max(0, Math.min(1, rawVolume)) : 0.5;
  var ctx = null;
  var master = null;
  var lastAt = {};
  var hooked = false;
  var MIN_GAP_MS = 45;
  var noiseCache = {};
  var lastMasterVolume = -1;

  function ensureCtx() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = volume;
      master.connect(ctx.destination);
    } catch (e) { ctx = null; master = null; }
    return ctx;
  }

  function resumeCtx() {
    if (!ctx || ctx.state !== 'suspended' || typeof ctx.resume !== 'function') return;
    try {
      var p = ctx.resume();
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* ignore */ }
  }

  function unlock() {
    if (!ensureCtx()) return;
    resumeCtx();
  }

  function hookGestures() {
    if (hooked || typeof window.addEventListener !== 'function') return;
    hooked = true;
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
  }

  // Schedule one short oscillator note.
  function tone(t0, freq, dur, type, gain, slideTo) {
    if (!ctx || !master) return;
    try {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      var f0 = Math.max(40, Math.min(8000, freq));
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f0, t0);
      if (slideTo) {
        o.frequency.exponentialRampToValueAtTime(Math.max(40, Math.min(8000, slideTo)), t0 + dur);
      }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.min(0.02, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.03);
      o.onended = function () {
        try { o.disconnect(); g.disconnect(); } catch (e) { /* already gone */ }
      };
    } catch (e) { /* never throw from sound */ }
  }

  // Short filtered noise sweep.
  function noise(t0, dur, gain, fromHz, toHz) {
    if (!ctx || !master) return;
    try {
      var frames = Math.max(1, Math.floor(ctx.sampleRate * dur));
      // Reuse the same decaying noise buffer per length instead of building a new
      // AudioBuffer on every boost sound.
      var key = frames + '@' + ctx.sampleRate;
      var buf = noiseCache[key];
      if (!buf) {
        buf = ctx.createBuffer(1, frames, ctx.sampleRate);
        var data = buf.getChannelData(0);
        for (var i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
        noiseCache[key] = buf;
      }
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(Math.max(60, fromHz), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(60, toHz), t0 + dur);
      filter.Q.value = 1.2;
      var g = ctx.createGain();
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start(t0);
      src.stop(t0 + dur + 0.03);
      src.onended = function () {
        try { src.disconnect(); filter.disconnect(); g.disconnect(); } catch (e) { /* already gone */ }
      };
    } catch (e) { /* never throw from sound */ }
  }

  var SOUNDS = {
    eat: function (t, p) {
      tone(t, 520 * p, 0.09, 'triangle', 0.16, 760 * p);
    },
    bigEat: function (t, p) {
      tone(t, 660 * p, 0.1, 'triangle', 0.16);
      tone(t + 0.08, 990 * p, 0.16, 'sine', 0.15);
    },
    kill: function (t, p) {
      tone(t, 523 * p, 0.11, 'triangle', 0.16);
      tone(t + 0.09, 659 * p, 0.11, 'triangle', 0.16);
      tone(t + 0.18, 880 * p, 0.22, 'triangle', 0.17);
    },
    death: function (t, p) {
      tone(t, 420 * p, 0.38, 'sawtooth', 0.1, 90 * p);
    },
    boost: function (t, p) {
      noise(t, 0.28, 0.14, 420 * p, 1900 * p);
    },
    join: function (t, p) {
      tone(t, 360 * p, 0.08, 'sine', 0.16);
      tone(t + 0.08, 540 * p, 0.12, 'sine', 0.15);
    },
    orbs: function (t, p) {
      var notes = [880, 1100, 1320, 1760];
      for (var i = 0; i < notes.length; i++) tone(t + i * 0.055, notes[i] * p, 0.14, 'sine', 0.11);
    },
    toggle: function (t, p) {
      tone(t, 700 * p, 0.06, 'square', 0.06);
    },
    sub: function (t, p) {
      tone(t, 784 * p, 0.13, 'sine', 0.15);
      tone(t + 0.12, 1175 * p, 0.24, 'sine', 0.15);
    },
    bits: function (t, p) {
      tone(t, 988 * p, 0.09, 'square', 0.06);
      tone(t + 0.08, 1319 * p, 0.22, 'square', 0.06);
    },
    raid: function (t, p) {
      tone(t, 523 * p, 0.12, 'triangle', 0.15);
      tone(t + 0.11, 659 * p, 0.12, 'triangle', 0.15);
      tone(t + 0.22, 784 * p, 0.3, 'triangle', 0.16);
      tone(t + 0.22, 1047 * p, 0.3, 'sine', 0.09);
    }
  };

  function play(name, opts) {
    if (!enabled) return;
    var fn = SOUNDS[name];
    if (!fn) return;
    try {
      var nowMs = (window.performance && performance.now) ? performance.now() : Date.now();
      if (lastAt[name] && nowMs - lastAt[name] < MIN_GAP_MS) return;
      lastAt[name] = nowMs;
      hookGestures();
      if (!ensureCtx()) return;
      resumeCtx();
      var o = opts || {};
      var p = Number(o.pitch);
      if (!isFinite(p) || p <= 0) p = 1;
      p = Math.max(0.5, Math.min(2.0, p));
      if (lastMasterVolume !== volume) { master.gain.value = volume; lastMasterVolume = volume; }
      fn(ctx.currentTime + 0.005, p);
    } catch (e) { /* never throw from sound */ }
  }

  function setEnabled(on) { enabled = !!on; }
  function isEnabled() { return enabled; }

  hookGestures();
  window.SlitherSfx = { play: play, unlock: unlock, setEnabled: setEnabled, isEnabled: isEnabled };
})();
