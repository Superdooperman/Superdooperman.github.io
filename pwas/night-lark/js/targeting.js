// Grapple target choice for the v2 controls (BRIEF "Grapple controls"). Pure functions.
// Auto-target (the lock, Dec 30 2026): the point nearest the held direction; with nothing held,
// the nearest point ahead of her, above before below. Hysteresis so it does not flicker.
import { TUNING, ARCH, LOCK, FEELFIX2 } from './config.js';
import { acosClamped } from './geom.js';
//
// Grappleable architecture (Oct 28 2026): in rooms whose anchors come from the map
// (level.anchorMode 'arch' | 'mixed'), auto-aim also
//   - drops points closer than ARCH.minDist and the corners/edges of the ledge she stands on,
//   - with a D-pad direction held, keeps only points inside ARCH.aimConeHalf of it (if any),
//   - adds ARCH.kindBias per kind (a statue or railing wins a near tie, an edge point loses one).
// Range and the clear line are the same as for rings: thick stone blocks, wood, grating and a
// one-tile stone slab (a thin mid-floor) do not (los.js lineClear).
import { lineClear } from './los.js'; // round 3: the line's own rule (thin mid-floors never block it)

/** Rings in range with a clear line from (x, cy). */
export function reachable(level, x, cy, range, doorsOpen) {
  return level.rings.filter((r) => Math.hypot(r.x - x, r.y - cy) <= range
    && lineClear(level, x, cy, r.x, r.y, doorsOpen));
}


/** Lit lamps in range with a clear line from (x, cy). */
export function reachableLamps(level, x, cy, range, doorsOpen) {
  return (level.lamps || []).filter((l) => Math.hypot(l.x - x, l.y - cy) <= range
    && lineClear(level, x, cy, l.x, l.y, doorsOpen));
}

/** A parsed lamp (level.js sets lamp: true). */
export const isSnuffLamp = (p) => !!(p && p.lamp);

/** Rings, plus lamps when the Lamp Snuffer is held, so hold-B aim can land on a lamp. A set
 *  piece's own light (a chandelier's candles, setpiece.js) is always aimable: putting it out
 *  drops the piece, with or without the power-up. */
export function aimCandidates(level, x, cy, range, doorsOpen, snuffer) {
  const rings = reachable(level, x, cy, range, doorsOpen);
  const lamps = reachableLamps(level, x, cy, range, doorsOpen).filter((l) => snuffer || l.setpiece);
  return lamps.length ? rings.concat(lamps) : rings;
}

const angleTo = (r, x, cy, dir) => {
  const dx = r.x - x; const dy = r.y - cy; const d = Math.hypot(dx, dy) || 1e-9;
  return acosClamped((dx * dir.x + dy * dir.y) / (d * Math.hypot(dir.x, dir.y)));
};
const hasDir = (dir) => !!(dir && (dir.x || dir.y));

/** Lower is better. face: -1/+1. dir: {x,y} the held direction (0s for none).
 *  Held: the angle off that direction decides, distance breaks near ties. None held: distance,
 *  with points behind her or below her a last resort and a light pull toward ahead-and-up. */
export function targetScore(ring, x, cy, face, dir = { x: 0, y: 0 }) {
  const T = TUNING;
  const dx = ring.x - x;
  const dy = ring.y - cy;
  const d = Math.hypot(dx, dy);
  const kind = ring.kind && ring.kind !== 'ring' ? ARCH.kindBias[ring.kind] ?? 0 : 0;
  const behind = dx * face < -0.5; // more than half a tile behind
  if (hasDir(dir)) return d * LOCK.heldDist + angleTo(ring, x, cy, dir) * LOCK.heldAngle + (behind ? LOCK.heldBehind : 0) + kind * LOCK.heldDist;
  let s = d + kind + angleTo(ring, x, cy, { x: face, y: -FEELFIX2.aimFacingUp }) * LOCK.freeAngle;
  if (behind) s += T.targetBehindPenalty;
  if (dy > 0) s += T.targetBelowPenalty;
  return s;
}

/** Pick the auto target (the lock) with hysteresis.
 *  state: { target, age, dir } from the previous step (age = seconds since it was chosen, dir =
 *  the direction held then; leave it out for "unchanged").
 *   1. Points in range with a clear line; none on the ledge she stands on or right beside her.
 *   2. A direction held keeps only points within ARCH.aimConeHalf of it, if there are any.
 *   3. The best targetScore wins.
 *   4. The current lock is kept for targetHoldTime, and after that until another point is better by
 *      targetSwitchMargin; it may also drift a little past the cone or the range (LOCK.stick*).
 *      A new held direction is a new choice: no hold time, no margin. */
export function chooseTarget(level, { x, cy, face, dir, range, doorsOpen }, state = { target: null, age: 0 }) {
  const arch = level.anchorMode && level.anchorMode !== 'rings';
  const kept = { x: dir?.x || 0, y: dir?.y || 0 };
  let cands = reachable(level, x, cy, range, doorsOpen);
  if (arch) cands = archFilter(cands, x, cy, dir);
  let best = null;
  let bs = Infinity;
  for (const r of cands) {
    const s = targetScore(r, x, cy, face, dir);
    if (s < bs) { bs = s; best = r; }
  }
  const cur = state.target || null;
  if (cur && cur !== best && level.rings.includes(cur)) {
    const turned = hasDir(dir) && state.dir && (state.dir.x !== kept.x || state.dir.y !== kept.y);
    let ok = cands.includes(cur);
    if (!ok && !turned && Math.hypot(cur.x - x, cur.y - cy) <= range + LOCK.stickRange && lineClear(level, x, cy, cur.x, cur.y, doorsOpen)) {
      ok = !arch || archFilter([cur], x, cy).length > 0 && (!hasDir(dir) || angleTo(cur, x, cy, dir) <= ARCH.aimConeHalf * LOCK.stickCone);
    }
    if (ok && !turned) {
      const cs = targetScore(cur, x, cy, face, dir);
      if (state.age < TUNING.targetHoldTime || bs > cs - TUNING.targetSwitchMargin) return { target: cur, age: state.age, dir: kept };
    }
  }
  return { target: best, age: best && best === cur ? state.age : 0, dir: kept };
}

/** Can the lock taken when Grapple went down still be fired at? (in the line's reach, clear line) */
export function lockHolds(level, r, x, cy, range, doorsOpen) {
  return !!r && level.rings.includes(r) && Math.hypot(r.x - x, r.y - cy) <= range && lineClear(level, x, cy, r.x, r.y, doorsOpen);
}

/** Arch rooms: skip points too close or on her own ledge; then the aim cone. */
export function archFilter(cands, x, cy, dir = { x: 0, y: 0 }) {
  const feet = cy + TUNING.standHeight / 2;
  let out = cands.filter((r) => {
    if (r.kind === 'ring') return true;
    if (Math.hypot(r.x - x, r.y - cy) < ARCH.minDist) return false;
    const L = r.ledge;
    if (L && Math.abs(L.top - feet) < 0.25 && x >= L.c0 - 0.6 && x <= L.c1 + 1.6) return false; // the ledge she is on
    return true;
  });
  if (hasDir(dir)) {
    const cone = out.filter((r) => angleTo(r, x, cy, dir) <= ARCH.aimConeHalf);
    if (cone.length) out = cone;
  }
  return out;
}

/** Manual aim: from the reticle's point, the nearest candidate in the pressed direction. */
export function stepReticle(cands, from, dir) {
  let best = null;
  let bs = Infinity;
  for (const r of cands) {
    if (r === from) continue;
    const dx = r.x - from.x;
    const dy = r.y - from.y;
    const d = Math.hypot(dx, dy);
    const cos = (dx * dir.x + dy * dir.y) / (d * Math.hypot(dir.x, dir.y));
    if (cos <= 0.2) continue;
    const s = d / cos;
    if (s < bs) { bs = s; best = r; }
  }
  return best || from;
}

/** Tap or click on the screen: the reachable point nearest the tapped spot, within LOCK.tapRadius. */
export function pickAt(cands, px, py) {
  let best = null;
  let bd = LOCK.tapRadius;
  for (const r of cands) {
    const d = Math.hypot(r.x - px, r.y - py);
    if (d <= bd) { bd = d; best = r; }
  }
  return best;
}

/** A tap on open space means "that way": the point nearest the tapped direction from her, within
 *  LOCK.tapCone. Null when the tap is on top of her or nothing lies that way. */
export function pickToward(cands, x, cy, px, py) {
  const dir = { x: px - x, y: py - cy };
  if (Math.hypot(dir.x, dir.y) < LOCK.tapMin) return null;
  let best = null; let bs = Infinity;
  for (const r of cands) {
    if (Math.hypot(r.x - x, r.y - cy) < ARCH.minDist) continue;
    const a = angleTo(r, x, cy, dir);
    if (a > LOCK.tapCone) continue;
    const s = a * LOCK.heldAngle + Math.hypot(r.x - px, r.y - py) * LOCK.heldDist;
    if (s < bs) { bs = s; best = r; }
  }
  return best;
}

/** Feel fix 2 aim pick: the reachable point nearest the aim direction (unit vector from her
 *  centre). Inside the cone (half-angle coneHalf) the smallest angle wins, ties to the nearer
 *  point; a real ledge or prop (any kind but 'ring') beats a ring in the cone, so in a room with
 *  ledges the aim lands on stone, and a ring-only room still aims at its rings. An empty cone
 *  gives the point nearest the aim at any angle. Lamps (only offered with the Lamp Snuffer, except
 *  a set piece's own light, which is always aimable) and chandelier candles win only as the
 *  closest-angle point in the cone, so an aim straight at a lamp or the candles picks it over the
 *  lantern or grip it hangs from, but a lamp, candle, or set-piece grip off to the side never
 *  steals a ring or ledge aim. Null with no candidates. */
export function aimPick(cands, x, cy, dir, coneHalf) {
  if (!cands.length) return null;
  const ang = (r) => {
    const dx = r.x - x, dy = r.y - cy; const d = Math.hypot(dx, dy) || 1e-6;
    return acosClamped((dx * dir.x + dy * dir.y) / d);
  };
  const scored = cands.map((r) => ({ r, a: ang(r), d: Math.hypot(r.x - x, r.y - cy), solid: !!r.kind && r.kind !== 'ring' && !r.lamp }));
  const better = (p, q) => (Math.abs(p.a - q.a) > 0.035 ? p.a < q.a : p.d < q.d); // ~2 degrees counts as a tie
  const best = (list) => list.reduce((b, c) => (!b || better(c, b) ? c : b), null);
  const cone = scored.filter((c) => c.a <= coneHalf);
  const top = best(cone);
  // Lamps, chandelier candles, and set-piece grips win only as the closest-angle point in the cone,
  // so aiming at one picks it, but a lamp, candle, or grip off to the side never steals a ring or
  // ledge aim (set-piece grips are kind:prop, so they must stay out of the solid pass).
  const pick = (top && (top.r.lamp || top.r.setpiece) ? top : null) || best(cone.filter((c) => c.solid && !c.r.setpiece)) || top || best(scored);
  return pick.r;
}
