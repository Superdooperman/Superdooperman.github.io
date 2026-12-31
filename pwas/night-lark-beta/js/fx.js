// M5 look pass: lighting, particles, screen shake, and the cloak and rope-tail point chains.
// Read-only on the world: it watches world state and the step's events, never writes the sim,
// so stealth (decided by logic, never by pixels) and the v1 parity replay are unaffected.
// Its own seeded randomness (mulberry32), so the game's RNG streams are untouched.
// Reduced motion (prefers-reduced-motion, the title menu MOTION item, or ?fx=off): no shake,
// no flash, no particles, no flicker, no fog drift, and the cloak and rope hang at rest.
import { TILE_PX, VIEW_W, VIEW_H, HUD_H, BASE_W, BASE_H, TUNING, FEEL } from './config.js';
import { PALETTE as P, frameSrc } from './art.js';
import { mulberry32 } from './gen/rng.js';
import { bodyCenterY } from './physics.js';
import { drawText } from './font.js';
import { createChain, stepChain, poseChain } from './chain.js';
import { createWrenAnim, stepWrenAnim } from './wren.js';
import { backdropRise, RISE_PARALLAX } from './skyline.js';
import { lineOfSight, inCone, guardEyeOf, searchlightSees } from './los.js';

export const FX = Object.freeze({
  maxParticles: 220,
  cloakPoints: 6, cloakSeg: 0.15, cloakGravity: 26, cloakWind: 3, cloakDrag: 0.93, cloakTrail: 9,
  tailPoints: 5, tailSeg: 0.11, tailGravity: 40, tailWind: 1.5, tailDrag: 0.9, tailTrail: 5,
  ropePoints: 10, ropeGravity: 45, ropeDrag: 0.95,
  darkness: 0.42, lampBands: [1.3, 1.0, 0.62], lampBandCut: 0.42, windowGlow: 30, // px: art-only pool round a lit tower window
  emberRate: 9, moteRate: 2.5, fogDrift: 4, // per lamp per s: embers off home lamps, cold dust in Company light
  shakeCaught: { amp: 3, dur: 0.32 }, shakeRoll: { amp: 1, dur: 0.12 },
  flashCaught: 0.12,
  blastLife: 0.35, // s: the Tie-Line blast ring (nl-lark r3)
});

/** Warm-light buff look, Rekindle (STYLE-GUIDE v3.3 sec 4 (2); fx-rekindle-ember / feather-v2
 *  sidecars). Visual only: the heal itself is mini-tower.js (one 'rekindle' event per tick).
 *  Ember: one per tick, rises from her tailAnchor row toward her chest, plays the 4-frame strip
 *  once, at most 3 alive, none in reduced motion. Refill: the HUD slot just restored plays the
 *  4-frame refill once at 12 fps, then holds full. */
export const REKINDLE_FX = Object.freeze({
  life: 0.55, rise: [10, 14], drift: [0, 1], maxAlive: 3, fps: 7.3, frames: 4, // ember (px, s)
  refillFps: 12, refillFrames: 4, // HUD feather refill
});
export const refillDuration = () => REKINDLE_FX.refillFrames / REKINDLE_FX.refillFps;

/** A feather restored, on Wren (STYLE-GUIDE v3.3 sec 4 (2) "Feather restored"). Visual only, from
 *  the sim's 'rekindle' event (the only place feathers go up; one event per feather): one soft LG3
 *  swell of her rim, one rise and fall, plus 4-6 LG4 1 px sparks within 12 px of her centre. A new
 *  restore restarts it. Company light over her: none (cold wins the body). Reduced motion: no
 *  sparks, and the swell is a still rim for the same time. */
export const RESTORE_FX = Object.freeze({ life: 0.4, sparkLife: 0.3, sparks: [4, 6], radius: 12, from: [3, 6], to: [8, 11] });
/** Rim alpha t s after the restore: sin over life, 0 at both ends (reduced: steady 1). */
export function swellEnvelope(t, reduced = false) {
  if (!(t >= 0 && t < RESTORE_FX.life)) return 0;
  return reduced ? 1 : Math.sin((Math.PI * t) / RESTORE_FX.life);
}
/** The swell's alpha this frame; 0 when there is none, she is hidden, or Company light covers her. */
export function restoreSwellAlpha(fx, world) {
  const r = fx && fx.restore;
  if (!r || r.t < 0 || !world || world.hidden) return 0;
  const a = swellEnvelope(r.t, fx.reduced);
  return a > 0 && !inColdLight(world) ? a : 0;
}
/** Spark i's position (view px) round her centre (cx, cy) at the restore's age. out is filled and returned. */
export function restoreSparkPos(r, i, cx, cy, out) {
  const s = r.sparks[i]; const d = s.r0 + (s.r1 - s.r0) * Math.min(1, r.t / RESTORE_FX.sparkLife);
  out.x = Math.round(cx + s.ux * d); out.y = Math.round(cy + s.uy * d);
  return out;
}

/** Warm buff look on Wren (STYLE-GUIDE v3.3 / v3.3.1 sec 4 (1)). Visual only: Rekindle and
 *  Glimmer Sight keep running. 1 px LG3 rim + soft LG2 halo, 2.4 s sine, 0.35 s fade. When
 *  Company light covers her, the glow fades out over that same 0.35 s and fades back in after. */
export const WARM_GLOW = Object.freeze({
  fade: 0.35, period: 2.4, haloMid: 0.18, haloAmp: 0.06, haloShoulder: 4, haloHem: 2,
});
/** Home / pocket / candle pools are warm; everything else (company lamps, the level default) is cold. */
export const isWarmLamp = (l) => !!l && (l.kind === 'warm' || l.kind === 'home' || l.kind === 'candle');
/** Visual only: a Company lamp pool, searchlight beam or watchman flashlight covers her. Does not write the sim. */
export function inColdLight(w) {
  if (!w || !w.level) return false;
  const cy = w.center ? w.center() : w.y - 0.5;
  const doors = !!w.doorsOpen;
  const level = w.level;
  for (const l of level.lamps || []) {
    if (isWarmLamp(l)) continue;
    if (Math.hypot(w.x - l.x, cy - l.y) < TUNING.hideLampRadius && lineOfSight(level, l.x, l.y, w.x, cy, doors)) return true;
  }
  for (const s of level.searchlights || []) if (searchlightSees(level, s, w.x, cy, doors)) return true;
  for (const g of level.guards || []) {
    const eye = guardEyeOf(g);
    if (inCone(eye.x, eye.y, g.dir, w.x, cy) && lineOfSight(level, eye.x, eye.y, w.x, cy, doors)) return true;
  }
  return false;
}
export const warmGlowTarget = (w) => (w && w.warmBuff && !w.hidden && !inColdLight(w)) ? 1 : 0;
export function approachGlow(cur, want, dt, fade = WARM_GLOW.fade) {
  const k = fade > 0 ? dt / fade : 1;
  if (cur < want) return Math.min(want, cur + k);
  if (cur > want) return Math.max(want, cur - k);
  return cur;
}
/** Halo stamp alpha: glow (0..1) times the 18% ± 6% sine, or mid 18% when reduced. */
export function warmHaloAlpha(glow, time, reduced) {
  if (!(glow > 0)) return 0;
  const wave = reduced ? WARM_GLOW.haloMid : WARM_GLOW.haloMid + WARM_GLOW.haloAmp * Math.sin((2 * Math.PI * (time || 0)) / WARM_GLOW.period);
  return glow * wave;
}
function nearestLamp(world, pred) {
  let best = null, bd = Infinity;
  for (const l of (world.level && world.level.lamps) || []) {
    if (pred && !pred(l)) continue;
    const d = Math.abs(l.x - world.x) + Math.abs(l.y - world.y);
    if (d < bd) { bd = d; best = l; }
  }
  return best;
}
function nearestColdSource(world) {
  const lamp = nearestLamp(world, (l) => !isWarmLamp(l));
  if (lamp) return lamp;
  const cy = world.center ? world.center() : world.y - 0.5;
  let best = null, bd = Infinity;
  for (const s of (world.level && world.level.searchlights) || []) {
    const d = Math.hypot(s.x - world.x, s.y - cy);
    if (d < bd) { bd = d; best = s; }
  }
  for (const g of (world.level && world.level.guards) || []) {
    const eye = guardEyeOf(g);
    const d = Math.hypot(eye.x - world.x, eye.y - cy);
    if (d < bd) { bd = d; best = eye; }
  }
  return best;
}

/** Which side her warm rim is on, -1 left / 1 right: toward the nearest warm lamp, or her facing. */
export function warmRimSide(world) {
  const l = nearestLamp(world, isWarmLamp);
  return l ? (l.x < world.x ? -1 : 1) : (world.face || 1) < 0 ? -1 : 1;
}
/** The side her SW1 rim is on, -1 / 1 (0: no cold source in the room). */
export function coldRimSide(world) {
  const s = nearestColdSource(world);
  return s ? (s.x < world.x ? -1 : 1) : 0;
}

/** Round 3 rings: colours, ellipse height (1 = a circle) and life, by what made them. */
const R3_RING = Object.freeze({
  moon: { c: ['MN1', 'MN0'], flat: 1, life: 0.7 }, take: { c: ['MN1', 'UI4'], flat: 1, life: 0.3 },
  lark: { c: ['WL3', 'WL1'], flat: 1, life: 0.3 }, lift: { c: ['WL2', 'WL0'], flat: 0.3, life: 0.4 }, wave: { c: ['PL2', 'PL1'], flat: 0.45, life: 0.35 },
});

export function createFx(opts = {}) {
  const rnd = mulberry32(opts.seed ?? 0x1a2c);
  const fx = {
    reduced: !!opts.reduced, time: 0, world: null,
    parts: [], shake: { t: 0, dur: 0, amp: 0 }, flash: 0,
    pops: [], bolts: [], // round 3: '+3' shard counts, a drone's zap
    rings: [], // nl-lark r3: the Tie-Line dive's blast tell (a short ring at the landing, 'lark-blast')
    embers: [], refills: [], warmGlow: 0, // warm art: embers, HUD refills, buff-glow coverage 0..1
    cloak: null, tail: null, rope: null, ropeFor: null, last: null,
    // the restore swell and sparks: age t (s; -1 off) and a fixed pool of sparks, n of them in use
    restore: { t: -1, n: 0, sparks: Array.from({ length: RESTORE_FX.sparks[1] }, () => ({ ux: 0, uy: 0, r0: 0, r1: 0 })) },
    stats: { spawned: 0, steps: 0, embers: 0, refills: 0, restores: 0 },
    // Wren sprite poses (wren.js) and, when her strips are loaded, where the live rope starts
    // (the gun muzzle; main.js sets it). null keeps the M5 hand point.
    wren: createWrenAnim(), ropeOrigin: null, cloakOrigin: null,
    step, offset, setReduced(v) { if (!!v === fx.reduced) return; fx.reduced = !!v; if (fx.reduced) { fx.parts.length = 0; fx.embers.length = 0; fx.shake.t = 0; fx.flash = 0; } },
  };
  const R = (a, b) => a + (b - a) * rnd();

  function spawn(p) {
    if (fx.reduced) return;
    if (fx.parts.length >= FX.maxParticles) fx.parts.shift();
    fx.parts.push({ g: 0, drag: 1, size: 1, add: false, ...p, max: p.life });
    fx.stats.spawned++;
  }
  function burst(n, x, y, f) { for (let i = 0; i < n; i++) spawn(f(i, x, y)); }
  const dust = (i, x, y) => ({ x: x + R(-0.3, 0.3), y: y - 0.05, vx: R(-1.6, 1.6), vy: R(-1.2, -0.2), g: 3, drag: 0.92, life: R(0.25, 0.5), color: i % 2 ? P.FX0 : P.FX1, size: i % 3 ? 1 : 2 });
  const spark = (i, x, y) => { const a = R(0, Math.PI * 2); const s = R(1.5, 4); return { x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, drag: 0.88, life: R(0.15, 0.35), color: i % 2 ? P.WL3 : P.WL2, add: true }; };
  const glint = (i, x, y) => ({ x: x + R(-0.4, 0.4), y: y + R(-0.6, 0), vx: R(-0.4, 0.4), vy: R(-2, -0.8), drag: 0.95, life: R(0.3, 0.6), color: i % 2 ? P.SL5 : P.UI4, add: true });
  const puff = (i, x, y) => ({ x: x + R(-0.2, 0.2), y, vx: R(-0.5, 0.5), vy: R(-1.2, -0.5), drag: 0.97, life: R(0.6, 1.1), color: i % 2 ? P.FX2 : P.FX3, size: 2 });
  // set pieces (setpiece.js): stone chunks and grit, glass / wax shards
  const stone = (i, x, y) => ({ x: x + R(-0.9, 0.9), y: y - R(0, 0.4), vx: R(-5, 5), vy: R(-7, -2), g: 30, drag: 0.97, life: R(0.45, 0.9), color: [P.SL3, P.SL2, P.SL4, P.FX1][i % 4], size: i % 3 ? 2 : 3 });
  const glass = (i, x, y) => ({ x: x + R(-1.2, 1.2), y: y - R(0, 0.3), vx: R(-6, 6), vy: R(-6, -1.5), g: 28, drag: 0.96, life: R(0.35, 0.8), color: [P.WH2, P.SL5, P.PX3, P.FX3][i % 4], size: i % 4 ? 1 : 2 });
  // docks (setpiece.js cargo, fogbell): crate boards and straw; bright copper flecks thrown wide by the ring
  const wood = (i, x, y) => ({ x: x + R(-1, 1), y: y - R(0, 0.6), vx: R(-6, 6), vy: R(-8, -2), g: 30, drag: 0.97, life: R(0.45, 0.9), color: [P.TB3, P.TB2, P.TB4, P.PX2][i % 4], size: i % 3 ? 2 : 3 });
  const copper = (i, x, y) => ({ x: x + R(-1, 1), y: y - R(0, 0.6), vx: R(-9, 9), vy: R(-5, -1), g: 16, drag: 0.96, life: R(0.4, 0.9), color: [P.HA2, P.HA3, P.MT1, P.GD3][i % 4], size: i % 4 ? 1 : 2 });
  // round 3: her feathers (they drift down), moonlight motes, cold sparks
  const plume = (i, x, y) => { const a = R(0, Math.PI * 2); const s = R(1.5, 6); return { x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, g: 2.5, drag: 0.9, life: R(0.6, 1.2), color: [P.WL2, P.WP4, P.WL3][i % 3], size: i % 3 ? 2 : 1, wob: R(0, 6) }; };
  const down = (i, x, y) => ({ x: x + R(-0.45, 0.45), y: y + R(-0.1, 0.3), vx: R(-4.5, 4.5), vy: R(0.5, 4), g: -1, drag: 0.88, life: R(0.45, 0.95), color: [P.WL3, P.WP4, P.WL2][i % 3], size: i % 3 ? 2 : 3, wob: R(0, 6) }); // the double jump: feathers beaten downward
  const moonmote = (i, x, y) => ({ x: x + R(-0.5, 0.5), y: y + R(-0.8, 0.6), vx: R(-0.6, 0.6), vy: R(-1.8, -0.4), drag: 0.97, life: R(0.4, 0.9), color: i % 2 ? P.MN1 : P.MN0, size: i % 4 ? 1 : 2, add: true, wob: R(0, 6) });
  const coldspark = (i, x, y) => { const a = R(0, Math.PI * 2); const s = R(3, 8); return { x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 14, drag: 0.93, life: R(0.15, 0.4), color: i % 2 ? P.SW2 : P.SW0 }; };
  const ring3 = (kind, x, y, r) => { const q = R3_RING[kind]; fx.rings.push({ x, y, r, t: 0, life: q.life, c: q.c, flat: q.flat }); };
  /** Moonrise, the Lark moves, enemy attacks and shards. True when the event was one of them. */
  function r3(w, e) {
    const hitKick = () => kick({ amp: FEEL.hitShakeAmp, dur: FEEL.hitShakeDur });
    switch (e.type) {
      case 'moonrise-start': ring3('moon', e.x, e.y, 14); ring3('moon', e.x, e.y, 7); burst(28, e.x, e.y, moonmote); kick(FX.shakeRoll); return true;
      case 'moonrise-end': ring3('moon', w.x, bodyCenterY(w), 3); burst(10, w.x, bodyCenterY(w), puff); return true;
      case 'takedown': ring3('take', e.x, e.y, 1.8); burst(8, e.x, e.y, moonmote); burst(6, e.x, e.y, plume); hitKick(); return true;
      case 'lark-finish': ring3('lark', e.x, e.y, 2); burst(18, e.x, e.y, plume); kick({ amp: FEEL.hitShakeAmp + 1, dur: FEEL.hitShakeDur }); return true;
      case 'lark-finish-start': burst(6, e.x, e.y, plume); return true;
      case 'lark-launch': ring3('lift', e.x, e.y - 0.1, 2.2); burst(14, e.x, e.y - 0.4, plume); burst(6, e.x, e.y, dust); hitKick(); return true;
      case 'double-jump': ring3('lift', e.x, e.y - 0.1, 1.3); burst(12, e.x, e.y - 0.3, down); burst(5, e.x, e.y - 0.5, plume); return true; // round 4: a puff of feathers under her feet
      case 'air-reset': ring3('lift', e.x, e.y, 0.9); burst(4, e.x, e.y, plume); return true;
      case 'zip-knock': ring3('take', e.x, e.y - 1, 1.6); burst(8, e.x, e.y - 1, coldspark); burst(8, e.x, e.y, dust); return true;
      case 'board-break': { // the whole patch flies the way she was going
        const each = Math.max(2, Math.ceil(26 / e.n));
        for (const [c, r] of e.tiles) burst(each, c + 0.5, r + 0.6, (i, x, y) => { const p = (e.kind === 'glass' ? glass : wood)(i, x, y); p.vx += e.dir * 3; return p; });
        burst(8, e.x, e.y, dust); hitKick(); return true;
      }
      case 'shockwave': ring3('wave', e.x, e.y - 0.3, e.r); return true;
      case 'shield-clang': burst(12, e.x, e.y, coldspark); hitKick(); return true;
      case 'wren-hit': burst(8, e.x, e.y, plume); hitKick(); return true;
      case 'guard-attack': if (e.kind !== 'flare') burst(5, e.x + e.dir * 0.6, e.y, dust); return true;
      case 'flare-land': case 'drone-down': burst(10, e.x, e.y, coldspark); return true;
      case 'drone-zap': fx.bolts.push({ x: e.x, y: e.y, tx: e.tx, ty: e.ty, t: 0, life: 0.18 }); burst(8, e.tx, e.ty, coldspark); return true;
      case 'shards': { // one count, growing, while they come in together
        const last = fx.pops[fx.pops.length - 1];
        if (last && last.t < 0.12) { last.n += e.n; return true; }
        fx.pops.push({ x: e.x, y: e.y, n: e.n, t: 0, life: 1 }); if (fx.pops.length > 6) fx.pops.shift(); return true;
      }
      default: return false;
    }
  }
  /** A Rekindle tick: the restored slot (feathers - 1) starts its refill; one ember rises from
   *  the tailAnchor row (her hip pin; the engine hip without her strips) toward her chest. */
  function rekindle(w, e) {
    const slot = Math.max(0, (e.feathers ?? w.feathers) - 1);
    fx.refills = fx.refills.filter((r) => r.slot !== slot);
    fx.refills.push({ slot, t: 0 }); fx.stats.refills++;
    if (fx.reduced) return;
    const RK = REKINDLE_FX;
    while (fx.embers.length >= RK.maxAlive) fx.embers.shift();
    const from = hip(w);
    fx.embers.push({ x: w.x, y: from.y, t: 0, life: RK.life, rise: R(RK.rise[0], RK.rise[1]), drift: R(RK.drift[0], RK.drift[1]) * (rnd() < 0.5 ? -1 : 1) });
    fx.stats.embers++;
  }
  /** Start (or restart) the restore swell. The sparks come from their own stream, seeded by the sim
   *  (time, feathers): a replay shows the same ones and no other effect's randomness shifts. */
  function restore(w, e) {
    if (inColdLight(w)) { fx.restore.t = -1; return; }
    const F = RESTORE_FX; const r = fx.restore;
    const rs = mulberry32((Math.imul(Math.round((w.time || 0) * 60), 0x9e3779b1) ^ Math.imul(e.feathers ?? w.feathers, 0x85ebca6b)) >>> 0);
    r.t = 0; r.n = F.sparks[0] + Math.floor(rs() * (F.sparks[1] - F.sparks[0] + 1));
    for (let i = 0; i < r.n; i++) {
      const s = r.sparks[i]; const a = ((i + rs() * 0.8) / r.n) * Math.PI * 2; // spread round her
      s.ux = Math.cos(a); s.uy = Math.sin(a);
      s.r0 = F.from[0] + (F.from[1] - F.from[0]) * rs(); s.r1 = F.to[0] + (F.to[1] - F.to[0]) * rs();
    }
    fx.stats.restores++;
  }
  function kick(s) { if (fx.reduced) return; if (s.amp >= fx.shake.amp || fx.shake.t <= 0) { fx.shake.amp = s.amp; fx.shake.dur = s.dur; fx.shake.t = s.dur; } }

  // with Brook's motion strips the engine cloak and ribbon both leave from the frame's own
  // tailAnchor (fx.cloakOrigin, set by main from the loaded sheets); else shoulder and hip
  function pin(w) { return fx.cloakOrigin ? fx.cloakOrigin(w, fx.wren) : null; }
  function shoulder(w) { return pin(w) || { x: w.x - w.face * TUNING.halfWidth * 0.5, y: w.y - w.h * 0.82 }; }
  function hip(w) { return pin(w) || { x: w.x - w.face * TUNING.halfWidth * 0.3, y: w.y - w.h * 0.45 }; }
  function snap(w) {
    const s = shoulder(w); const h = hip(w);
    fx.cloak = createChain(FX.cloakPoints, w.h * FX.cloakSeg, s.x, s.y);
    poseChain(fx.cloak, s.x, s.y, -w.face * 0.5, 1);
    fx.tail = createChain(FX.tailPoints, FX.tailSeg, h.x, h.y);
    poseChain(fx.tail, h.x, h.y, -w.face * 0.6, 1);
    fx.rope = null; fx.ropeFor = null;
  }

  /** One fixed step after the sim step. events: that step's world events (copied by game/shell). */
  function step(dt, w, events = []) {
    fx.time += dt; fx.stats.steps++;
    if (fx.rings.length) { for (const r of fx.rings) r.t += dt; fx.rings = fx.rings.filter((r) => r.t < r.life); }
    for (const k of ['pops', 'bolts']) if (fx[k].length) { for (const q of fx[k]) q.t += dt; fx[k] = fx[k].filter((q) => q.t < q.life); }
    if (fx.embers.length) { for (const m of fx.embers) m.t += dt; fx.embers = fx.embers.filter((m) => m.t < m.life); }
    if (fx.refills.length) { for (const r of fx.refills) r.t += dt; fx.refills = fx.refills.filter((r) => r.t < refillDuration()); }
    if (!w) { fx.world = null; return; }
    if (w !== fx.world) { fx.world = w; fx.last = null; fx.parts.length = 0; fx.pops.length = 0; fx.bolts.length = 0; fx.embers.length = 0; fx.restore.t = -1; }
    if (fx.restore.t >= 0) { fx.restore.t += dt; if (fx.restore.t >= RESTORE_FX.life || inColdLight(w)) fx.restore.t = -1; } // cold mid-swell ends it
    fx.warmGlow = approachGlow(fx.warmGlow || 0, warmGlowTarget(w), dt);
    const moved = fx.last ? Math.hypot(w.x - fx.last.x, w.y - fx.last.y) : Infinity;
    if (!fx.cloak || moved > 1.5) snap(w);
    fx.last = { x: w.x, y: w.y };
    for (const e of events) {
      if (r3(w, e)) continue;
      if (e.type === 'land' && e.drop > 1.2) burst(Math.min(8, 2 + Math.round(e.drop)), w.x, w.y, dust);
      else if (e.type === 'roll') { burst(8, w.x, w.y, dust); kick(FX.shakeRoll); }
      else if (e.type === 'jump' && e.from === 'ground') burst(3, w.x, w.y, dust);
      else if (e.type === 'attach' && e.ring) burst(7, e.ring.x, e.ring.y, spark);
      else if (e.type === 'pickup') burst(6, w.x, bodyCenterY(w), glint);
      else if (e.type === 'snuff') burst(6, e.x, e.y, puff);
      else if (e.type === 'setpiece-drop') { burst(6, e.x, e.y, dust); if (e.shake) kick(e.shake); }
      else if (e.type === 'light-out') burst(5, e.x, e.y - 0.2, puff);
      else if (e.type === 'setpiece-land') {
        burst(e.burst === 'glass' ? 22 : 18, e.x, e.y, { glass, wood, bell: copper }[e.burst] || stone);
        if (e.burst === 'bell') { ring3('wave', e.x, e.y - 0.3, 8); ring3('wave', e.x, e.y - 0.3, 5); }
        burst(10, e.x, e.y, dust);
        if (e.hits) ring3('take', e.x, e.y - 0.8, 1.6 + 0.4 * e.hits); // it found somebody
        if (e.shake) kick(e.shake);
        if (!fx.reduced && e.burst === 'stone') fx.flash = Math.max(fx.flash, FX.flashCaught * 0.4);
      } else if (e.type === 'guard-down' || e.type === 'guard-stun') { burst(4, e.x, e.y - 1.6, glint); kick({ amp: FEEL.hitShakeAmp, dur: FEEL.hitShakeDur }); }
      else if (e.type === 'lark-blast') { fx.rings.push({ x: e.x, y: e.y - 0.5, r: e.r, t: 0, life: FX.blastLife }); fx.stats.blasts = (fx.stats.blasts || 0) + 1; kick({ amp: FEEL.hitShakeAmp, dur: FEEL.hitShakeDur }); burst(8, e.x, e.y - 0.2, dust); }
      else if (e.type === 'hit' || e.type === 'tie') kick({ amp: FEEL.hitShakeAmp, dur: FEEL.hitShakeDur });
      else if (e.type === 'caught') { kick(FX.shakeCaught); if (!fx.reduced) fx.flash = FX.flashCaught; }
      else if (e.type === 'rekindle') { rekindle(w, e); restore(w, e); }
      else if (e.type === 'room-reset' || e.type === 'respawn') { snap(w); fx.parts.length = 0; fx.embers.length = 0; fx.refills.length = 0; fx.restore.t = -1; }
    }
    if (!fx.reduced) for (const sp of w.level.setpieces || []) { // grit off a falling set piece
      if (sp.state === 'falling' && rnd() < 0.6) spawn({ x: sp.x + R(0, sp.type === 'chandelier' ? 3 : 2), y: sp.y, vx: R(-0.3, 0.3), vy: R(-1, 0), drag: 0.9, life: R(0.2, 0.4), color: P.FX0 });
    }
    if (!fx.reduced && w.moonrise && rnd() < 26 * dt) burst(1, w.x, bodyCenterY(w), moonmote); // moonlight comes off her
    if (!fx.reduced && w.launch && rnd() < 40 * dt) burst(1, w.x, w.y, plume);
    if (!fx.reduced) for (const l of w.level.lamps || []) {
      if (isWarmLamp(l)) { // embers drift up out of the flame and cool as they go: pale gold, gold, amber
        if (rnd() < FX.emberRate * dt) spawn({ x: l.x + R(-0.9, 0.9), y: l.y + R(-0.2, 0.5), vx: R(-0.35, 0.35), vy: R(-2.2, -1.1), drag: 0.995, life: R(1.4, 3), color: P.LG3, cool: [P.LG4, P.LG3, P.LG2], wob: R(0, 6) });
      } else if (rnd() < FX.moteRate * dt) { // dust hanging in Company light: it falls slowly and never glows warm
        const a = R(0, Math.PI * 2); const d = TUNING.hideLampRadius * 0.85 * Math.sqrt(rnd());
        spawn({ x: l.x + Math.cos(a) * d, y: l.y + Math.sin(a) * d, vx: R(-0.15, 0.15), vy: R(0.05, 0.25), drag: 1, life: R(0.8, 1.8), color: rnd() < 0.6 ? P.SW0 : P.SW1, wob: R(0, 6) });
      }
    }
    for (let i = fx.parts.length - 1; i >= 0; i--) {
      const p = fx.parts[i]; p.life -= dt;
      if (p.life <= 0) { fx.parts.splice(i, 1); continue; }
      p.vx *= p.drag; p.vy = p.vy * p.drag + p.g * dt;
      if (p.wob !== undefined) p.vx += Math.sin(fx.time * 5 + p.wob) * 0.6 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    if (fx.shake.t > 0) fx.shake.t = Math.max(0, fx.shake.t - dt);
    if (fx.flash > 0) fx.flash = Math.max(0, fx.flash - dt);
    stepWrenAnim(fx.wren, w, dt);
    chains(dt, w);
  }

  function chains(dt, w) {
    const s = shoulder(w); const h = hip(w);
    const crouchSeg = w.h * FX.cloakSeg; fx.cloak.seg = crouchSeg;
    if (fx.reduced) {
      poseChain(fx.cloak, s.x, s.y, -w.face * 0.5, 1);
      poseChain(fx.tail, h.x, h.y, -w.face * 0.6, 1);
    } else {
      // the cloak trails behind her: a steady wind against her facing, plus what Verlet keeps of her motion
      // (a light breeze against her facing, plus a trailing push from her speed)
      stepChain(fx.cloak, dt, { pinA: s, force: { x: -w.face * FX.cloakWind - w.vx * FX.cloakTrail, y: FX.cloakGravity - w.vy * 4 }, drag: FX.cloakDrag });
      stepChain(fx.tail, dt, { pinA: h, force: { x: -w.face * FX.tailWind - w.vx * FX.tailTrail, y: FX.tailGravity }, drag: FX.tailDrag });
      if (w.grounded) for (const ch of [fx.cloak, fx.tail]) for (const p of ch.pts) if (p.y > w.y - 0.02) p.y = w.y - 0.02; // hem rests on the floor
    }
    if (w.anchor) {
      const hand = (fx.ropeOrigin && fx.ropeOrigin(w)) || { x: w.x, y: bodyCenterY(w) };
      if (fx.ropeFor !== w.anchor) {
        fx.ropeFor = w.anchor;
        fx.rope = createChain(FX.ropePoints, 1, hand.x, hand.y);
        const dx = w.anchor.x - hand.x; const dy = w.anchor.y - hand.y;
        fx.rope.seg = Math.hypot(dx, dy) / (FX.ropePoints - 1);
        poseChain(fx.rope, hand.x, hand.y, dx, dy);
      }
      fx.rope.seg = Math.max(w.ropeLen - (hand.lift || 0), 0.01) / (FX.ropePoints - 1); // lift: her fist sits that far up the line
      const n = fx.rope.pts.length;
      if (fx.reduced) { // straight line, no sag
        fx.rope.pts.forEach((p, i) => { const t = i / (n - 1); p.x = p.px = hand.x + (w.anchor.x - hand.x) * t; p.y = p.py = hand.y + (w.anchor.y - hand.y) * t; });
      } else stepChain(fx.rope, dt, { pinA: hand, pinB: w.anchor, force: { x: 0, y: FX.ropeGravity }, drag: FX.ropeDrag, iterations: 6 });
    } else { fx.rope = null; fx.ropeFor = null; }
  }

  /** Whole-pixel shake offset for the playfield (0 in reduced motion). */
  function offset() {
    if (fx.reduced || fx.shake.t <= 0) return { x: 0, y: 0 };
    const k = fx.shake.t / fx.shake.dur; const a = fx.shake.amp * k;
    return { x: Math.round(Math.sin(fx.time * 91) * a), y: Math.round(Math.cos(fx.time * 73) * a) };
  }
  return fx;
}

// ---- drawing (canvas only) ----
let darkCanvas = null;
function darkLayer() {
  // grow only (feel fix 1: the zoom changes the view every frame while it eases; a resize per
  // frame would reallocate). Only the VIEW_W x VIEW_H corner is cleared, drawn and blitted.
  if (darkCanvas && (darkCanvas.width < VIEW_W || darkCanvas.height < VIEW_H)) { darkCanvas.width = Math.max(darkCanvas.width, VIEW_W); darkCanvas.height = Math.max(darkCanvas.height, VIEW_H); }
  if (darkCanvas) return darkCanvas;
  if (typeof OffscreenCanvas !== 'undefined') darkCanvas = new OffscreenCanvas(VIEW_W, VIEW_H);
  else if (typeof document !== 'undefined') { darkCanvas = document.createElement('canvas'); darkCanvas.width = VIEW_W; darkCanvas.height = VIEW_H; }
  return darkCanvas;
}

/** A far skyline and the moon behind the room (safe light only: MN, NV). Parallax 0.25. */
export function drawBackdrop(ctx, fx, world, cam) {
  const vw = BASE_W, vh = BASE_H;
  const sx = VIEW_W / vw, sy = VIEW_H / vh;
  const camX = cam.x * (vw / VIEW_W);
  const px = -camX * 0.25;
  const dy = Math.round(backdropRise(world, cam) * (vh / VIEW_H) * RISE_PARALLAX.mid); // feel pass 1 (G): y parallax in tall rooms, 0 elsewhere
  ctx.save();
  if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
  const mx = Math.round(vw - 88 + px * 0.2);
  ctx.fillStyle = P.MN1; ctx.fillRect(mx, HUD_H + 22 + dy, 12, 12);
  ctx.fillStyle = P.MN0; ctx.fillRect(mx, HUD_H + 30 + dy, 4, 4);
  ctx.fillStyle = P.NV2;
  const span = Math.max(600, vw + 120); const n = Math.ceil((24 * span) / 600);
  for (let i = 0; i < n; i++) {
    const w = 18 + ((i * 37) % 23); const h = 30 + ((i * 53) % 70);
    const x = Math.round(((i * 41 + px) % span + span) % span - 60);
    ctx.fillRect(x, vh - h - 30 + dy, w, h + 30);
  }
  ctx.restore();
}

/** Darkness over the room with stepped light pools punched out at the lamps, then additive
 *  lamp glow (LG2), searchlight lens glow (SW1) and a drifting fog band (FG1). */
/** Lit facade windows (tower kit, js/kit/facade.js dressFacade): centre of each lit block. */
function litWindows(L) { return (L.facade || []).filter((b) => b.lit).map((b) => ({ x: b.c + b.w / 2, y: b.r + b.h / 2 })); }

export function drawLighting(ctx, fx, world, cam) {
  const T = TILE_PX; const L = world.level; const t = fx.time;
  const dc = darkLayer();
  const flick = (l, i) => (fx.reduced ? 0 : Math.round(Math.sin(t * 7.3 + i * 2.1) + Math.sin(t * 13.1 + i)) * 0.5);
  if (dc) {
    const d = dc.getContext('2d');
    d.globalCompositeOperation = 'source-over'; d.clearRect(0, 0, VIEW_W, VIEW_H);
    d.globalAlpha = FX.darkness; d.fillStyle = P.NV0; d.fillRect(0, HUD_H, VIEW_W, VIEW_H - HUD_H);
    d.globalCompositeOperation = 'destination-out'; d.globalAlpha = FX.lampBandCut; d.fillStyle = '#000';
    L.lamps.forEach((l, i) => {
      const x = Math.round(l.x * T - cam.x); const y = Math.round(l.y * T - cam.y);
      for (const k of FX.lampBands) { d.beginPath(); d.arc(x, y, Math.round(TUNING.hideLampRadius * T * k + flick(l, i)), 0, Math.PI * 2); d.fill(); }
    });
    for (const s of L.searchlights || []) { d.beginPath(); d.arc(s.x * T - cam.x, s.y * T - cam.y, 14, 0, Math.PI * 2); d.fill(); }
    for (const g of litWindows(L)) { d.beginPath(); d.arc(g.x * T - cam.x, g.y * T - cam.y, FX.windowGlow, 0, Math.PI * 2); d.fill(); }
    for (const it of L.items) if (it.t === 'E') { d.beginPath(); d.arc(it.x * T - cam.x, it.y * T - cam.y, 18, 0, Math.PI * 2); d.fill(); }
    d.globalCompositeOperation = 'source-over'; d.globalAlpha = 1;
    ctx.drawImage(dc, 0, 0, VIEW_W, VIEW_H, 0, 0, VIEW_W, VIEW_H);
  }
  ctx.globalCompositeOperation = 'lighter';
  L.lamps.forEach((l, i) => {
    const x = Math.round(l.x * T - cam.x); const y = Math.round(l.y * T - cam.y); const R = TUNING.hideLampRadius * T;
    ctx.fillStyle = P.LG2;
    ctx.globalAlpha = 0.07; ctx.beginPath(); ctx.arc(x, y, Math.round(R * 0.95 + flick(l, i)), 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.09; ctx.beginPath(); ctx.arc(x, y, Math.round(R * 0.45 + flick(l, i)), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = P.LG4; ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(x, y + 2, 7, 0, Math.PI * 2); ctx.fill();
  });
  ctx.fillStyle = P.LG2; ctx.globalAlpha = 0.06; // lit tower windows: art-only glow (no stealth light)
  for (const g of litWindows(L)) { ctx.beginPath(); ctx.arc(Math.round(g.x * T - cam.x), Math.round(g.y * T - cam.y), FX.windowGlow, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = P.SW1;
  for (const s of L.searchlights || []) { ctx.globalAlpha = 0.18; ctx.beginPath(); ctx.arc(s.x * T - cam.x, s.y * T - cam.y, 9, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalCompositeOperation = 'source-over';
  // fog: two bands along the room's floor, drifting 4 and 2 px/s (static in reduced motion)
  const floorY = L.rows * T - cam.y;
  const drift = fx.reduced ? 0 : t * FX.fogDrift;
  for (const [col, a, h, sp, ph] of [[P.FG1, 0.16, 22, 1, 0], [P.FG2, 0.08, 12, 0.5, 2]]) {
    ctx.globalAlpha = a; ctx.fillStyle = col;
    for (let x = 0; x < VIEW_W; x += 8) {
      const top = Math.round(floorY - h - 6 * Math.sin((x + drift * sp + cam.x * 0.5) / 37 + ph) - 4);
      ctx.fillRect(x, Math.max(HUD_H, top), 8, Math.max(0, floorY - top));
    }
  }
  ctx.globalAlpha = 1;
}

const pts = (ch, cam) => ch.pts.map((p) => [p.x * TILE_PX - cam.x, p.y * TILE_PX - cam.y]);

/** The cloak: a ribbon along the chain that flares toward the hem. WP1 underside, WP2 body,
 *  a WP4 leading-edge highlight. Drawn behind her body. */
export function drawCloak(ctx, fx, world, cam) {
  if (!fx.cloak) return;
  const p = pts(fx.cloak, cam); const n = p.length;
  const half = (i) => 1.5 + (i / (n - 1)) * 3.5;
  const left = []; const right = [];
  for (let i = 0; i < n; i++) {
    const a = p[Math.max(0, i - 1)]; const b = p[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0]; let dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    left.push([p[i][0] - dy * half(i), p[i][1] + dx * half(i)]); right.push([p[i][0] + dy * half(i), p[i][1] - dx * half(i)]);
  }
  const poly = (ox, oy, color) => {
    ctx.fillStyle = color; ctx.beginPath();
    left.forEach(([x, y], i) => (i ? ctx.lineTo(Math.round(x + ox), Math.round(y + oy)) : ctx.moveTo(Math.round(x + ox), Math.round(y + oy))));
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(Math.round(right[i][0] + ox), Math.round(right[i][1] + oy));
    ctx.closePath(); ctx.fill();
  };
  if (world.hidden) ctx.globalAlpha = 0.5;
  poly(0, 1, P.WP1); poly(0, 0, P.WP2);
  ctx.fillStyle = P.WP4;
  for (let i = 1; i < n - 1; i++) { const e = world.face > 0 ? left[i] : right[i]; ctx.fillRect(Math.round(e[0]), Math.round(e[1]), 1, 1); }
  ctx.globalAlpha = 1;
}

/** The rope: the grapple line as a sagging chain (WL1, WL0 shadow) while she's on a line, or the
 *  short tail with its hook trailing from her belt when she isn't. opts.noTail: no tail (Wren's
 *  strips draw her coil); opts.hemp: the line in the WH ramp so it matches her art's rope. */
export function drawRope(ctx, fx, world, cam, opts = {}) {
  const ch = fx.rope || (opts.noTail ? null : fx.tail); if (!ch) return; // noTail: Wren's art draws the coil at rest
  const p = pts(ch, cam);
  const line = (oy, col) => { ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.beginPath(); p.forEach(([x, y], i) => (i ? ctx.lineTo(Math.round(x) + 0.5, Math.round(y + oy) + 0.5) : ctx.moveTo(Math.round(x) + 0.5, Math.round(y + oy) + 0.5))); ctx.stroke(); };
  if (fx.rope) { if (opts.hemp) { line(1, P.WH0); line(0, P.WH1); } else { line(1, P.WL0); line(0, P.WL1); } return; } // hemp: Wren's tan rope (art WH ramp)
  line(0, P.WL1);
  const e = p[p.length - 1]; ctx.fillStyle = P.SL5; ctx.fillRect(Math.round(e[0]) - 1, Math.round(e[1]), 2, 2);
}

/** Lit / buffed look on Wren (STYLE-GUIDE v3.3 / v3.3.1). Hidden: nothing.
 *  Company coverage: SW0 at ~35% plus a 1 px SW1 rim on the cold-facing edge (the Lit row).
 *  Other lit, with the buff glow off: the existing LG2 lift + LG3 rim.
 *  Unlit and no glow: a 1 px MN1 moon rim on top.
 *  Buff glow (warmBuff, not hidden): a soft additive LG2 halo outside the box and a 1 px LG3
 *  rim facing the nearest warm lamp, faded by fx.warmGlow (0.35 s in, out, or when cold overlaps).
 *  The halo never fills the body. Rekindle and Glimmer Sight are not paused here. */
export function drawLarkLight(ctx, fx, world, cam, box) {
  if (world.hidden) return;
  const glow = (fx && fx.warmGlow) || 0;
  const cold = inColdLight(world);
  if (world.lit && cold) {
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35; ctx.fillStyle = P.SW0;
    ctx.fillRect(box.left, box.top, box.w, box.h);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    const src = nearestColdSource(world);
    if (src) { ctx.fillStyle = P.SW1; ctx.fillRect(src.x < world.x ? box.left : box.left + box.w - 1, box.top, 1, box.h); }
  } else if (world.lit && glow <= 0) {
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35; ctx.fillStyle = P.LG2;
    ctx.fillRect(box.left, box.top, box.w, box.h);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    const best = nearestLamp(world);
    if (best) { ctx.fillStyle = P.LG3; ctx.fillRect(best.x < world.x ? box.left : box.left + box.w - 1, box.top, 1, box.h); }
  } else if (!world.lit && glow <= 0) {
    ctx.fillStyle = P.MN1; ctx.fillRect(box.left + 1, box.top - 1, box.w - 2, 1);
  }
  if (glow > 0) drawWarmGlow(ctx, fx, world, box, glow);
  const swell = restoreSwellAlpha(fx, world);
  if (swell > 0) { // the whole outline, 1 px outside the box, so it reads over the standing one-sided rim
    ctx.globalAlpha = swell; ctx.fillStyle = P.LG3;
    ctx.fillRect(box.left, box.top - 1, box.w, 1); ctx.fillRect(box.left, box.top + box.h, box.w, 1);
    ctx.fillRect(box.left - 1, box.top, 1, box.h); ctx.fillRect(box.left + box.w, box.top, 1, box.h);
    ctx.globalAlpha = 1;
  }
}

const sparkAt = { x: 0, y: 0 };
/** The restore's LG4 sparks, over her. up: px from her feet to the middle of her drawn body (her art is
 *  taller than the physics box); 0: the box's centre. Returns how many were drawn (none: reduced, hidden, cold). */
export function drawRestoreSparks(ctx, fx, world, cam, up = 0) {
  const r = fx && fx.restore;
  if (!r || fx.reduced || r.t >= RESTORE_FX.sparkLife || r.t < 0 || world.hidden || inColdLight(world)) return 0;
  const cx = Math.round(world.x * TILE_PX - cam.x); const cy = Math.round((up ? world.y * TILE_PX - up : bodyCenterY(world) * TILE_PX) - cam.y);
  const k = r.t / RESTORE_FX.sparkLife;
  ctx.globalAlpha = 1 - k * k; ctx.fillStyle = P.LG4;
  for (let i = 0; i < r.n; i++) { restoreSparkPos(r, i, cx, cy, sparkAt); ctx.fillRect(sparkAt.x, sparkAt.y, 1, 1); }
  ctx.globalAlpha = 1;
  return r.n;
}

function drawWarmGlow(ctx, fx, world, box, glow) {
  const a = warmHaloAlpha(glow, fx && fx.time, !!(fx && fx.reduced));
  if (a > 0) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = P.LG2;
    // 4 1 px bands outside the box, wider at the hood (4 px) than the hem (2 px). No body fill.
    for (let i = 4; i >= 1; i--) {
      ctx.globalAlpha = a * (i / 4);
      const side = i;
      const top = i; // up to haloShoulder
      const bot = Math.max(1, Math.ceil(i * (WARM_GLOW.haloHem / WARM_GLOW.haloShoulder)));
      const l = box.left - side, t = box.top - top;
      const w = box.w + side * 2, h = box.h + top + bot;
      ctx.fillRect(l, t, w, 1);
      ctx.fillRect(l, t, 1, h);
      ctx.fillRect(l + w - 1, t, 1, h);
      ctx.fillRect(l, t + h - 1, w, 1);
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  const onLeft = warmRimSide(world) < 0;
  ctx.globalAlpha = glow;
  ctx.fillStyle = P.LG3;
  ctx.fillRect(onLeft ? box.left : box.left + box.w - 1, box.top, 1, box.h);
  ctx.globalAlpha = 1;
}


export function drawParticles(ctx, fx, cam) {
  // the Tie-Line blast: a ring out to the blast radius (reduced motion: a still ring that fades)
  for (const r of fx.rings || []) {
    const k = r.t / r.life;
    const rad = (fx.reduced ? 1 : 0.35 + 0.65 * Math.sqrt(k)) * r.r * TILE_PX;
    const cx = r.x * TILE_PX - cam.x; const cy = r.y * TILE_PX - cam.y;
    ctx.globalAlpha = Math.max(0, 1 - k);
    const flat = r.flat ?? 0.45; const [c0, c1] = r.c || ['UI4', 'IX1'];
    ctx.strokeStyle = P[c0]; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, cy, rad, rad * flat, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = P[c1]; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(cx, cy, rad * 0.7, rad * flat * (2 / 3), 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const b of fx.bolts || []) { // a zap: a jagged cold line, gone in a blink
    const x0 = b.x * TILE_PX - cam.x; const y0 = b.y * TILE_PX - cam.y; const dx = b.tx * TILE_PX - cam.x - x0; const dy = b.ty * TILE_PX - cam.y - y0;
    ctx.globalAlpha = 1 - b.t / b.life;
    for (const [c, lw] of [['SW0', 3], ['SW2', 1]]) {
      ctx.strokeStyle = P[c]; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x0, y0);
      for (let i = 1; i <= 6; i++) { const j = i < 6 ? (i % 2 ? 4 : -4) : 0; const l = Math.hypot(dx, dy) || 1; ctx.lineTo(x0 + (dx * i) / 6 - (dy / l) * j, y0 + (dy * i) / 6 + (dx / l) * j); }
      ctx.stroke();
    }
  }
  ctx.lineWidth = 1;
  for (const q of fx.pops || []) { // '+3' moon shards
    const k = q.t / q.life; const x = Math.round(q.x * TILE_PX - cam.x) + 8; const y = Math.round(q.y * TILE_PX - cam.y - 14 - (fx.reduced ? 0 : 14 * Math.sqrt(k)));
    ctx.globalAlpha = Math.min(1, (1 - k) * 3); const s = `+${q.n}`;
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) drawText(ctx, s, x + ox, y + oy, P.UI0, 2);
    drawText(ctx, s, x, y, P.MN1, 2);
  }
  ctx.globalAlpha = 1;
  for (const p of fx.parts) {
    ctx.globalAlpha = Math.max(0, Math.min(1, (p.life / p.max) * 1.4));
    ctx.globalCompositeOperation = p.add ? 'lighter' : 'source-over';
    ctx.fillStyle = p.cool ? p.cool[Math.min(2, Math.floor((1 - p.life / p.max) * 3))] : p.color; ctx.fillRect(Math.round(p.x * TILE_PX - cam.x), Math.round(p.y * TILE_PX - cam.y), p.size, p.size);
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}

/** Ember frame at age t (s): the strip plays once, then holds its last frame until life ends. */
export const emberFrame = (t, fps = REKINDLE_FX.fps, frames = REKINDLE_FX.frames) => Math.min(frames - 1, Math.max(0, Math.floor(t * fps + 1e-9)));
/** Ember position in view px at age t: up `rise` px and sideways `drift` px over its life. */
export function emberPos(m, cam) {
  const k = Math.min(1, m.t / m.life);
  return { x: Math.round(m.x * TILE_PX - cam.x + m.drift * k), y: Math.round(m.y * TILE_PX - cam.y - m.rise * k) };
}

/** Rekindle embers (additive). sheet: the loaded `fx-rekindle-ember` strip (the authored look),
 *  drawn at its pivot; without it a 1 px LG2 ember with an LG3 tip on the first frame. Reduced
 *  motion: none (they are never spawned). Returns how many were drawn. */
export function drawRekindleEmbers(ctx, fx, cam, sheet = null) {
  if (!fx || fx.reduced || !fx.embers || !fx.embers.length) return 0;
  const img = sheet && sheet.img;
  const fps = (sheet && sheet.fps) || REKINDLE_FX.fps; const n = (sheet && sheet.frames) || REKINDLE_FX.frames;
  ctx.globalCompositeOperation = 'lighter';
  for (const m of fx.embers) {
    const p = emberPos(m, cam); const f = emberFrame(m.t, fps, n);
    if (img) {
      const fw = sheet.frameW || 8; const fh = sheet.frameH || 8; const pv = sheet.pivot || [fw / 2, fh / 2];
      ctx.globalAlpha = 1;
      const src = frameSrc(sheet, f);
      ctx.drawImage(img, src.sx, src.sy, src.fw, src.fh, p.x - pv[0], p.y - pv[1], fw, fh);
    } else {
      ctx.globalAlpha = Math.max(0, 1 - m.t / m.life);
      ctx.fillStyle = P.LG2; ctx.fillRect(p.x, p.y, 1, 1);
      if (f === 0) { ctx.fillStyle = P.LG3; ctx.fillRect(p.x, p.y - 1, 1, 1); }
    }
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  return fx.embers.length;
}

/** The catch flash (SW2), over everything but only for a few frames; never in reduced motion. */
export function drawFlash(ctx, fx) {
  if (fx.reduced || fx.flash <= 0) return;
  ctx.globalAlpha = 0.3 * (fx.flash / FX.flashCaught); ctx.fillStyle = P.SW2; ctx.fillRect(0, HUD_H, VIEW_W, VIEW_H - HUD_H); ctx.globalAlpha = 1;
}

