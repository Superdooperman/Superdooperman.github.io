// Music is Brook's night-city loop (audio/night-city-sneak-loop.ogg, with an mp3
// fallback for browsers that cannot decode Ogg Vorbis). SFX are Brook's file
// stings (audio/sfx/sfx-<name>.ogg, same mp3 fallback), with the original
// WebAudio blips kept as a fallback if a file fails to load. Starts on the first
// key/tap (browsers need a gesture); M mutes and the choice is kept in the save.
// Every call is wrapped: no audio is fine.
const MUSIC_OGG = 'audio/night-city-sneak-loop.ogg';
const MUSIC_MP3 = 'audio/night-city-sneak-loop.mp3';
const MUSIC_FADE = 0.75; // seconds, first play only; the file itself starts at full level
const SFX_GAP = 0.04; // seconds: short sounds may retrigger, but not stacked within a few ms
// A longer floor for the four sounds the post-sim hooks drive (js/sfx-hooks.js): a backstop so two callers
// in the same moment can never stack a zip, a creak or a step. The hooks keep their own cadence.
export const SFX_MIN_GAP = Object.freeze({ zip: 0.34, latch: 0.22, creak: 0.6, step: 0.1 });
// Each note: [freq, dur], a square blip, one after the other; or [freq, dur, { type, vol, attack, at }]:
// its own wave and volume, attack = s of fade-in, at = s from the sound's start (so partials overlap).
// Kept as the fallback when the matching audio/sfx/sfx-<name> file is missing.
export const SFX = {
  attach: [[880, 0.04]], pickup: [[988, 0.05], [1319, 0.08]], alert: [[330, 0.08], [440, 0.12]],
  caught: [[220, 0.12], [165, 0.25]], steal: [[523, 0.08], [659, 0.08], [784, 0.16]],
  clear: [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.3]], powerup: [[659, 0.06], [988, 0.12]],
  select: [[660, 0.04]], pause: [[440, 0.04]], over: [[196, 0.3]], tie: [[300, 0.06], [200, 0.1]],
  snuff: [[150, 0.1]], smoke: [[120, 0.15]],
  // set pieces (setpiece.js): the crack as it lets go, the crash or smash as it lands, a knockout
  crack: [[180, 0.03], [95, 0.06]], snap: [[1200, 0.02], [600, 0.04]],
  crash: [[110, 0.06], [70, 0.1], [45, 0.22]], smash: [[1568, 0.03], [2093, 0.03], [1175, 0.05], [80, 0.15]],
  ko: [[392, 0.05], [196, 0.12]],
  // the fog bell coming down (docks, synth only): a deep strike with two partials that hang on
  bell: [[196, 1.4, { type: 'sine', vol: 0.14, attack: 0.004 }], [470, 1.0, { type: 'sine', vol: 0.06, attack: 0.004 }], [784, 0.6, { type: 'triangle', vol: 0.035, attack: 0.004 }], [70, 0.2, { type: 'square', vol: 0.06 }]],
  // A feather restored (Rekindle). Fallback if sfx-restore fails to load: the original stand-in,
  // a soft two-partial chime, E6 with B6 over it, sine, 0.42 s, quieter than every blip above.
  // Nothing is created until it plays. STAND-IN for Brook's final sound.
  restore: [[1318.51, 0.42, { type: 'sine', vol: 0.045, attack: 0.008 }], [1975.53, 0.34, { type: 'sine', vol: 0.03, attack: 0.008, at: 0.08 }]],
  // The four hook sounds (js/sfx-hooks.js). Fallbacks if the matching file fails to load; quiet on purpose.
  // zip: a short rising rasp. latch: a small tick and a dull thunk. creak: a low saw that swells and fades.
  // step: one soft low tick.
  zip: [[330, 0.04, { type: 'sawtooth', vol: 0.03 }], [520, 0.05, { type: 'sawtooth', vol: 0.03, at: 0.04 }], [820, 0.06, { type: 'sawtooth', vol: 0.03, at: 0.09 }], [1250, 0.08, { type: 'sawtooth', vol: 0.025, at: 0.15 }]],
  latch: [[1760, 0.02, { type: 'square', vol: 0.04 }], [160, 0.08, { type: 'sine', vol: 0.06, at: 0.03 }]],
  creak: [[150, 0.3, { type: 'sawtooth', vol: 0.02, attack: 0.12 }], [185, 0.28, { type: 'sawtooth', vol: 0.015, attack: 0.1, at: 0.18 }]],
  step: [[120, 0.04, { type: 'sine', vol: 0.03, attack: 0.004 }]],
  // round 3 (synth only, no files yet): Moonrise swells up a fifth and an octave and folds back down;
  // the Finisher is a rip and a deep thump; the Launch a rising whoosh; Company attacks are cold and thin.
  moonrise: [[330, 0.5, { type: 'triangle', vol: 0.07, attack: 0.05 }], [495, 0.5, { type: 'triangle', vol: 0.06, attack: 0.05, at: 0.12 }], [660, 0.6, { type: 'triangle', vol: 0.06, attack: 0.05, at: 0.24 }], [1320, 0.9, { type: 'sine', vol: 0.05, attack: 0.1, at: 0.36 }]],
  moonwarn: [[990, 0.12, { type: 'triangle', vol: 0.05 }], [990, 0.12, { type: 'triangle', vol: 0.05, at: 0.25 }]],
  moonset: [[660, 0.3, { type: 'triangle', vol: 0.05, attack: 0.03 }], [495, 0.3, { type: 'triangle', vol: 0.05, attack: 0.03, at: 0.15 }], [330, 0.5, { type: 'triangle', vol: 0.05, attack: 0.03, at: 0.3 }]],
  finisher: [[900, 0.05, { type: 'sawtooth', vol: 0.06 }], [1500, 0.05, { type: 'sawtooth', vol: 0.05, at: 0.04 }], [90, 0.25, { type: 'sine', vol: 0.16, at: 0.08 }], [1760, 0.3, { type: 'triangle', vol: 0.04, at: 0.12 }]],
  launch: [[260, 0.08, { type: 'sawtooth', vol: 0.05 }], [420, 0.08, { type: 'sawtooth', vol: 0.05, at: 0.05 }], [700, 0.1, { type: 'sawtooth', vol: 0.045, at: 0.1 }], [1100, 0.16, { type: 'triangle', vol: 0.05, at: 0.16 }]],
  flap: [[180, 0.07, { type: 'triangle', vol: 0.09, attack: 0.01 }], [320, 0.06, { type: 'triangle', vol: 0.06, attack: 0.01, at: 0.05 }], [1480, 0.12, { type: 'sine', vol: 0.025, attack: 0.02, at: 0.08 }]], // round 4: the double jump, one wingbeat
  shards: [[1568, 0.05, { type: 'triangle', vol: 0.05 }], [2093, 0.1, { type: 'triangle', vol: 0.045, at: 0.05 }]],
  windup: [[1245, 0.1, { type: 'square', vol: 0.03 }], [1480, 0.12, { type: 'square', vol: 0.03, at: 0.12 }]],
  swing: [[240, 0.06, { type: 'sawtooth', vol: 0.05 }], [140, 0.08, { type: 'sawtooth', vol: 0.05, at: 0.05 }]],
  zap: [[1900, 0.03, { type: 'square', vol: 0.05 }], [700, 0.04, { type: 'square', vol: 0.05, at: 0.03 }], [1500, 0.05, { type: 'square', vol: 0.04, at: 0.07 }]],
  clang: [[1320, 0.1, { type: 'square', vol: 0.05 }], [880, 0.18, { type: 'triangle', vol: 0.07, at: 0.02 }]],
  hurt: [[260, 0.06], [130, 0.12]],
};
/** Round 3: the sound of a sim event, or null. The game and the dev rooms both dispatch through it. */
const R3_SFX = Object.freeze({ 'moonrise-start': 'moonrise', 'moonrise-warn': 'moonwarn', 'moonrise-end': 'moonset', 'lark-finish': 'finisher', 'lark-launch': 'launch', 'double-jump': 'flap',
  shards: 'shards', 'guard-windup': 'windup', 'drone-lock': 'windup', 'guard-attack': 'swing', 'drone-zap': 'zap', 'flare-land': 'zap', 'shield-clang': 'clang', 'wren-hit': 'hurt', 'drone-down': 'ko' });
export const r3Sfx = (e) => R3_SFX[e.type] || null;
/** Moonrise music: the loop runs this much faster (so higher), with a soft high fifth over it. */
export const MOON_MUSIC = Object.freeze({ rate: 1.16, ramp: 0.6, pad: Object.freeze([659.26, 987.77]), padVol: 0.018 });
/** Engine event name -> file stem under audio/sfx/ (ogg, plus mp3 for iOS Safari).
 *  zip, latch, creak and step are driven by the post-sim hooks (js/sfx-hooks.js), not by sim events. */
export const SFX_FILES = {
  attach: 'audio/sfx/sfx-attach', pickup: 'audio/sfx/sfx-pickup', alert: 'audio/sfx/sfx-alert',
  caught: 'audio/sfx/sfx-caught', tie: 'audio/sfx/sfx-tie', powerup: 'audio/sfx/sfx-powerup',
  snuff: 'audio/sfx/sfx-snuff', smoke: 'audio/sfx/sfx-smoke', steal: 'audio/sfx/sfx-steal',
  clear: 'audio/sfx/sfx-clear', pause: 'audio/sfx/sfx-pause', select: 'audio/sfx/sfx-select',
  over: 'audio/sfx/sfx-over', crack: 'audio/sfx/sfx-crack', snap: 'audio/sfx/sfx-snap',
  crash: 'audio/sfx/sfx-crash', smash: 'audio/sfx/sfx-smash', ko: 'audio/sfx/sfx-ko',
  restore: 'audio/sfx/sfx-restore',
  zip: 'audio/sfx/sfx-zip', latch: 'audio/sfx/sfx-latch', creak: 'audio/sfx/sfx-creak', step: 'audio/sfx/sfx-step',
};
/** The sound a sim event makes: the set pieces (each type names its own in setpiece.js fx) and a
 *  Rekindle restore. game.js (the night) and main.js (the dev rooms) both dispatch through it. */
export function setpieceSfx(e) {
  if (e.type === 'setpiece-drop' || e.type === 'setpiece-land') return e.sound && SFX[e.sound] ? e.sound : null;
  if (e.type === 'rekindle') return 'restore'; // one event per feather
  if (e.type === 'setpiece-tug') return 'crack';
  if (e.type === 'board-break') return e.kind === 'glass' ? 'crash' : 'smash'; // round 4
  if (e.type === 'guard-down' || e.type === 'guard-stun') return 'ko';
  return null;
}

function canPlay(type) {
  try {
    const Audio = globalThis.Audio;
    if (!Audio) return false;
    const t = new Audio().canPlayType(type);
    return t === 'probably' || t === 'maybe';
  } catch { return false; }
}
/** Prefer the OGG. MP3 is the fallback when Ogg Vorbis is missing (iOS Safari). */
export function mediaExt() {
  if (canPlay('audio/ogg; codecs="vorbis"') || canPlay('audio/ogg')) return '.ogg';
  if (canPlay('audio/mpeg')) return '.mp3';
  return '.ogg';
}
/** Prefer the OGG (exact loop, seam baked in). MP3 is the fallback when Ogg Vorbis is missing. */
export function musicSrc() { return (mediaExt() === '.mp3' ? MUSIC_MP3 : MUSIC_OGG); }
export const MUSIC_FILES = { ogg: MUSIC_OGG, mp3: MUSIC_MP3, fade: MUSIC_FADE };
export function sfxSrc(name) {
  const stem = SFX_FILES[name];
  return stem ? stem + mediaExt() : null;
}

function decodeAudio(ctx, data) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const ok = (b) => { if (!settled) { settled = true; resolve(b); } };
    const err = (e) => { if (!settled) { settled = true; reject(e); } };
    try {
      const p = ctx.decodeAudioData(data, ok, err);
      if (p && typeof p.then === 'function') p.then(ok, err);
    } catch (e) { err(e); }
  });
}

export function createAudio({ volume = 0.5, mute = false, music = true } = {}) { // music false: blips only (the dev room shell)
  const a = { askedAt: 0, ctx: null, gain: null, mute, volume, started: false, musicNode: null, musicGain: null, musicSrc: null, musicLoop: false, sfxBuf: {}, sfxUrl: {}, sfxAt: {}, lastSfx: null, sfxReady: Promise.resolve() };
  function tone(freq, t, dur, vol, type = 'square', attack = 0) {
    const o = a.ctx.createOscillator(); const g = a.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    if (attack > 0) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); } else g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(a.gain); o.start(t); o.stop(t + dur + 0.02);
  }
  function playSynth(name, t0, vol = 1) {
    let t = t0;
    for (const [f, d, o] of SFX[name] || []) {
      if (o) tone(f, t0 + (o.at || 0), d, o.vol * vol, o.type, o.attack);
      else tone(f, t, d, 0.08 * vol);
      t += d;
    }
  }
  async function startLoop() {
    try {
      if (!a.ctx || !music) return;
      const src = musicSrc();
      a.musicSrc = src;
      const res = await fetch(src);
      if (!res.ok) return;
      const buf = await decodeAudio(a.ctx, await res.arrayBuffer());
      if (!a.ctx) return;
      const g = a.ctx.createGain();
      const node = a.ctx.createBufferSource();
      node.buffer = buf;
      node.loop = true;
      node.loopStart = 0;
      node.loopEnd = buf.duration;
      g.connect(a.gain);
      node.connect(g);
      const t = a.ctx.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(1, t + MUSIC_FADE);
      node.start(t);
      a.musicGain = g;
      a.musicNode = node;
      a.musicLoop = true;
    } catch { /* no sound is fine */ }
  }
  async function loadSfx() {
    try {
      if (!a.ctx) return;
      const ext = mediaExt();
      await Promise.all(Object.keys(SFX_FILES).map(async (name) => {
        try {
          const url = SFX_FILES[name] + ext;
          const res = await fetch(url);
          if (!res.ok) return;
          const buf = await decodeAudio(a.ctx, await res.arrayBuffer());
          a.sfxBuf[name] = buf;
          a.sfxUrl[name] = url;
        } catch { /* this name keeps the synthesized fallback */ }
      }));
    } catch { /* no sound is fine */ }
  }
  a.start = () => {
    // Started by a gamepad button, a phone may leave the sound suspended until a finger touches the
    // screen: every later start() asks again instead of returning early for good.
    if (a.started) { try { if (a.ctx && a.ctx.state && a.ctx.state !== 'running' && a.ctx.state !== 'closed') a.ctx.resume(); } catch { /* ignore */ } return; }
    try {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      a.ctx = new AC(); a.gain = a.ctx.createGain(); a.gain.connect(a.ctx.destination);
      a.gain.gain.value = a.mute ? 0 : a.volume;
      a.started = true; a.askedAt = Date.now();
      try { if (a.ctx.resume) a.ctx.resume(); } catch { /* ignore */ }
      a.sfxReady = loadSfx();
      if (music) startLoop();
    } catch { a.ctx = null; }
  };
  a.setMute = (m) => { a.mute = !!m; try { if (a.gain) a.gain.gain.value = a.mute ? 0 : a.volume; } catch { /* ignore */ } };
  /** Play one sound. volume (optional, 0..1, default 1): a per-voice level under the master volume; the
   *  hooks use it for quieter steps. Presentation only. */
  a.sfx = (name, volume = 1) => {
    try {
      if (!a.ctx) return;
      if (a.ctx.state === 'suspended' && a.ctx.currentTime === 0 && Date.now() - a.askedAt > 500) return; // still locked: do not stack sounds up for the moment it opens
      const vol = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 1;
      if (a.mute) { a.lastSfx = { name, played: false, via: 'muted' }; return; }
      const t0 = a.ctx.currentTime;
      if (a.sfxAt[name] != null && t0 - a.sfxAt[name] < Math.max(SFX_GAP, SFX_MIN_GAP[name] || 0)) {
        a.lastSfx = { name, played: false, via: 'debounce' };
        return;
      }
      const buf = a.sfxBuf[name];
      if (buf) {
        const src = a.ctx.createBufferSource();
        src.buffer = buf;
        if (vol < 1) { const g = a.ctx.createGain(); g.gain.value = vol; g.connect(a.gain); src.connect(g); } else src.connect(a.gain);
        src.start(t0);
        a.sfxAt[name] = t0;
        a.lastSfx = { name, played: true, via: 'file', src: a.sfxUrl[name], volume: vol };
        return;
      }
      playSynth(name, t0, vol);
      a.sfxAt[name] = t0;
      a.lastSfx = { name, played: true, via: 'synth', volume: vol };
    } catch { /* ignore */ }
  };
  /** One queued sound from game.sfx (a name, or { name, volume } from the hooks). */
  a.play = (s) => { if (typeof s === 'string') a.sfx(s); else if (s && s.name) a.sfx(s.name, s.volume); };
  /** Moonrise on or off (called every frame; only a change does anything): the music lifts, then settles. */
  a.moon = false; a.moonPad = [];
  a.setMoon = (on) => {
    if (!!on === a.moon) return; a.moon = !!on;
    try {
      if (!a.ctx) return;
      const t = a.ctx.currentTime; const r = a.musicNode && a.musicNode.playbackRate;
      if (r) { r.cancelScheduledValues(t); r.setValueAtTime(r.value, t); r.linearRampToValueAtTime(on ? MOON_MUSIC.rate : 1, t + MOON_MUSIC.ramp); }
      for (const p of a.moonPad) { p.g.gain.cancelScheduledValues(t); p.g.gain.setValueAtTime(MOON_MUSIC.padVol, t); p.g.gain.linearRampToValueAtTime(0.0001, t + MOON_MUSIC.ramp); p.o.stop(t + MOON_MUSIC.ramp + 0.05); }
      a.moonPad = [];
      if (on && music) for (const f of MOON_MUSIC.pad) {
        const o = a.ctx.createOscillator(); const g = a.ctx.createGain(); o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(MOON_MUSIC.padVol, t + MOON_MUSIC.ramp);
        o.connect(g); g.connect(a.gain); o.start(t); a.moonPad.push({ o, g });
      }
    } catch { /* no sound is fine */ }
  };
  a.musicInfo = () => ({ src: a.musicSrc, loop: a.musicLoop, fade: MUSIC_FADE, started: a.started && !!a.musicNode });
  a.sfxInfo = () => ({ ext: mediaExt(), loaded: Object.keys(a.sfxBuf).sort(), last: a.lastSfx, gap: SFX_GAP });
  return a;
}
