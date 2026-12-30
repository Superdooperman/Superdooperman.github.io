// Wren's 16-bit strips (art/wren16, baked by tools/art16/bake_wren.py): loading, and which strip and
// frame each sim state shows. Look only: reads world state, never writes the sim. The set loads all
// or nothing; without it wren.js keeps its older strips, so old and new frames never mix.
//
// Drawn 1:1 in logical px (she is about 45 px tall standing), so the canvas's whole-number zoom is the
// only scaling. Strips whose origin is the hand (wren.json `hand`) are placed by that pixel: the live
// rope, the taut line or the ledge corner is exactly where her fist is.
import { TILE_PX, TUNING, FEEL, WALK } from './config.js';
import { prepareSheet, remapColors, DEFAULT_ACCENT_RAMP } from './art.js';
import { swingState, lipPx, isSwinging } from './wren.js';

export const WREN16 = Object.freeze({
  lift: 20, // px up the rope from her body centre to the fist (her drawn body then sits on the sim's)
  zipLift: 22,
  dangle: 1.25, // t/s along the arc, under it and within dangleDeg of straight down: the still hang
  dangleDeg: 9,
  diveVy: 18, // t/s: head-first from here (the freefall speed of wren.js)
  apexVy: [-7, 5], // t/s: the poncho opens across this band
  landTime: 0.2, landDrop: 1.2, // s, tiles: a standing landing shows its absorb frames
  lowFps: 14, // down to a crouch or behind the cloak, and back up
  zips: Object.freeze([0, 30, 60, 90, 120, 150]),
});
const KEY = 'w16-';
/** Every strip the poses below can ask for. A set missing one of them is not used at all. */
export const STRIPS16 = Object.freeze(['idle', 'run', 'jump', 'apex', 'fall', 'land', 'crouch', 'swing', 'sneak', 'balance', 'dash', 'roll', 'dive',
  'aim', 'airaim', 'strike', 'caught', 'hide', 'cloaked', 'climb', 'hang', 'shimmy', 'dangle', ...WREN16.zips.map((d) => `zip${d}`)]);

export const hasWren16 = (sheets) => !!(sheets && sheets.wren16);

/** The throat colour key: the clasp pixels wren.json lists per frame, moved from the baked lavender to
 *  an accent ramp (light, mid, dark). The default ramp is the lavender itself, so it changes nothing. */
export function keyThroat(data, width, strip, ramp = DEFAULT_ACCENT_RAMP) {
  const map = DEFAULT_ACCENT_RAMP.map((from, i) => [from, ramp[i]]);
  const one = new Uint8ClampedArray(4);
  strip.frameData.forEach((f, k) => {
    for (const [x, y] of f.throat || []) {
      const i = (y * width + k * strip.cell[0] + x) * 4;
      one.set(data.subarray(i, i + 4)); data.set(remapColors(one, map), i);
    }
  });
  return data;
}

/** wren.json strip -> the sheet spec render.js draws (same keys as art/manifest.json). */
export function sheetSpec(name, s) {
  const pts = (k) => (s.frameData.some((f) => f[k]) ? s.frameData.map((f) => f[k] || null) : undefined);
  return { name: KEY + name, frameW: s.cell[0], frameH: s.cell[1], frames: s.frames, pivot: s.origin, hand: !!s.hand, accentKey: true, ownsCloak: true, engineCloak: false, muzzle: pts('muzzle'), tailAnchor: pts('tailAnchor'), strip: s };
}

/** Load the set into sheets (`w16-<strip>` plus sheets.wren16). Returns whether it is in use. */
export async function loadWren16(sheets, baseUrl, accent = DEFAULT_ACCENT_RAMP) {
  try {
    const json = await (await fetch(`${baseUrl}wren16/wren.json`)).json();
    if (!STRIPS16.every((n) => json.strips[n])) return false;
    const out = {};
    await Promise.all(STRIPS16.map((n) => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          const s = json.strips[n]; let src = img;
          if (accent !== DEFAULT_ACCENT_RAMP) {
            src = document.createElement('canvas'); src.width = img.width; src.height = img.height;
            const x = src.getContext('2d'); x.drawImage(img, 0, 0);
            const id = x.getImageData(0, 0, img.width, img.height); keyThroat(id.data, img.width, s, accent); x.putImageData(id, 0, 0);
          }
          out[KEY + n] = prepareSheet(src, sheetSpec(n, s)); resolve();
        } catch (e) { reject(e); }
      };
      img.onerror = () => reject(new Error(n));
      img.src = `${baseUrl}wren16/${json.strips[n].file}`;
    })));
    Object.assign(sheets, out);
    sheets.wren16 = { strips: json.strips };
    return true;
  } catch { return false; }
}

// ---- clocks the older strips did not need, kept beside fx.wren (never on the world) ----
const clocks = new WeakMap();
const fresh = () => ({ low: 0, lowT: 0, air: 0, land: -1, topY: null, ground: true, caught: 0, line: 0, sneak: 0 });
export function clock16(a) { let c = a && clocks.get(a); if (!c) { c = fresh(); if (a) clocks.set(a, c); } return c; }
const isCaught = (w) => w.phase === 'caught' || w.phase === 'night-over' || !!(w.intro && w.intro.phase === 'struggle');
/** One fixed step (wren.js stepWrenAnim calls it). */
export function stepWren16(a, w, dt) {
  const c = clock16(a);
  const want = (w.crouch || w.hidden) && w.grounded && !w.anchor ? 4 : 0;
  c.low = want > c.low ? Math.min(want, c.low + dt * WREN16.lowFps) : Math.max(want, c.low - dt * WREN16.lowFps * 1.6);
  c.lowT = c.low >= 4 ? c.lowT + dt : 0;
  const g = !!w.grounded || !!w.climb || !!w.anchor;
  if (!g) { c.air += dt; c.topY = c.ground || c.topY == null ? w.y : Math.min(c.topY, w.y); }
  else if (!c.ground) { c.land = w.grounded && !w.anchor && w.y - (c.topY ?? w.y) >= WREN16.landDrop ? 0 : -1; c.air = 0; }
  else if (c.land >= 0) { c.land += dt; if (c.land >= WREN16.landTime) c.land = -1; }
  c.ground = g;
  c.caught = isCaught(w) ? c.caught + dt : 0;
  c.line = w.anchor || w.tl ? c.line + dt : 0;
  const v = Math.abs(w.vx);
  c.sneak = v >= WALK.minSpeed ? (c.sneak + (dt * v * TILE_PX) / 50) % 1 : 0; // share of a 50 px stride
}

const stripOf = (sheets, n) => sheets.wren16.strips[n];
/** Frame of a strip at age t: its intro once, then its hold loop (or the whole strip looped). */
export function frameAt(s, t) {
  if (s.hold) {
    const intro = s.hold[0]; const i = Math.floor(t * s.fps);
    return i < intro ? i : s.hold[Math.floor((t - intro / s.fps) * s.holdFps) % s.hold.length];
  }
  const i = Math.floor(t * s.fps);
  return s.loop ? i % s.frames : Math.min(s.frames - 1, i);
}
const faceOf = (w) => (w.face < 0 ? -1 : 1);

/** A pose placed by its hand pixel at logical px (x, y). */
function handPose(sheets, n, frame, x, y, face, coil = true) {
  const s = stripOf(sheets, n); const [fw, fh] = s.cell; const [ox, oy] = s.origin;
  return { sheet: KEY + n, frame, coil, muzzle: false, face, hand: { x: Math.round(x), y: Math.round(y) },
    box: { left: Math.round(x) - (face < 0 ? fw - 1 - ox : ox), top: Math.round(y) - oy, w: fw, h: fh } };
}
const feet = (n, frame, o = {}) => ({ sheet: KEY + n, frame, coil: true, muzzle: false, ...o });

/** On a line in the air: her fist on the rope, the body frame picked by the rope's angle. */
export function linePose16(a, w, sheets) {
  const st = swingState(w); const T = TILE_PX;
  const zip = w.yank || w.pull;
  const lift = Math.max(0, Math.min(zip ? WREN16.zipLift : WREN16.lift, st.dist * T - 4));
  const gx = st.cx * T - Math.sin(st.theta) * lift; const gy = st.cy * T - Math.cos(st.theta) * lift;
  const t = clock16(a).line; let p;
  if (zip) { // pulled straight at the point: the strip nearest that direction
    const dx = w.anchor.x - st.cx; const dy = w.anchor.y - st.cy;
    const face = Math.abs(dx) > 0.3 ? Math.sign(dx) : faceOf(w);
    const deg = (Math.atan2(Math.abs(dx), -dy) * 180) / Math.PI;
    const d = WREN16.zips.reduce((b, z) => (Math.abs(z - deg) < Math.abs(b - deg) ? z : b), 0);
    p = handPose(sheets, `zip${d}`, frameAt(stripOf(sheets, `zip${d}`), t), gx, gy, face);
  } else {
    const deg = (st.theta * 180) / Math.PI;
    if (Math.abs(st.along) < WREN16.dangle && Math.abs(deg) < WREN16.dangleDeg) p = handPose(sheets, 'dangle', frameAt(stripOf(sheets, 'dangle'), t), gx, gy, faceOf(w));
    else {
      const A = stripOf(sheets, 'swing').angles; let f = 0;
      for (let i = 1; i < A.length; i++) if (Math.abs(A[i] - st.phi) < Math.abs(A[f] - st.phi)) f = i;
      p = handPose(sheets, 'swing', f, gx, gy, st.s);
    }
  }
  p.lift = lift / T;
  return p;
}

/** Which 16-bit frame to show. Same order of precedence as wren.js wrenPose. */
export function wren16Pose(a, w, sheets) {
  const T = TILE_PX; const c = clock16(a); const S = (n) => stripOf(sheets, n);
  const idle = a ? a.idle : w.time || 0; const face = faceOf(w); const speed = Math.abs(w.vx);
  if (isSwinging(w)) return linePose16(a, w, sheets);
  if (w.tl && w.tl.mode !== 'walk') {
    const n = speed > 0.4 ? 'shimmy' : 'hang';
    return handPose(sheets, n, frameAt(S(n), idle), w.x * T, (w.y - w.h) * T, face);
  }
  if (w.climb && w.climb.lip) {
    const lip = lipPx(w.climb); const k = Math.max(0, Math.min(1, w.climb.t / TUNING.climbTime));
    return handPose(sheets, 'climb', Math.min(S('climb').frames - 1, Math.floor(k * S('climb').frames)), lip.x, lip.y, lip.face);
  }
  if (isCaught(w)) return feet('caught', frameAt(S('caught'), c.caught));
  const drawing = a && a.draw >= 0;
  if (w.dodge && !drawing) return feet('dash', Math.min(5, Math.floor(Math.max(0, Math.min(1, w.dodge.t / FEEL.dodgeTime)) * 6)), { face: w.dodge.dir < 0 ? -1 : 1 });
  if (w.atk) { // a short kick: raised on the windup, out while it can land, back down
    const at = { windup: 0, active: 2, recover: 4 }[w.atk.phase] ?? 4;
    return feet('strike', at + Math.min(1, Math.floor((w.atk.t || 0) / 0.04)));
  }
  if (w.roll > 0 && w.grounded && !drawing) {
    const k = 1 - Math.max(0, Math.min(1, w.roll / TUNING.rollTime));
    return feet('roll', Math.min(7, Math.floor(k * 8)), { face: w.rollDir < 0 ? -1 : 1 });
  }
  if (w.anchor) return feet('aim', S('aim').hold[0], { muzzle: true }); // line out, feet on the floor
  if (!w.grounded && !(w.tl && w.tl.mode === 'walk')) {
    if (drawing) return feet('airaim', frameAt(S('airaim'), a.draw));
    if (w.vy >= WREN16.diveVy) return feet('dive', frameAt(S('dive'), idle));
    const [v0, v1] = WREN16.apexVy;
    if (w.vy < v0) return feet('jump', Math.min(5, 2 + Math.floor(c.air * 24)));
    if (w.vy < v1) return feet('apex', Math.min(3, Math.floor(((w.vy - v0) / (v1 - v0)) * 4)));
    return feet('fall', frameAt(S('fall'), idle));
  }
  if (drawing) return feet('aim', frameAt(S('aim'), a.draw));
  if (w.tl) return speed >= WALK.minSpeed ? feet('balance', Math.floor(c.sneak * 12) % 12) : feet('balance', 3);
  if (c.low > 0) {
    if (speed >= WALK.minSpeed && (w.crouch || w.hidden)) return feet('sneak', Math.floor(c.sneak * 12) % 12);
    if (w.cloaked && !w.crouch) return feet('cloaked', frameAt(S('cloaked'), idle));
    const n = w.hidden || (a && a.hidePhase === 'out') ? 'hide' : 'crouch'; const s = S(n);
    if (speed < WALK.minSpeed) return feet(n, c.low >= 4 ? s.hold[Math.floor(c.lowT * s.holdFps) % s.hold.length] : Math.min(3, Math.floor(c.low)));
  }
  if (speed >= WALK.minSpeed) return feet('run', Math.floor((a ? a.walk : 0) * 2) % 16);
  if (c.land >= 0) return feet('land', Math.min(5, 1 + Math.floor((c.land / WREN16.landTime) * 5)));
  return feet('idle', frameAt(S('idle'), idle));
}

/** The live rope's start in tiles: her fist on the line, else the grapple gun's hook tip. lift (tiles):
 *  how far up the rope the fist sits, so the drawn rope is only the part above it. */
export function ropeOrigin16(sheets) {
  return (w) => {
    if (isSwinging(w)) { const p = linePose16(null, w, sheets); return { x: (p.hand.x + 0.5) / TILE_PX, y: (p.hand.y + 0.5) / TILE_PX, lift: p.lift }; }
    const n = w.grounded || w.anchor ? 'aim' : 'airaim'; const s = stripOf(sheets, n); const f = s.hold ? s.hold[0] : 0;
    const [mx, my] = s.frameData[f].muzzle; const [ox, oy] = s.origin; const d = faceOf(w);
    return { x: (Math.round(w.x * TILE_PX) + d * (mx - ox) + 0.5) / TILE_PX, y: (Math.round(w.y * TILE_PX) - 1 - (oy - my) + 0.5) / TILE_PX };
  };
}

/** Her hip in tiles (where a Rekindle ember starts); null: the engine's default point. */
export function tailOrigin16(sheets) {
  return (w, a) => {
    const p = wren16Pose(a, w, sheets); const s = sheets[p.sheet].strip; const t = s.frameData[p.frame] && s.frameData[p.frame].tailAnchor;
    if (!t) return null;
    const [fw] = s.cell; const [ox, oy] = s.origin; const d = p.face || faceOf(w); const lx = d < 0 ? fw - 1 - t[0] : t[0];
    const left = p.box ? p.box.left : Math.round(w.x * TILE_PX) - (d < 0 ? fw - 1 - ox : ox);
    const top = p.box ? p.box.top : Math.round(w.y * TILE_PX) - oy - 1;
    return { x: (left + lx + 0.5) / TILE_PX, y: (top + t[1] + 0.5) / TILE_PX };
  };
}
