// nl-lark r4: the two-anchor taut line (geometry only; sim.js runs the state, render.js draws it).
// A line is { a, b, strung }: two grapple points (from level.rings). Read-only helpers, pure.
import { TLINE } from './config.js';
import { lineOfSight } from './los.js';

/** The two ends, left to right. */
export function ends(ln) {
  return ln.a.x <= ln.b.x ? [ln.a, ln.b] : [ln.b, ln.a];
}

/** Height of the line at x (x clamped to the span). */
export function lineY(ln, x) {
  const [l, r] = ends(ln);
  const span = r.x - l.x || 1e-9;
  const k = Math.max(0, Math.min(1, (x - l.x) / span));
  return l.y + (r.y - l.y) * k;
}

/** The x range she can hang or stand on: the span less TLINE.endMargin at both ends. */
export function walkRange(ln) {
  const [l, r] = ends(ln);
  return { lo: l.x + TLINE.endMargin, hi: r.x - TLINE.endMargin };
}

/** Can a and b carry a taut line? Far enough apart across, not too steep, a clear line between. */
export function lineOk(level, a, b, doorsOpen = false) {
  if (!a || !b || a === b) return false;
  const span = Math.abs(b.x - a.x);
  if (span < TLINE.minSpan || span > TLINE.maxSpan) return false;
  if (Math.abs(b.y - a.y) > TLINE.maxSlope * span) return false;
  return lineOfSight(level, a.x, a.y, b.x, b.y, doorsOpen);
}

/** The second anchor for UP + Grapple on a line hooked to `from`. Candidates: other fixed
 *  points (set pieces move, so never) in reach of her with a clear line, that make an ok line
 *  with `from`. Held LEFT / RIGHT picks that side of her; else the side away from `from`. Then
 *  the nearest. Deterministic (ties keep level.rings order). */
export function pickSecond(level, from, px, py, dir, reach, doorsOpen = false) {
  if (!from || from.setpiece) return null;
  const side = dir || (Math.sign(px - from.x) || 1);
  let best = null; let bs = Infinity;
  for (const r of level.rings) {
    if (r === from || r.setpiece) continue;
    const d = Math.hypot(r.x - px, r.y - py);
    if (d > reach) continue;
    if (!lineOk(level, from, r, doorsOpen)) continue;
    if (!lineOfSight(level, px, py, r.x, r.y, doorsOpen)) continue;
    const score = d + (Math.sign(r.x - px) === side ? 0 : 1000);
    if (score < bs) { bs = score; best = r; }
  }
  return best;
}

/** Where she hangs: the point on the line nearest her (x clamped to walkRange). */
export function hangX(ln, px) {
  const { lo, hi } = walkRange(ln);
  return Math.max(lo, Math.min(hi, px));
}
