// Original synthesised sound effects.
import { buses, tone, noise, audioCtx } from './core.js';

export function createSfx() {
  let enabled = true;
  const S = {
    blip: (b, t) => tone(b, 'square', 880, t, 0.05, 0.08),
    select: (b, t) => { tone(b, 'square', 660, t, 0.06, 0.09); tone(b, 'square', 990, t + 0.05, 0.08, 0.09); },
    back: (b, t) => { tone(b, 'square', 520, t, 0.06, 0.08); tone(b, 'square', 390, t + 0.05, 0.08, 0.08); },
    type: (b, t) => tone(b, 'triangle', 1200 + Math.random() * 200, t, 0.02, 0.05),
    card: (b, t) => noise(b, t, 0.08, 0.25, { type: 'bandpass', f: 3000 }),
    good: (b, t) => { [523, 659, 784].forEach((f, i) => tone(b, 'square', f, t + i * 0.06, 0.1, 0.08)); },
    bad: (b, t) => { tone(b, 'sawtooth', 220, t, 0.25, 0.08, { slide: 0.5 }); },
    win: (b, t) => { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(b, 'square', f, t + i * 0.09, 0.14, 0.08)); },
    lose: (b, t) => { [392, 370, 349, 330].forEach((f, i) => tone(b, 'triangle', f, t + i * 0.16, 0.2, 0.18)); },
    crash: (b, t) => { noise(b, t, 0.3, 0.4, { type: 'lowpass', f: 900 }); tone(b, 'square', 120, t, 0.2, 0.08, { slide: 0.4 }); },
    pickup: (b, t) => { tone(b, 'square', 1320, t, 0.05, 0.07); tone(b, 'square', 1760, t + 0.05, 0.08, 0.07); },
    egg: (b, t) => { [784, 988, 1175, 1568].forEach((f, i) => tone(b, 'triangle', f, t + i * 0.07, 0.18, 0.2)); },
    swish: (b, t) => noise(b, t, 0.12, 0.12, { type: 'bandpass', f: 2500, q: 2 }),
    gadget: (b, t) => { tone(b, 'square', 300, t, 0.15, 0.08, { slide: 3 }); },
    smoke: (b, t) => noise(b, t, 0.6, 0.25, { type: 'lowpass', f: 600 }),
    splash: (b, t) => noise(b, t, 0.3, 0.2, { type: 'bandpass', f: 1200 }),
    alarm: (b, t) => { tone(b, 'square', 880, t, 0.12, 0.06); tone(b, 'square', 660, t + 0.13, 0.12, 0.06); },
    thrust: (b, t) => noise(b, t, 0.08, 0.06, { type: 'lowpass', f: 500 }),
    wipe: (b, t) => tone(b, 'triangle', 200, t, 0.4, 0.15, { slide: 4 }),
    siren: (b, t) => { tone(b, 'triangle', 700, t, 0.2, 0.06); tone(b, 'triangle', 560, t + 0.2, 0.2, 0.06); },
    cut: (b, t) => { noise(b, t, 0.05, 0.3, { type: 'highpass', f: 3000 }); tone(b, 'square', 1500, t, 0.05, 0.05); },
  };
  let lastType = 0;
  return {
    play(name) {
      if (!enabled) return;
      const ctx = audioCtx(); // only after the first user gesture has unlocked audio
      if (!ctx || ctx.state !== 'running' || !S[name]) return;
      if (name === 'type') { if (ctx.currentTime - lastType < 0.045) return; lastType = ctx.currentTime; }
      S[name](buses().sfxBus, ctx.currentTime + 0.005);
    },
    setEnabled(on) { enabled = on; },
    names: Object.keys(S),
    get ready() { return !!audioCtx(); },
  };
}
