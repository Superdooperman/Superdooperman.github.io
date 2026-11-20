// Music: Brook's original loops, decoded once and played through WebAudio.
// API used by the game: createMusic() -> { play(id), stop(), setEnabled(on), setPaused(reason, on), sting(), kick() }.
// Scene track ids are kept from the old placeholder score and mapped onto the two loops below.
// Everything here fails silently: if fetch or decode fails, the game simply runs without music (SFX still work).
import { audioCtx, buses } from './core.js';

export const TRACK_IDS = ['title', 'map', 'level', 'tense', 'lounge', 'ending'];
// Action levels -> chase; title, map, menus, story, auditions, casting call, endings, credits -> casino.
export const TRACK_FILE = { title: 'casino', map: 'casino', lounge: 'casino', ending: 'casino', level: 'chase', tense: 'chase' };
export const MUSIC_FILES = { chase: 'audio/music/bond-loop-chase', casino: 'audio/music/bond-loop-casino', sting: 'audio/music/bond-sting-complete' };
const FADE = 0.5; // equal-power crossfade between loops (s)
const DUCK = 0.3; // fade the loop out this fast when the sting starts (s)

// .ogg everywhere it plays (no MP3 encoder delay, so seamless loops); .mp3 for Safari/iOS.
export function musicExt() {
  try {
    if (typeof Audio !== 'undefined' && new Audio().canPlayType('audio/ogg; codecs="vorbis"')) return 'ogg';
  } catch { /* fall through */ }
  return 'mp3';
}

// Equal-power fade curves: out = v0*cos(x*pi/2), in = sin(x*pi/2).
function curve(from, to, n = 64) {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    c[i] = to > from ? from + (to - from) * Math.sin((x * Math.PI) / 2) : to + (from - to) * Math.cos((x * Math.PI) / 2);
  }
  return c;
}
function ramp(param, ctx, to, dur) {
  const t = ctx.currentTime;
  const from = param.value;
  try {
    param.cancelScheduledValues(t);
    param.setValueCurveAtTime(curve(from, to), t, dur);
  } catch {
    try { param.cancelScheduledValues(t); param.setTargetAtTime(to, t, dur / 4); } catch { /* ignore */ }
  }
}
function decode(ctx, data) {
  return new Promise((res, rej) => {
    try {
      const p = ctx.decodeAudioData(data, res, rej); // callback form for old Safari; promise form elsewhere
      if (p && typeof p.then === 'function') p.then(res, rej);
    } catch (e) { rej(e); }
  });
}

export function createMusic() {
  let enabled = true, wanted = null, loading = false, plays = 0;
  const paused = new Set();
  const buffers = {}, failed = {};
  let cur = null; // { key, src, gain, t0 }
  let resume = null; // { key, offset } after a pause
  let stingNode = null, stingToken = 0;

  function load() {
    const ctx = audioCtx();
    if (loading || !ctx || typeof fetch !== 'function') return;
    loading = true;
    const ext = musicExt();
    // casino first: it is what the title screen wants
    for (const key of ['casino', 'chase', 'sting']) {
      fetch(`${MUSIC_FILES[key]}.${ext}`)
        .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then(ab => decode(ctx, ab))
        .then(buf => { buffers[key] = buf; refresh(); }, () => { failed[key] = true; })
        .catch(() => { failed[key] = true; });
    }
  }

  function fadeOut(node, dur = FADE, remember = false) {
    const ctx = audioCtx();
    if (!node || !ctx) return;
    if (remember && node.t0 !== undefined && node.src.buffer) {
      resume = { key: node.key, offset: (ctx.currentTime - node.t0) % node.src.buffer.duration };
    }
    ramp(node.gain.gain, ctx, 0, dur);
    try { node.src.stop(ctx.currentTime + dur + 0.05); } catch { /* already stopped */ }
    node.src.onended = () => { try { node.src.disconnect(); node.gain.disconnect(); } catch { /* ignore */ } };
  }

  function startLoop(key) {
    const ctx = audioCtx(), buf = buffers[key];
    const { musicBus } = buses();
    if (!ctx || !buf || !musicBus) return;
    let offset = 0;
    if (resume && resume.key === key) offset = resume.offset;
    resume = null;
    try {
      const src = ctx.createBufferSource(), gain = ctx.createGain();
      src.buffer = buf; src.loop = true; src.loopStart = 0; src.loopEnd = buf.duration;
      gain.gain.value = 0;
      src.connect(gain); gain.connect(musicBus);
      const t = ctx.currentTime;
      src.start(t, offset);
      ramp(gain.gain, ctx, 1, FADE);
      cur = { key, src, gain, t0: t - offset };
    } catch { cur = null; }
  }

  // Reconcile what is playing with what should be playing.
  function refresh() {
    const ctx = audioCtx();
    if (!ctx) return;
    const silent = !enabled || paused.size > 0;
    if (silent && stingNode) stopSting();
    const key = silent || stingNode ? null : TRACK_FILE[wanted] || null;
    if (cur && cur.key === key) return;
    if (cur) { fadeOut(cur, stingNode ? DUCK : FADE, paused.size > 0); cur = null; }
    if (key && buffers[key]) startLoop(key);
  }

  function stopSting() {
    const ctx = audioCtx();
    const n = stingNode;
    stingNode = null; stingToken++;
    if (n && ctx) fadeOut(n, 0.15);
  }

  return {
    tracks: TRACK_IDS,
    play(id) { wanted = id; plays++; refresh(); },
    stop() { wanted = null; refresh(); },
    setEnabled(on) { enabled = !!on; refresh(); },
    setPaused(reason, on) {
      if (on === paused.has(reason)) return;
      if (on) paused.add(reason); else paused.delete(reason);
      refresh();
    },
    // Called on every user gesture: audio may now be unlocked, so lazy-load and start.
    kick() { load(); refresh(); },
    // Level-complete sting: duck the loop, play once, then the casino loop resumes.
    // Returns false when the sting can't play (not loaded, failed, muted) so the caller can use an SFX instead.
    sting() {
      const ctx = audioCtx(), buf = buffers.sting;
      const { musicBus } = buses();
      if (!enabled || paused.size || !ctx || !buf || !musicBus || ctx.state !== 'running') return false;
      if (stingNode) stopSting();
      const token = ++stingToken;
      const playsAtStart = plays;
      try {
        const src = ctx.createBufferSource(), gain = ctx.createGain();
        src.buffer = buf; src.loop = false;
        src.connect(gain); gain.connect(musicBus);
        stingNode = { key: 'sting', src, gain };
        src.onended = () => {
          try { src.disconnect(); gain.disconnect(); } catch { /* ignore */ }
          if (token !== stingToken) return;
          stingNode = null;
          if (plays === playsAtStart) wanted = 'lounge'; // no scene asked for music meanwhile: back to casino
          refresh();
        };
        refresh(); // ducks the current loop
        src.start(ctx.currentTime + 0.05);
        return true;
      } catch {
        stingNode = null;
        refresh();
        return false;
      }
    },
    // Debug / test info.
    info() {
      return { wanted, playing: cur ? cur.key : null, sting: !!stingNode, enabled, paused: [...paused], loaded: Object.keys(buffers), failed: Object.keys(failed), ext: musicExt() };
    },
    get current() { return cur ? cur.key : null; },
  };
}
