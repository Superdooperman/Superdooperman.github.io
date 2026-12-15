// Debug/test hooks for the writing track (window.__ts.strokes, only installed with ?debug=1). © 2026 Superdooperman
import * as engine from './stroke-engine.js';
import * as blocks from './hangul-blocks.js';
import { active, flags, redrawAll } from './stroke-canvas.js';

/** Dispatch a synthetic pen stroke (client coords) on a canvas. */
export function dispatchStroke(canvas, pts, id = 7) {
  const base = { pointerId: id, pointerType: 'pen', isPrimary: true, bubbles: true, cancelable: true, composed: true };
  const ev = (type, p, buttons) => canvas.dispatchEvent(new PointerEvent(type, Object.assign({ clientX: p[0], clientY: p[1], buttons, pressure: buttons ? 0.5 : 0 }, base)));
  ev('pointerdown', pts[0], 1);
  for (let i = 1; i < pts.length; i++) ev('pointermove', pts[i], 1);
  ev('pointerup', pts[pts.length - 1], 0);
}

export function hooks(app) {
  return {
    engine, blocks, flags,
    active: () => active(),
    /** Info about the active writing canvas: slots, current slot/stroke, hint state. */
    state: () => {
      const sc = active();
      if (!sc) return null;
      const w = sc.writer;
      return { slots: sc.slots.map((s) => ({ rect: s.rect, glyph: s.glyph && s.glyph.char, strokes: s.glyph ? s.glyph.strokes.length : 0 })), slot: w ? w.si : null, stroke: w ? w.k : null, done: w ? w.done : null, hint: !!sc.hint, ink: sc.ink.length, animating: sc.animating };
    },
    /** Expected stroke (client coords) on the active canvas. */
    expected: (slot, k, n) => { const sc = active(); return sc ? sc.expectedClientPoints(slot, k, n) : []; },
    /**
     * Draw on the active canvas with synthetic pointer events.
     * opts: {count=1, strokeIndex, slot, reverse, all (every stroke of every slot, in order), jitter}
     */
    simulate(opts = {}) {
      const sc = active();
      if (!sc) return false;
      const rand = engine.rng(opts.seed || 3);
      const draw = (slot, k) => {
        let pts = sc.expectedClientPoints(slot, k, 24);
        if (opts.reverse) pts = pts.slice().reverse();
        if (opts.jitter) pts = pts.map((p) => [p[0] + (rand() - 0.5) * opts.jitter, p[1] + (rand() - 0.5) * opts.jitter]);
        if (pts.length) dispatchStroke(sc.canvas, pts);
      };
      if (opts.all) {
        sc.slots.forEach((s, i) => (s.glyph ? s.glyph.strokes : []).forEach((_, k) => draw(i, k)));
        return true;
      }
      for (let c = 0; c < (opts.count || 1); c++) {
        const cur = active();
        if (!cur) break;
        const w = cur.writer;
        draw(opts.slot != null ? opts.slot : w ? w.si : 0, opts.strokeIndex != null ? opts.strokeIndex : w ? w.k : 0);
      }
      return true;
    },
    /** Scribble (random points) on the active canvas — a deliberately wrong drawing. */
    scribble(n = 3) {
      const sc = active();
      if (!sc) return false;
      const r = sc.canvas.getBoundingClientRect();
      const rand = engine.rng(11);
      for (let s = 0; s < n; s++) dispatchStroke(sc.canvas, Array.from({ length: 10 }, () => [r.left + (0.1 + rand() * 0.8) * r.width, r.top + (0.1 + rand() * 0.8) * r.height]));
      return true;
    },
    dictation: async () => { const m = await import('../screens/write-dictation.js'); return m.currentItem(); },
    redraw: redrawAll,
    app,
  };
}
