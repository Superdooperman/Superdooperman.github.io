// Writer: wires a StrokeCanvas to the stroke engine for guided writing of one or more slots
// (stroke-by-stroke checks, gentle feedback, hint arrow after 2 misses). Shared by jamo practice,
// syllable blocks and lesson/today steps. © 2026 Superdooperman
import { checkStroke, fromRect, slotTolerance } from './stroke-engine.js';

const NICE = ['Nice!', 'Good stroke!', 'Clean!', 'Yes — like that!', 'Lovely!'];

/** Human feedback for an engine result. */
export function feedbackText(res, glyph, k, free) {
  if (res.ok) return NICE[Math.floor(Math.random() * NICE.length)];
  if (res.reason === 'order') return `That's stroke ${res.matched + 1} — do stroke ${k + 1} first`;
  if (res.reason === 'direction') {
    const pts = glyph.strokes[k].points;
    const a = pts[0], b = pts[pts.length - 1];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const closed = Math.hypot(dx, dy) < 15;
    if (closed) return 'Other way — follow the arrow';
    if (dy > Math.abs(dx) * 1.2) return 'Start from the top';
    if (dx > Math.abs(dy) * 1.2) return 'Start from the left';
    return 'Other way — follow the arrow';
  }
  if (res.reason === 'position') return free ? 'Right shape — a little off. Use the box lines' : 'Right shape — draw it on the guide';
  return free ? 'Not quite — try that stroke again' : 'Not quite — follow the faint guide';
}

/**
 * opts: {sc, slots:[{rect, glyph}], loose=1, feedback(el|fn), skipCheck():bool, onStroke(res), onSlot(i), onDone(stats), free}
 * stats: {strokes, firstTry, hints, misses[], maxMisses}
 */
export function createWriter(opts) {
  const sc = opts.sc;
  const w = {
    si: 0, k: 0, done: false,
    stats: null,
    reset() {
      w.si = 0; w.k = 0; w.done = false;
      const total = opts.slots.reduce((a, s) => a + s.glyph.strokes.length, 0);
      w.stats = { strokes: total, firstTry: 0, hints: 0, misses: opts.slots.map((s) => s.glyph.strokes.map(() => 0)), maxMisses: 0, perSlot: opts.slots.map(() => ({ firstTry: 0, hints: 0 })) };
      w.hinted = {};
      sc.clearInk();
      sc.setActive(0);
    },
    /** Count an explicit "show me" (animation / hint) as a hint for the current stroke. */
    useHint() {
      if (w.done) return;
      const key = w.si + ':' + w.k;
      if (!w.hinted[key]) { w.hinted[key] = true; w.stats.hints++; w.stats.perSlot[w.si].hints++; }
      sc.showHint(w.si, w.k);
    },
    handle(pts) {
      if (w.done) { sc.reject(pts); return null; }
      const slot = opts.slots[w.si];
      const g = slot.glyph;
      const user = fromRect(pts, slot.rect, 100);
      const tol = slotTolerance(slot.rect) * (opts.loose || 1);
      const res = opts.skipCheck && opts.skipCheck() ? { ok: true, reason: 'ok', score: 1, expected: w.k, matched: w.k } : checkStroke(user, g, w.k, { tolerance: tol });
      const k = w.k;
      const miss = w.stats.misses[w.si];
      if (res.ok) {
        sc.accept(pts, w.si);
        if (!miss[k]) { w.stats.firstTry++; w.stats.perSlot[w.si].firstTry++; }
        sc.hideHint();
        w.k++;
      } else {
        sc.reject(pts);
        miss[k]++;
        w.stats.maxMisses = Math.max(w.stats.maxMisses, miss[k]);
        if (miss[k] >= 2 || res.reason === 'direction') w.useHint();
      }
      const text = feedbackText(res, g, k, opts.free);
      if (opts.feedback) opts.feedback(text, res, k);
      if (opts.onStroke) opts.onStroke(res, k, w.si);
      if (res.ok && w.k >= g.strokes.length) {
        const finished = w.si;
        w.si++; w.k = 0;
        if (w.si >= opts.slots.length) { w.done = true; w.si = finished; if (opts.onDone) opts.onDone(w.stats); }
        else { sc.setActive(w.si); if (opts.onSlot) opts.onSlot(w.si); }
      }
      return res;
    },
  };
  sc.opts.onStroke = (pts) => w.handle(pts);
  sc.writer = w;
  w.reset();
  return w;
}
