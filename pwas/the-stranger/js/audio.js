// Sound: baked score plus a full set of synthesised effects, a canyon to put them in, and wind that never quite stops.
import settings, { onSetting } from './settings.js';

const LOOPS = { title: 54, ride: 34.2857, town: 46.6667, shootout: 41.7391 }; // seconds; duel and ending play once
const LEVEL = { title: 0.8, ride: 0.75, town: 0.62, shootout: 0.72, duel: 0.95, ending: 0.9 };

let ctx = null;
let master;
let musicBus;
let sfxBus;
let duck;
let hall;
let echoIn;
let wind = null;
const bufs = {};
const tracks = new Map();
let deck = null;
let wanted = null;

// ---------------------------------------------------------------- tiny offline synth

const TAU = Math.PI * 2;
let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };

function make(sec, f) {
  const sr = ctx.sampleRate;
  const n = Math.floor(sec * sr);
  const b = ctx.createBuffer(1, n, sr);
  f(b.getChannelData(0), sr, n);
  return b;
}
/** Two-pole resonant filter run in place; mode 'l' low, 'b' band, 'h' high. fc may be a function of time. */
function filt(x, sr, mode, fc, q = 0.8) {
  let lo = 0;
  let bd = 0;
  for (let i = 0; i < x.length; i++) {
    const f = 2 * Math.sin(Math.PI * Math.min(0.22, (typeof fc === 'function' ? fc(i / sr) : fc) / sr));
    lo += f * bd;
    const hi = x[i] - lo - bd / q;
    bd += f * hi;
    x[i] = mode === 'l' ? lo : mode === 'b' ? bd : hi;
  }
  return x;
}
const noise = (n) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = rnd(); return a; };
const norm = (x, peak = 0.95) => { let m = 1e-6; for (const v of x) m = Math.max(m, Math.abs(v)); for (let i = 0; i < x.length; i++) x[i] *= peak / m; };

function gunshot(sec, { crack = 1, body = 1, low = 95, tail = 0.5, bright = 6500 } = {}) {
  return make(sec, (d, sr, n) => {
    const a = filt(noise(n), sr, 'h', 1800, 0.7);
    const b = filt(noise(n), sr, 'l', (t) => bright * Math.exp(-t * 16) + 260, 0.9);
    const c = filt(noise(n), sr, 'l', (t) => 1500 * Math.exp(-t * 4) + 120, 0.7);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      ph += (TAU * (low + 170 * Math.exp(-t * 38))) / sr;
      d[i] = Math.tanh(a[i] * 1.7 * crack * Math.exp(-t * 130) + b[i] * 3.0 * body * Math.exp(-t * 21) + Math.sin(ph) * 1.5 * Math.exp(-t * 17) + c[i] * tail * Math.exp(-t * 5.2)) * Math.min(1, (n - i) / (sr * 0.05));
    }
    norm(d);
  });
}

function ricochet(k) {
  return make(0.75, (d, sr, n) => {
    let ph = 0;
    const f0 = 2500 + k * 700;
    const a = noise(n);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const f = f0 * Math.exp(-t * (1.6 + k * 0.5)) + 240 * Math.sin(t * 34);
      ph += (TAU * f) / sr;
      d[i] = (Math.sin(ph) * 0.55 + Math.sin(ph * 2.01) * 0.18) * Math.exp(-t * 5.2) * Math.min(1, t * 90) + a[i] * Math.exp(-t * 160) * 0.8;
    }
    norm(d, 0.7);
  });
}

function clicks(sec, list) {
  return make(sec, (d, sr) => {
    for (const [at, f, dec, g] of list) {
      const s = Math.floor(at * sr);
      for (let i = 0; s + i < d.length && i < sr * 0.12; i++) {
        const t = i / sr;
        d[s + i] += g * (Math.sin(TAU * f * t) * 0.5 + Math.sin(TAU * f * 2.37 * t) * 0.3 + rnd() * 0.5 * Math.exp(-t * 500)) * Math.exp(-t * dec);
      }
    }
    norm(d, 0.8);
  });
}

function thump(sec, f, dec, dirt, bright) {
  return make(sec, (d, sr, n) => {
    const a = filt(noise(n), sr, 'l', bright, 0.8);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      ph += (TAU * f * (1 + 1.2 * Math.exp(-t * 60))) / sr;
      d[i] = Math.sin(ph) * Math.exp(-t * dec) + a[i] * dirt * Math.exp(-t * dec * 0.8) * (0.6 + 0.4 * Math.sin(t * 190));
    }
    norm(d, 0.85);
  });
}

/** Plucked steel: Karplus-Strong with a tremolo arm. */
function twang(f, sec, bend = 0) {
  return make(sec, (d, sr, n) => {
    const N = Math.round(sr / f);
    const line = new Float32Array(N);
    for (let i = 0; i < N; i++) line[i] = rnd() * (i < N * 0.6 ? 1 : 0.2);
    let j = 0;
    let last = 0;
    const raw = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const v = line[j];
      const w = (v + last) * 0.5 * 0.9975;
      last = v;
      line[j] = w;
      j = (j + 1) % N;
      raw[i] = v;
    }
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const p = i - (bend + 3.2) * sr * 0.0007 * (1 + Math.sin(TAU * 5.6 * t)) * Math.min(1, t * 3);
      const k = Math.max(0, Math.floor(p));
      d[i] = (raw[k] * (1 - (p - k)) + (raw[k + 1] || 0) * (p - k)) * Math.min(1, (n - i) / (sr * 0.2)) * (0.8 + 0.2 * Math.cos(TAU * 5.6 * t));
    }
    norm(d, 0.8);
  });
}

function build() {
  const B = {
    shot: () => gunshot(0.9),
    shotE: () => gunshot(0.9, { crack: 0.8, low: 110, bright: 5200 }),
    rifle: () => gunshot(1.1, { crack: 1.5, body: 0.9, low: 80, tail: 0.7, bright: 8200 }),
    shotgun: () => gunshot(1.2, { crack: 0.8, body: 1.5, low: 62, tail: 0.9, bright: 5200 }),
    boom: () => make(2.8, (d, sr, n) => {
      const a = filt(noise(n), sr, 'l', (t) => 2600 * Math.exp(-t * 3) + 90, 0.8);
      let ph = 0;
      for (let i = 0; i < n; i++) { const t = i / sr; ph += (TAU * (34 + 60 * Math.exp(-t * 7))) / sr; d[i] = Math.tanh(a[i] * 4 * Math.exp(-t * 2.2) + Math.sin(ph) * 1.6 * Math.exp(-t * 2.6)); }
      norm(d);
    }),
    dry: () => clicks(0.12, [[0, 2600, 90, 1], [0.012, 1700, 120, 0.6]]),
    cock: () => clicks(0.34, [[0, 1900, 110, 0.6], [0.075, 2400, 100, 0.7], [0.15, 1500, 80, 1], [0.165, 3100, 120, 0.6]]),
    gate: () => clicks(0.16, [[0, 1400, 80, 1], [0.05, 2100, 120, 0.4]]),
    shell: () => clicks(0.2, [[0, 3600, 60, 0.7], [0.05, 1700, 110, 1]]),
    leather: () => make(0.22, (d, sr, n) => { const a = filt(noise(n), sr, 'b', (t) => 900 + 1400 * t * 5, 1.4); for (let i = 0; i < n; i++) { const t = i / sr; d[i] = a[i] * Math.sin(Math.min(1, t / 0.22) * Math.PI) * (0.6 + 0.4 * Math.sin(t * 260)); } norm(d, 0.6); }),
    cloth: () => make(0.42, (d, sr, n) => { const a = filt(noise(n), sr, 'b', (t) => 500 + 900 * Math.sin(t * 7), 0.8); for (let i = 0; i < n; i++) { const t = i / sr; d[i] = a[i] * Math.sin((t / 0.42) * Math.PI) ** 1.5; } norm(d, 0.6); }),
    ric0: () => ricochet(0), ric1: () => ricochet(1), ric2: () => ricochet(2),
    whizz: () => make(0.26, (d, sr, n) => { const a = filt(noise(n), sr, 'b', (t) => 4200 - 11000 * t, 4); for (let i = 0; i < n; i++) { const t = i / sr; d[i] = a[i] * Math.sin((t / 0.26) * Math.PI) ** 3; } norm(d, 0.7); }),
    wood: () => thump(0.22, 210, 38, 1.4, 3600),
    dirt: () => thump(0.25, 90, 32, 1.8, 2100),
    metal: () => clicks(0.5, [[0, 2900, 22, 1], [0.002, 4130, 30, 0.6], [0.001, 1210, 40, 0.8]]),
    flesh: () => thump(0.24, 120, 30, 1.1, 900),
    fall: () => thump(0.5, 66, 16, 1.6, 800),
    step0: () => thump(0.16, 78, 46, 2.4, 1500), step1: () => thump(0.16, 70, 46, 2.4, 1250),
    plank0: () => thump(0.2, 128, 30, 0.7, 1200), plank1: () => thump(0.2, 112, 30, 0.7, 1050),
    spur: () => clicks(0.22, [[0, 5200, 34, 0.6], [0.022, 6100, 40, 0.5], [0.05, 4700, 44, 0.3]]),
    hoof0: () => thump(0.2, 96, 34, 1.5, 1300), hoof1: () => thump(0.2, 82, 34, 1.5, 1100),
    roll: () => make(0.6, (d, sr, n) => { const a = filt(noise(n), sr, 'l', (t) => 1500 - 1500 * t, 0.8); for (let i = 0; i < n; i++) { const t = i / sr; d[i] = a[i] * (Math.exp(-(((t - 0.16) / 0.08) ** 2)) + 0.7 * Math.exp(-(((t - 0.38) / 0.09) ** 2))); } norm(d, 0.8); }),
    bell: () => make(6.5, (d, sr, n) => {
      const P = [[0.5, 0.55, 0.40], [1, 1, 0.55], [1.183, 0.7, 0.75], [1.506, 0.45, 0.95], [2, 0.8, 1.1], [2.514, 0.35, 1.7], [2.662, 0.25, 1.9], [3.011, 0.3, 2.4], [4.166, 0.25, 3.6], [5.433, 0.2, 5]];
      for (let i = 0; i < n; i++) { const t = i / sr; let v = rnd() * Math.exp(-t * 300) * 0.7; for (const [r, g, k] of P) v += g * Math.sin(TAU * 233 * r * t + r) * Math.exp(-t * k) * (1 + 0.06 * Math.sin(TAU * 1.7 * r * t)); d[i] = v * Math.min(1, (n - i) / sr); }
      norm(d);
    }),
    coin: () => clicks(0.6, [[0, 4300, 18, 0.7], [0.09, 5100, 16, 0.8], [0.17, 4700, 14, 1], [0.30, 5400, 16, 0.6]]),
    paper: () => make(0.4, (d, sr, n) => { const a = filt(noise(n), sr, 'h', 2600, 0.7); for (let i = 0; i < n; i++) { const t = i / sr; d[i] = a[i] * (0.2 + Math.max(0, Math.sin(t * 61) * Math.sin(t * 23))) * Math.sin((t / 0.4) * Math.PI); } norm(d, 0.5); }),
    match: () => make(1.0, (d, sr, n) => { const a = filt(noise(n), sr, 'h', (t) => 1500 + 3000 * Math.exp(-t * 6), 0.8); for (let i = 0; i < n; i++) { const t = i / sr; d[i] = a[i] * (t < 0.12 ? t * 4 : 0.5 * Math.exp(-(t - 0.12) * 5) + 0.05) * Math.min(1, (1 - t) * 8); } norm(d, 0.7); }),
    drink: () => make(0.9, (d, sr, n) => { let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr; const g = (t * 3.4) % 1; ph += (TAU * (190 + 280 * g)) / sr; d[i] = Math.sin(ph) * Math.sin(g * Math.PI) ** 6 * (t < 0.88 ? 1 : 0); } norm(d, 0.6); }),
    creak: () => make(1.1, (d, sr, n) => { let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr; ph += (TAU * (58 + 34 * Math.sin(t * 3.1) + 9 * rnd())) / sr; d[i] = (((ph / TAU) % 1) * 2 - 1) * Math.sin((t / 1.1) * Math.PI) ** 0.7; } filt(d, sr, 'b', (t) => 900 + 500 * Math.sin(t * 4), 5); norm(d, 0.5); }),
    crow: () => make(1.5, (d, sr, n) => { let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr; const g = (t % 0.5) / 0.32; const on = g < 1 && t < 1.4 ? Math.sin(g * Math.PI) ** 0.5 : 0; ph += (TAU * (560 - 120 * g + 70 * rnd())) / sr; d[i] = (((ph / TAU) % 1) * 2 - 1) * on * (0.6 + 0.4 * Math.sin(t * 420)); } filt(d, sr, 'b', 1500, 2.2); norm(d, 0.5); }),
    snort: () => make(0.8, (d, sr, n) => { const a = filt(noise(n), sr, 'l', 1100, 0.9); for (let i = 0; i < n; i++) { const t = i / sr; d[i] = a[i] * Math.sin(Math.min(1, t / 0.8) * Math.PI) * (0.5 + 0.5 * Math.sin(TAU * 27 * t)); } norm(d, 0.6); }),
    heart: () => make(0.5, (d, sr, n) => { for (let i = 0; i < n; i++) { const t = i / sr; const p = (x, g) => (t > x ? g * Math.sin(TAU * 52 * (t - x)) * Math.exp(-(t - x) * 20) : 0); d[i] = p(0, 1) + p(0.17, 0.7); } norm(d, 0.9); }),
    whip: () => make(0.5, (d, sr, n) => { const a = noise(n); const h = filt(noise(n), sr, 'h', 1500, 0.7); for (let i = 0; i < n; i++) { const t = i / sr; d[i] = t < 0.12 ? a[i] * (t / 0.12) ** 3 * 0.2 : h[i] * Math.exp(-(t - 0.12) * 60) * 1.8; } norm(d, 0.8); }),
    tick: () => clicks(0.08, [[0, 1300, 140, 1]]),
    pick: () => twang(196, 1.6), sting: () => twang(82.4, 3.4, 3), stingHi: () => twang(123.5, 2.6, 2),
    fuse: () => make(1.2, (d, sr, n) => { const a = filt(noise(n), sr, 'h', 3200, 0.7); for (let i = 0; i < n; i++) d[i] = a[i] * (0.4 + 0.6 * Math.abs(rnd())); norm(d, 0.4); }),
  };
  return B;
}
const recipes = build();

function impulse(sec, bright) {
  const sr = ctx.sampleRate;
  const n = Math.floor(sec * sr);
  const b = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let y = 0;
    for (let i = 0; i < n; i++) { const t = i / sr; y += (rnd() - y) * (bright * Math.exp(-t * 1.4) + 0.04); d[i] = y * Math.exp((-t * 6.5) / sec) * (t < 0.012 ? 0.2 : 1); }
    // canyon walls answer
    for (const [at, g] of [[0.19 + c * 0.03, 0.8], [0.37 - c * 0.02, 0.5], [0.62 + c * 0.04, 0.32]]) for (let i = 0; i < 700; i++) { const k = Math.floor(at * sr) + i; if (k < n) d[k] += rnd() * g * Math.exp(-i / 160); }
  }
  return b;
}

const db = (v) => v * v; // slider feel

export const audio = {
  get ready() { return !!ctx; },
  /** Call from a user gesture. */
  init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createDynamicsCompressor();
    master.threshold.value = -9;
    master.ratio.value = 5;
    master.attack.value = 0.002;
    master.release.value = 0.16;
    master.connect(ctx.destination);
    musicBus = ctx.createGain();
    duck = ctx.createGain();
    musicBus.connect(duck).connect(master);
    sfxBus = ctx.createGain();
    sfxBus.connect(master);
    hall = ctx.createConvolver();
    hall.buffer = impulse(2.4, 0.42);
    echoIn = ctx.createGain();
    echoIn.connect(hall).connect(sfxBus);
    audio.volumes();
    // wind: two bands of noise breathing at different speeds
    const nb = make(6, (d) => { let y = 0; for (let i = 0; i < d.length; i++) { y += (rnd() - y) * 0.2; d[i] = y; } for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[d.length - 4000 + i] * (1 - k); } });
    wind = ctx.createGain();
    wind.gain.value = 0;
    for (const [f, q, r, g] of [[320, 1.2, 0.071, 1], [760, 3.5, 0.113, 0.34]]) {
      const s = ctx.createBufferSource();
      s.buffer = nb;
      s.loop = true;
      s.loopEnd = 6 - 4000 / ctx.sampleRate;
      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.value = f;
      bpf.Q.value = q;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = r;
      const lg = ctx.createGain();
      lg.gain.value = f * 0.45;
      lfo.connect(lg).connect(bpf.frequency);
      const a = ctx.createGain();
      a.gain.value = g;
      const lg2 = ctx.createGain();
      lg2.gain.value = g * 0.5;
      lfo.connect(lg2).connect(a.gain);
      s.connect(bpf).connect(a).connect(wind);
      s.start(0, Math.random() * 4);
      lfo.start();
    }
    wind.connect(sfxBus);
    audio.wind(audio.windLevel);
    // build the small sounds a few at a time so the first tap never stutters
    const names = Object.keys(recipes);
    const next = () => { const t = performance.now(); while (names.length && performance.now() - t < 6) audio.buf(names.shift()); if (names.length) setTimeout(next, 16); };
    for (const k of ['shot', 'cock', 'dry']) audio.buf(k);
    next();
    if (wanted) { const w = wanted; wanted = null; audio.music(w.name, w.o); }
  },
  buf(k) { return (bufs[k] ??= recipes[k] ? recipes[k]() : null); },
  volumes() {
    if (!ctx) return;
    musicBus.gain.setTargetAtTime(db(settings.music) * 0.9, ctx.currentTime, 0.05);
    sfxBus.gain.setTargetAtTime(db(settings.sfx) * 1.1, ctx.currentTime, 0.05);
  },
  windLevel: 0.5,
  wind(v) { audio.windLevel = v; if (ctx) wind.gain.setTargetAtTime(v * 0.9, ctx.currentTime, 0.8); },
  suspend(on) { if (!ctx) return; (on ? ctx.suspend() : ctx.resume()).catch(() => {}); },

  /** Where the ears are; set every frame. */
  ear: { x: 0, y: 0, z: 0, rx: 1, rz: 0 },
  listen(cam) {
    const e = cam.matrixWorld.elements;
    Object.assign(audio.ear, { x: e[12], y: e[13], z: e[14], rx: e[0], rz: e[2] });
  },
  /** One-shot. pos places it in the world; wet sends it to the canyon. */
  play(name, { gain = 1, rate = 1, pos = null, wet = 0.12, vary = 0.06, delay = 0, ref = 7 } = {}) {
    audio.last = name;
    if (!ctx || ctx.state === 'closed') return;
    const b = audio.buf(name);
    if (!b) return;
    const s = ctx.createBufferSource();
    s.buffer = b;
    s.playbackRate.value = rate * (1 + (Math.random() - 0.5) * 2 * vary);
    const g = ctx.createGain();
    let v = gain;
    let out = g;
    if (pos) {
      const E = audio.ear;
      const dx = pos.x - E.x;
      const dz = pos.z - E.z;
      const d = Math.hypot(dx, (pos.y || 0) - E.y, dz);
      v *= ref / (ref + Math.max(0, d - 1.5));
      if (v < 0.004) return;
      const p = ctx.createStereoPanner?.();
      if (p) { p.pan.value = Math.max(-0.85, Math.min(0.85, ((dx * E.rx + dz * E.rz) / Math.max(1, d)) * 0.85)); g.connect(p); out = p; }
      if (d > 14) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 16000 * Math.exp(-d / 45); out.connect(lp); out = lp; }
    }
    g.gain.value = v;
    s.connect(g);
    out.connect(sfxBus);
    if (wet) { const w = ctx.createGain(); w.gain.value = wet; out.connect(w).connect(echoIn); }
    s.start(ctx.currentTime + delay);
  },
  step(p, wood, spur = true, k = 1) {
    const i = Math.random() < 0.5 ? 0 : 1;
    audio.play(`${wood ? 'plank' : 'step'}${i}`, { pos: p, gain: 0.30 * k, wet: wood ? 0.18 : 0.04, vary: 0.12, ref: 5 });
    if (spur) audio.play('spur', { pos: p, gain: 0.10 * k, vary: 0.1, delay: 0.03, wet: 0.08, ref: 5 });
  },

  // ---------------------------------------------------------------- music
  load(name) {
    if (!tracks.has(name)) tracks.set(name, fetch(`./music/${name}.mp3`).then((r) => { if (!r.ok) throw new Error(`music ${name}`); return r.arrayBuffer(); }).then((a) => ctx.decodeAudioData(a)));
    return tracks.get(name);
  },
  playing: null,
  music(name, { fade = 1.2, offset = 0 } = {}) {
    if (name && audio.playing === name && !offset) return;
    audio.playing = name;
    if (!ctx) { wanted = name ? { name, o: { fade, offset } } : null; return; }
    const old = deck;
    if (old) {
      const t = ctx.currentTime;
      old.g.gain.cancelScheduledValues(t);
      old.g.gain.setTargetAtTime(0, t, Math.max(0.01, fade / 3));
      try { old.s?.stop(t + fade * 2 + 0.1); } catch { /* not started */ }
      old.dead = true;
    }
    deck = null;
    if (!name) return;
    const g = ctx.createGain();
    g.gain.value = 0;
    g.connect(musicBus);
    const d = { name, g, s: null, dead: false };
    deck = d;
    const asked = ctx.currentTime;
    audio.load(name).then((b) => {
      if (d.dead) return;
      const s = ctx.createBufferSource();
      s.buffer = b;
      if (LOOPS[name]) { s.loop = true; s.loopStart = 0.2; s.loopEnd = 0.2 + LOOPS[name]; }
      s.connect(g);
      d.s = s;
      const t = ctx.currentTime;
      const at = LOOPS[name] ? offset : offset + (t - asked); // a scored scene stays on its marks even if decoding was slow
      s.start(t, Math.min(at, b.duration - 0.05));
      g.gain.setTargetAtTime(LEVEL[name], t, Math.max(0.01, fade / 3));
    }).catch((e) => console.warn(e.message));
  },
  /** Everything but the wind goes quiet, at once. */
  cut() { audio.playing = null; wanted = null; if (!ctx || !deck) return; deck.dead = true; deck.g.gain.cancelScheduledValues(ctx.currentTime); deck.g.gain.setTargetAtTime(0, ctx.currentTime, 0.012); try { deck.s?.stop(ctx.currentTime + 0.2); } catch { /* not started */ } deck = null; },
  duck(v, t = 0.2) { if (ctx) duck.gain.setTargetAtTime(v, ctx.currentTime, t); },
};
onSetting(() => audio.volumes());
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => audio.suspend(document.hidden));
