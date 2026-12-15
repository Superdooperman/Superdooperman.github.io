// Stroke canvas (DOM): Pointer Events input (finger, mouse, Apple Pencil), high-DPI rendering, faint guide,
// learner ink, stroke-order animation, hint arrow and a debug stroke-data overlay. Supports "slots":
// several glyphs placed into rects (fractions of the canvas) — used for syllable blocks.
// Language-agnostic: glyphs are {strokes:[{points:[[x,y]...]}]} in a 0..box coordinate box.
// © 2026 Superdooperman
import { resample, pathLength, toRect } from './stroke-engine.js';

const live = new Set();
export const flags = { overlay: false };
let activeCanvas = null;
export function active() { return activeCanvas && activeCanvas.el.isConnected ? activeCanvas : null; }
export function redrawAll() { for (const c of live) { if (c.el.isConnected) c.redraw(); else live.delete(c); } }

const css = (name, fallback) => {
  try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback; } catch (e) { return fallback; }
};
const reducedMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

function partial(pts, f) {
  if (f >= 1) return pts;
  const L = pathLength(pts) * f;
  const out = [pts[0]];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (acc + d >= L) {
      const t = d ? (L - acc) / d : 0;
      out.push([pts[i - 1][0] + t * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + t * (pts[i][1] - pts[i - 1][1])]);
      return out;
    }
    acc += d;
    out.push(pts[i]);
  }
  return out;
}

export class StrokeCanvas {
  /**
   * opts: {slots:[{rect, glyph, label?}], box=100, guide=true, frame:'box'|'cross'|'block'|'none',
   *        showSlots=false, onStroke(fracPoints, ev), label}
   */
  constructor(opts = {}) {
    this.opts = Object.assign({ box: 100, guide: true, frame: 'cross', showSlots: false }, opts);
    this.slots = opts.slots || [];
    this.activeSlot = 0;
    this.ink = [];        // accepted: [{points(frac), slot, color?}]
    this.fading = [];     // rejected strokes fading out: {points, t0}
    this.current = null;  // points being drawn
    this.hint = null;     // {slot, stroke}
    this.anim = null;     // {slot(s), t0, ...}
    this.pointerId = null;
    this.penSeen = false;
    this.size = 0;
    this.el = document.createElement('div');
    this.el.className = 'sc-wrap';
    this.el.dataset.test = 'stroke-canvas';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'stroke-canvas';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', opts.label || 'Writing area — draw with your finger or pen');
    this.canvas.style.touchAction = 'none';
    this.el.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this._bind();
    live.add(this);
    activeCanvas = this;
    this.ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => this._resize()) : null;
    if (this.ro) this.ro.observe(this.canvas);
    requestAnimationFrame(() => this._resize());
  }

  // ---------- public API ----------
  setSlots(slots) { this.slots = slots || []; this.activeSlot = 0; this.hint = null; this.redraw(); }
  setActive(i) { this.activeSlot = i; this.hint = null; this.el.dataset.slot = String(i); this.redraw(); }
  setGuide(v) { this.opts.guide = v; this.el.dataset.guide = String(!!v); this.redraw(); }
  accept(points, slot, color) { this.ink.push({ points, slot: slot == null ? this.activeSlot : slot, color }); this.current = null; this.redraw(); }
  reject(points) {
    this.fading.push({ points, t0: performance.now() });
    this.current = null;
    this._loop();
  }
  undo() { this.ink.pop(); this.redraw(); }
  clearInk() { this.ink = []; this.fading = []; this.current = null; this.hint = null; this.el.dataset.hint = 'off'; this.redraw(); }
  showHint(slot, stroke) { this.hint = { slot, stroke }; this.el.dataset.hint = 'on'; this.redraw(); }
  hideHint() { this.hint = null; this.el.dataset.hint = 'off'; this.redraw(); }
  destroy() { this.stopAnim(); if (this.ro) this.ro.disconnect(); live.delete(this); if (activeCanvas === this) activeCanvas = null; }

  /** Stroke-order animation of one slot (or every slot when slot == null). ~600ms per stroke. */
  animate(slot = null, opts = {}) {
    this.stopAnim();
    const seq = [];
    this.slots.forEach((s, i) => { if (slot == null || slot === i) (s.glyph ? s.glyph.strokes : []).forEach((st, k) => seq.push({ slot: i, k })); });
    if (!seq.length) return Promise.resolve();
    const per = opts.perStroke || 600;
    this.el.dataset.anim = 'playing';
    return new Promise((resolve) => {
      this.anim = { seq, per, t0: performance.now(), resolve, slot };
      this._loop();
    });
  }
  stopAnim() {
    if (!this.anim) return;
    const r = this.anim.resolve;
    this.anim = null;
    this.el.dataset.anim = 'done';
    this.redraw();
    r && r();
  }
  get animating() { return !!this.anim; }

  /** Expected stroke k of a slot as client (viewport) coordinates — used by tests / simulation. */
  expectedClientPoints(slot, k, n = 24) {
    const s = this.slots[slot];
    if (!s || !s.glyph || !s.glyph.strokes[k]) return [];
    const r = this.canvas.getBoundingClientRect();
    return resample(toRect(s.glyph.strokes[k].points, s.rect, this.opts.box), n).map((p) => [r.left + p[0] * r.width, r.top + p[1] * r.height]);
  }
  fracToClient(pts) {
    const r = this.canvas.getBoundingClientRect();
    return pts.map((p) => [r.left + p[0] * r.width, r.top + p[1] * r.height]);
  }

  // ---------- input ----------
  _bind() {
    const c = this.canvas;
    const pos = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / (r.width || 1), (e.clientY - r.top) / (r.height || 1)]; };
    c.addEventListener('pointerdown', (e) => {
      if (this.opts.readOnly) return;
      if (e.pointerType === 'pen') this.penSeen = true;
      else if (e.pointerType === 'touch' && this.penSeen) return; // palm rejection once a pen is in use
      if (this.pointerId != null) return;
      e.preventDefault();
      if (this.anim) this.stopAnim();
      this.pointerId = e.pointerId;
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events have no capture target */ }
      this.current = [pos(e)];
      this.el.dataset.drawing = 'true';
      this.redraw();
    });
    c.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.pointerId || !this.current) return;
      e.preventDefault();
      const evs = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
      for (const ce of (evs.length ? evs : [e])) this.current.push(pos(ce));
      this.redraw();
    });
    const end = (e) => {
      if (e.pointerId !== this.pointerId) return;
      this.pointerId = null;
      this.el.dataset.drawing = 'false';
      const pts = this.current;
      if (!pts) return;
      if (e.type === 'pointerup') { const p = pos(e); const l = pts[pts.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 0.001) pts.push(p); }
      if (pts.length === 1) pts.push([pts[0][0] + 0.001, pts[0][1] + 0.001]);
      if (e.type === 'pointercancel') { this.current = null; this.redraw(); return; }
      if (this.opts.onStroke) this.opts.onStroke(pts, e); else this.accept(pts);
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _resize() {
    const r = this.canvas.getBoundingClientRect();
    const S = Math.round(r.width);
    if (!S) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    if (S === this.size && this.canvas.width === Math.round(S * dpr)) return;
    this.size = S;
    this.canvas.width = Math.round(S * dpr);
    this.canvas.height = Math.round(S * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.redraw();
  }

  _loop() {
    if (this._raf) return;
    const tick = () => {
      this._raf = 0;
      this.redraw();
      const now = performance.now();
      this.fading = this.fading.filter((f) => now - f.t0 < 650);
      if (this.anim) {
        const total = this.anim.seq.length * this.anim.per + 250;
        if (now - this.anim.t0 >= total) { this.stopAnim(); return; }
      }
      if (this.anim || this.fading.length) this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }

  // ---------- rendering ----------
  _slotScale(s) { const r = s.rect; return Math.max(0.45, Math.sqrt((r[2] - r[0]) * (r[3] - r[1]))); }
  _px(pts, rect) { const S = this.size; return toRect(pts, rect, this.opts.box).map((p) => [p[0] * S, p[1] * S]); }
  _line(pts, width, color, alpha = 1, dash) {
    const g = this.ctx;
    if (!pts.length) return;
    g.save();
    g.globalAlpha = alpha;
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (dash) g.setLineDash(dash);
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    if (pts.length === 1) g.lineTo(pts[0][0] + 0.1, pts[0][1]);
    g.stroke();
    g.restore();
  }
  _dot(p, r, color, alpha = 1) { const g = this.ctx; g.save(); g.globalAlpha = alpha; g.fillStyle = color; g.beginPath(); g.arc(p[0], p[1], r, 0, Math.PI * 2); g.fill(); g.restore(); }
  _arrowHead(a, b, size, color) {
    const g = this.ctx;
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    g.save(); g.fillStyle = color; g.beginPath();
    g.moveTo(b[0], b[1]);
    g.lineTo(b[0] - size * Math.cos(ang - 0.45), b[1] - size * Math.sin(ang - 0.45));
    g.lineTo(b[0] - size * Math.cos(ang + 0.45), b[1] - size * Math.sin(ang + 0.45));
    g.closePath(); g.fill(); g.restore();
  }
  _num(p, n, color, size) {
    const g = this.ctx;
    g.save(); g.font = `800 ${Math.round(size)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = color; g.beginPath(); g.arc(p[0], p[1], size * 0.75, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.fillText(String(n), p[0], p[1] + 0.5); g.restore();
  }
  /** Start-number badge placed just before the stroke start, pointing away from its direction. */
  _numAt(pts, n, color, size) {
    const a = pts[0], b = pts[Math.min(pts.length - 1, 2)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const off = size * 1.15;
    this._num([a[0] - (b[0] - a[0]) / len * off, a[1] - (b[1] - a[1]) / len * off], n, color, size);
  }

  redraw() {
    const g = this.ctx, S = this.size;
    if (!S) return;
    const ink = css('--ink', '#1F1B2D'), coral = css('--coral', '#FF6B4A'), teal = css('--teal', '#1FA39A'), line = css('--line', 'rgba(31,27,45,.09)');
    const dark = (() => { try { return matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { return false; } })();
    g.clearRect(0, 0, S, S);
    // frame
    g.save();
    g.strokeStyle = dark ? 'rgba(255,255,255,.16)' : 'rgba(31,27,45,.14)';
    g.lineWidth = 1;
    if (this.opts.frame !== 'none') {
      g.setLineDash([6, 6]);
      if (this.opts.frame === 'cross' || this.opts.frame === 'block') {
        g.beginPath(); g.moveTo(S / 2, 8); g.lineTo(S / 2, S - 8); g.moveTo(8, S / 2); g.lineTo(S - 8, S / 2); g.stroke();
      }
      g.setLineDash([]);
    }
    g.restore();
    // slots
    if (this.opts.showSlots) {
      this.slots.forEach((s, i) => {
        const [x0, y0, x1, y1] = s.frame || s.rect;
        const on = i === this.activeSlot;
        g.save();
        g.strokeStyle = on ? coral : (dark ? 'rgba(255,255,255,.25)' : 'rgba(31,27,45,.22)');
        g.lineWidth = on ? 2 : 1.2;
        g.setLineDash(on ? [] : [5, 5]);
        const pad = 3;
        g.strokeRect(x0 * S + pad, y0 * S + pad, (x1 - x0) * S - 2 * pad, (y1 - y0) * S - 2 * pad);
        if (s.label) {
          g.font = '700 11px system-ui, sans-serif'; g.fillStyle = on ? coral : css('--muted', '#6E6779'); g.textBaseline = 'top';
          if (s.labelAlign === 'right') { g.textAlign = 'right'; g.fillText(s.label, x1 * S - pad - 4, y0 * S + pad + 3); }
          else g.fillText(s.label, x0 * S + pad + 4, y0 * S + pad + 3);
        }
        g.restore();
      });
    }
    // guide
    const guideOn = this.opts.guide;
    this.slots.forEach((s, i) => {
      if (!s.glyph) return;
      const show = guideOn === true || (guideOn === 'current' && i === this.activeSlot);
      if (!show) return;
      const w = S * 0.085 * this._slotScale(s);
      for (const st of s.glyph.strokes) this._line(this._px(st.points, s.rect), w, dark ? '#fff' : ink, dark ? 0.12 : 0.09);
    });
    // accepted ink
    for (const it of this.ink) {
      const s = this.slots[it.slot] || { rect: [0, 0, 1, 1] };
      this._line(it.points.map((p) => [p[0] * S, p[1] * S]), S * 0.05 * this._slotScale(s), it.color || ink, 0.92);
    }
    // fading rejects
    const now = performance.now();
    for (const f of this.fading) this._line(f.points.map((p) => [p[0] * S, p[1] * S]), S * 0.045, css('--bad', '#E0435B'), Math.max(0, 1 - (now - f.t0) / 650) * 0.8);
    // hint arrow
    if (this.hint) {
      const s = this.slots[this.hint.slot];
      const st = s && s.glyph && s.glyph.strokes[this.hint.stroke];
      if (st) {
        const pts = this._px(resample(st.points, 24), s.rect);
        const w = Math.max(3, S * 0.022);
        this._line(pts, w, teal, 0.9, [w * 1.6, w * 1.4]);
        this._arrowHead(pts[pts.length - 3] || pts[0], pts[pts.length - 1], w * 4, teal);
        this._dot(pts[0], w * 2.2, teal);
        this._dot(pts[0], w * 0.9, '#fff');
      }
    }
    // animation
    if (this.anim) {
      const t = now - this.anim.t0;
      const idx = Math.min(this.anim.seq.length - 1, Math.floor(t / this.anim.per));
      const f = reducedMotion() ? 1 : Math.min(1, (t - idx * this.anim.per) / (this.anim.per * 0.85));
      this.anim.seq.forEach((q, j) => {
        if (j > idx) return;
        const s = this.slots[q.slot];
        const pts = this._px(s.glyph.strokes[q.k].points, s.rect);
        const w = S * 0.07 * this._slotScale(s);
        const part = j < idx ? pts : partial(pts, f);
        this._line(part, w, j === idx ? coral : ink, j === idx ? 1 : 0.85);
        this._numAt(pts, q.k + 1, j === idx ? coral : teal, Math.max(10, S * 0.035));
        if (j === idx && f < 1) this._dot(part[part.length - 1], w * 0.62, '#fff');
      });
      this.el.dataset.animStroke = String(idx + 1);
    }
    // current stroke being drawn
    if (this.current) this._line(this.current.map((p) => [p[0] * S, p[1] * S]), S * 0.05 * this._slotScale(this.slots[this.activeSlot] || { rect: [0, 0, 1, 1] }), coral, 0.95);
    // debug overlay: numbers, start dots and direction arrows of every expected stroke
    if (flags.overlay) {
      this.slots.forEach((s) => {
        if (!s.glyph) return;
        s.glyph.strokes.forEach((st, k) => {
          const pts = this._px(st.points, s.rect);
          this._line(pts, 1.5, '#7a3cff', 0.9);
          this._dot(pts[0], 4, '#00a86b');
          const rs = this._px(resample(st.points, 12), s.rect);
          this._arrowHead(rs[rs.length - 2], rs[rs.length - 1], 9, '#7a3cff');
          this._num([pts[0][0] + 9, pts[0][1] - 9], k + 1, '#7a3cff', 10);
        });
      });
      this.el.dataset.overlay = 'on';
    } else this.el.dataset.overlay = 'off';
  }
}
