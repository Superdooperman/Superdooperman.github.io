// Music player and layered WebAudio effects: compressor, convolution reverb and distance falloff.
import settings, { onSetting } from './settings.js';

export const TRACKS = {
  title: ['title-theme', true],
  s0: ['sortie1-cislunar', true], s1: ['sortie2-schrodinger', true], s2: ['sortie3-trench', true], s3: ['sortie4-fork', true],
  s4: ['sortie5-stabzug', true], s5: ['sortie6-staff', true], s6: ['sortie7-escape', true],
  boss: ['sortie3-boss', true], eject: ['sortie3-eject', true], sichelDown: ['sortie3-sichel-down', false], sichelGone: ['sortie3-sichel-gone', false],
  rescue: ['sortie4-rescue', true], forkLive: ['sortie4-fork-live', true], forkDead: ['sortie4-fork-dead', true],
};

let ctx = null;
let master = null;
let musicBus = null;
let duckBus = null;
let sfxBus = null;
let voiceBus = null;
let wet = null;
let noise = null;
let engine = null;
let want = null;
let playing = null;
const voices = new Map();
const decks = [];
const lastAt = {};

const now = () => ctx.currentTime;
const ready = () => ctx && ctx.state === 'running';

function build() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -15;
  comp.knee.value = 14;
  comp.ratio.value = 5;
  comp.attack.value = 0.004;
  comp.release.value = 0.2;
  master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(comp).connect(ctx.destination);
  const bus = (to = master) => {
    const g = ctx.createGain();
    g.connect(to);
    return g;
  };
  duckBus = bus();
  musicBus = bus(duckBus);
  sfxBus = bus();
  voiceBus = bus();
  // Reverb: a dark metallic hall built from decaying noise.
  const len = ctx.sampleRate * 2.4;
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      lp += (Math.random() * 2 - 1 - lp) * (0.55 * (1 - t) + 0.05);
      d[i] = lp * (1 - t) ** 3.2;
    }
  }
  const conv = ctx.createConvolver();
  conv.buffer = ir;
  wet = ctx.createGain();
  wet.gain.value = 0.32;
  wet.connect(conv).connect(sfxBus);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  for (let i = 0; i < 2; i++) {
    const el = new Audio();
    el.preload = 'auto';
    const g = bus(musicBus);
    g.gain.value = 0;
    ctx.createMediaElementSource(el).connect(g);
    decks.push({ el, g });
  }
  levels();
}

function levels() {
  if (!ctx) return;
  musicBus.gain.setTargetAtTime(settings.music * 0.62, now(), 0.05);
  sfxBus.gain.setTargetAtTime(settings.sfx * 0.8, now(), 0.05);
  voiceBus.gain.setTargetAtTime(settings.voice * 1.25, now(), 0.05);
}
onSetting(levels);

function out(vol, pan = 0, send = 0.4) {
  const g = ctx.createGain();
  g.gain.value = vol;
  const p = ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  g.connect(p);
  p.connect(sfxBus);
  if (send) {
    const s = ctx.createGain();
    s.gain.value = send;
    p.connect(s).connect(wet);
  }
  return g;
}

function env(param, t, peak, attack, decay) {
  param.setValueAtTime(0.0001, t);
  param.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  param.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function tone(dst, { type = 'sine', f0, f1 = f0, vol, attack = 0.004, decay, at = 0 }) {
  const t = now() + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + attack + decay);
  env(g.gain, t, vol, attack, decay);
  o.connect(g).connect(dst);
  o.start(t);
  o.stop(t + attack + decay + 0.03);
}

function hiss(dst, { type = 'bandpass', f0, f1 = f0, q = 0.8, vol, attack = 0.003, decay, at = 0 }) {
  const t = now() + at;
  const s = ctx.createBufferSource();
  s.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(25, f1), t + attack + decay);
  const g = ctx.createGain();
  env(g.gain, t, vol, attack, decay);
  s.connect(f).connect(g).connect(dst);
  s.start(t, Math.random() * 1.2);
  s.stop(t + attack + decay + 0.03);
}

/** Rate-limits a sound so stacked events don't turn to mush. */
function gate(name, gap) {
  if (!ready()) return false;
  if (now() - (lastAt[name] ?? -9) < gap) return false;
  lastAt[name] = now();
  return true;
}

const near = (d) => 1 / (1 + (d / 170) ** 1.4);

const audio = {
  unlock() {
    if (!ctx) build();
    if (ctx.state !== 'running') ctx.resume().then(() => { if (want) audio.music(want, 0.6, true); }).catch(() => {});
    else if (want && playing !== want) audio.music(want, 0.6, true);
  },

  /** Crossfade to a track by key. Requests made before unlock start as soon as audio is allowed. */
  music(key, fade = 1.2, force = false) {
    want = key;
    if (!ctx || (playing === key && !force)) return;
    if (playing === key && !decks[0].el.paused) return;
    playing = key;
    const [cur, nxt] = decks;
    decks.reverse();
    const t = now();
    cur.g.gain.cancelScheduledValues(t);
    cur.g.gain.setTargetAtTime(0, t, fade / 3);
    setTimeout(() => { if (decks[0] !== cur) cur.el.pause(); }, fade * 1000 + 200);
    if (!key) return;
    const [file, loop] = TRACKS[key];
    nxt.el.src = `./music/${file}.mp3`;
    nxt.el.loop = loop;
    nxt.g.gain.cancelScheduledValues(t);
    nxt.g.gain.setValueAtTime(0.0001, t);
    nxt.g.gain.setTargetAtTime(1, t, fade / 3);
    nxt.el.play().catch(() => { playing = null; });
  },
  get track() { return want; },
  pauseMusic(on) {
    if (!ctx || !decks[0]) return;
    if (on) decks[0].el.pause();
    else if (want) decks[0].el.play().catch(() => {});
    audio.engine(null);
  },
  duck(sec) {
    if (!ready()) return;
    const g = duckBus.gain;
    const t = now();
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0.42, t, 0.08);
    g.setTargetAtTime(1, t + sec, 0.35);
  },

  async preloadVoice(urls) {
    const q = [...urls];
    const one = async () => { while (q.length) await loadVoice(q.shift()); };
    await Promise.all([one(), one(), one(), one()]);
  },
  playVoice(url, cb) {
    if (!ctx || ctx.state === 'closed') return null;
    audio.squelch();
    const t0 = performance.now();
    loadVoice(url).then((b) => {
      if (!b || !ready() || performance.now() - t0 > 900) return;
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.connect(voiceBus);
      s.start(now() + 0.06);
      cb(s);
    });
    return null;
  },

  /** Radial engine: two detuned saws, a firing-rate pulse and slipstream noise. */
  engine(throttle, boost = 0) {
    if (!ready()) return;
    if (throttle == null) {
      if (engine) engine.g.gain.setTargetAtTime(0, now(), 0.12);
      return;
    }
    if (!engine) {
      const g = ctx.createGain();
      g.gain.value = 0;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      lp.Q.value = 1.1;
      lp.connect(g).connect(sfxBus);
      const osc = [[1, 'sawtooth', 0.32], [1.007, 'sawtooth', 0.28], [0.5, 'square', 0.22], [2.02, 'triangle', 0.12]].map(([m, type, v]) => {
        const o = ctx.createOscillator();
        o.type = type;
        const a = ctx.createGain();
        a.gain.value = v;
        o.connect(a).connect(lp);
        o.start();
        return { o, m };
      });
      const lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.type = 'triangle';
      lg.gain.value = 0.05;
      lfo.connect(lg).connect(g.gain);
      lfo.start();
      const n = ctx.createBufferSource();
      n.buffer = noise;
      n.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 0.6;
      const ng = ctx.createGain();
      ng.gain.value = 0;
      n.connect(bp).connect(ng).connect(sfxBus);
      n.start();
      engine = { g, lp, osc, lfo, bp, ng };
    }
    const t = now();
    const f = 44 + throttle * 26 + boost * 24;
    for (const { o, m } of engine.osc) o.frequency.setTargetAtTime(f * m, t, 0.12);
    engine.lfo.frequency.setTargetAtTime(f / 3.5, t, 0.1);
    engine.lp.frequency.setTargetAtTime(280 + throttle * 260 + boost * 620, t, 0.15);
    engine.g.gain.setTargetAtTime(0.11 + boost * 0.06, t, 0.15);
    engine.bp.frequency.setTargetAtTime(500 + boost * 1100, t, 0.2);
    engine.ng.gain.setTargetAtTime(0.018 + boost * 0.09, t, 0.15);
    if (engine.g.gain.value === 0) engine.ng.gain.value = 0;
  },
  silence() {
    if (!engine) return;
    engine.g.gain.setTargetAtTime(0, now(), 0.08);
    engine.ng.gain.setTargetAtTime(0, now(), 0.08);
  },

  cannon() {
    if (!gate('cannon', 0.05)) return;
    const d = out(0.5, 0, 0.18);
    const j = 0.94 + Math.random() * 0.12;
    tone(d, { type: 'triangle', f0: 170 * j, f1: 46, vol: 0.62, decay: 0.11 });
    hiss(d, { f0: 2300 * j, f1: 620, q: 0.7, vol: 0.42, decay: 0.055 });
    hiss(d, { type: 'lowpass', f0: 900, f1: 160, vol: 0.44, decay: 0.12 });
    tone(d, { type: 'square', f0: 940 * j, f1: 320, vol: 0.06, decay: 0.03 });
  },
  enemyGun(dist, pan = 0) {
    if (dist > 700 || !gate('egun', 0.07)) return;
    const d = out(0.42 * near(dist), pan, 0.5);
    tone(d, { type: 'sawtooth', f0: 330, f1: 90, vol: 0.3, decay: 0.12 });
    hiss(d, { f0: 1300, f1: 400, vol: 0.4, decay: 0.1 });
  },
  hitmark() {
    if (!gate('mark', 0.045)) return;
    const d = out(0.2, 0, 0.1);
    tone(d, { type: 'square', f0: 1900, f1: 1500, vol: 0.16, decay: 0.03 });
    hiss(d, { f0: 4200, q: 3, vol: 0.4, decay: 0.035 });
  },
  clang() {
    if (!gate('clang', 0.08)) return;
    const d = out(0.17, 0, 0.5);
    for (const f of [820, 1310, 2140]) tone(d, { type: 'triangle', f0: f, f1: f * 0.985, vol: 0.2, decay: 0.16 });
  },
  hull() {
    if (!gate('hull', 0.08)) return;
    const d = out(0.85, 0, 0.35);
    tone(d, { f0: 120, f1: 38, vol: 0.8, decay: 0.26 });
    for (const f of [233, 391, 617, 1043]) tone(d, { type: 'triangle', f0: f * (0.97 + Math.random() * 0.06), vol: 0.16, decay: 0.3 });
    hiss(d, { f0: 1700, f1: 260, vol: 0.55, decay: 0.16 });
  },
  shield() {
    if (!gate('shield', 0.08)) return;
    const d = out(0.6, 0, 0.5);
    tone(d, { type: 'sawtooth', f0: 700, f1: 130, vol: 0.2, decay: 0.24 });
    tone(d, { f0: 150, f1: 48, vol: 0.55, decay: 0.2 });
    hiss(d, { f0: 3600, f1: 900, q: 2, vol: 0.4, decay: 0.2 });
  },
  flak(dist, pan = 0) {
    if (!gate('flak', 0.06)) return;
    const d = out(0.85 * near(dist * 0.8), pan, 0.7);
    hiss(d, { f0: 2600, f1: 300, q: 0.5, vol: 0.8, decay: 0.09 });
    tone(d, { f0: 130, f1: 34, vol: 0.85, decay: 0.36 });
    hiss(d, { type: 'lowpass', f0: 700, f1: 70, vol: 0.6, decay: 0.5 });
  },
  boom(size, dist, pan = 0) {
    if (!gate('boom', 0.05)) return;
    const k = Math.min(1.5, size / 11);
    const d = out(0.95 * near(dist) * (0.7 + k * 0.3), pan, 0.85);
    hiss(d, { f0: 3000, f1: 420, q: 0.4, vol: 0.62, decay: 0.12 });
    tone(d, { f0: 105, f1: 25, vol: 1, decay: 0.7 + k * 0.5 });
    tone(d, { type: 'triangle', f0: 62, f1: 22, vol: 0.62, decay: 0.95 + k * 0.6, at: 0.03 });
    hiss(d, { type: 'lowpass', f0: 1100, f1: 48, vol: 0.85, decay: 0.95 + k * 0.8 });
    for (let i = 0; i < 4; i++) hiss(d, { f0: 500 + Math.random() * 1500, q: 2, vol: 0.18, decay: 0.09, at: 0.12 + Math.random() * 0.5 });
  },
  roll() {
    if (!gate('roll', 0.2)) return;
    const d = out(0.75, 0, 0.5);
    hiss(d, { f0: 380, f1: 2700, q: 1.6, vol: 0.55, attack: 0.16, decay: 0.32 });
    hiss(d, { type: 'highpass', f0: 2600, f1: 5200, vol: 0.12, attack: 0.1, decay: 0.3 });
    tone(d, { f0: 190, f1: 430, vol: 0.13, attack: 0.12, decay: 0.3 });
  },
  boost() {
    if (!gate('boost', 0.4)) return;
    const d = out(0.7, 0, 0.5);
    hiss(d, { type: 'lowpass', f0: 240, f1: 2400, vol: 0.62, attack: 0.09, decay: 0.7 });
    tone(d, { type: 'sawtooth', f0: 60, f1: 150, vol: 0.2, attack: 0.08, decay: 0.55 });
  },
  lock() {
    if (!gate('lock', 0.5)) return;
    const d = out(0.3, 0, 0.25);
    tone(d, { f0: 1318, vol: 0.4, decay: 0.09 });
    tone(d, { f0: 1976, vol: 0.4, decay: 0.16, at: 0.08 });
  },
  alarm() {
    if (!gate('alarm', 0.6)) return;
    const d = out(0.26, 0, 0.25);
    for (const at of [0, 0.17]) tone(d, { type: 'square', f0: 784, f1: 740, vol: 0.24, decay: 0.11, at });
  },
  siren(dist = 200) {
    if (!gate('siren', 2)) return;
    const d = out(0.5 * near(dist), 0.2, 0.8);
    tone(d, { type: 'sawtooth', f0: 330, f1: 980, vol: 0.2, attack: 0.9, decay: 1.5 });
    tone(d, { type: 'square', f0: 334, f1: 992, vol: 0.09, attack: 0.9, decay: 1.5 });
  },
  shock() {
    if (!gate('shock', 0.3)) return;
    const d = out(1, 0, 1);
    tone(d, { f0: 70, f1: 21, vol: 1, attack: 0.03, decay: 1.5 });
    hiss(d, { type: 'lowpass', f0: 1800, f1: 50, vol: 0.9, attack: 0.05, decay: 1.4 });
  },
  squelch() {
    if (!gate('squelch', 0.15)) return;
    const d = out(0.22, 0, 0);
    hiss(d, { f0: 2100, q: 1.2, vol: 0.5, decay: 0.07 });
    tone(d, { type: 'square', f0: 1240, vol: 0.08, decay: 0.035, at: 0.05 });
  },
  click(hi = false) {
    if (!gate('click', 0.03)) return;
    const d = out(0.24, 0, 0.15);
    tone(d, { type: 'triangle', f0: hi ? 1046 : 660, f1: hi ? 1568 : 620, vol: 0.35, decay: 0.07 });
  },
  medal(n) {
    if (!ready()) return;
    const d = out(0.32, 0, 0.6);
    [392, 523, 659, 784, 1046].slice(0, 2 + n).forEach((f, i) => {
      tone(d, { type: 'triangle', f0: f, vol: 0.34, decay: 0.5, at: i * 0.11 });
      tone(d, { type: 'sawtooth', f0: f / 2, vol: 0.07, decay: 0.4, at: i * 0.11 });
    });
  },
};

function loadVoice(url) {
  if (!voices.has(url)) {
    voices.set(url, fetch(url).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).catch(() => null));
  }
  return voices.get(url);
}

export default audio;
