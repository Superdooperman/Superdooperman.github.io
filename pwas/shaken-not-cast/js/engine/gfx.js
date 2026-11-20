// Canvas wrapper: integer-only pixel drawing, bitmap text, silhouette mode.
import { GLYPHS, CHARS, GLYPH_H, LINE_H, glyphFor, measure, wrap } from './font.js';
import { SIL } from './palette.js';

export const W = 320, H = 180;
const fl = Math.floor;

export class Gfx {
  constructor(ctx) {
    this.ctx = ctx;
    this.sil = null; // when set, every colour is replaced by it (Binder silhouettes)
    this.atlases = new Map();
    this.gIndex = new Map(CHARS.map((c, i) => [GLYPHS[c], i]));
    ctx.imageSmoothingEnabled = false;
  }
  col(c) { return this.sil || c; }
  clear(c) { this.ctx.fillStyle = c; this.ctx.fillRect(0, 0, W, H); }
  rect(x, y, w, h, c) { if (w <= 0 || h <= 0) return; this.ctx.fillStyle = this.col(c); this.ctx.fillRect(fl(x), fl(y), fl(w), fl(h)); }
  px(x, y, c) { this.ctx.fillStyle = this.col(c); this.ctx.fillRect(fl(x), fl(y), 1, 1); }
  // Outlined box: border colour b, fill f
  box(x, y, w, h, f, b) { this.rect(x, y, w, h, b); this.rect(x + 1, y + 1, w - 2, h - 2, f); }
  // Rounded-corner panel (1px corner cut)
  panel(x, y, w, h, f, b) {
    this.rect(x + 1, y, w - 2, h, b); this.rect(x, y + 1, w, h - 2, b);
    this.rect(x + 1, y + 1, w - 2, h - 2, f);
  }
  hline(x, y, w, c) { this.rect(x, y, w, 1, c); }
  vline(x, y, h, c) { this.rect(x, y, 1, h, c); }
  line(x0, y0, x1, y1, c) {
    x0 = fl(x0); y0 = fl(y0); x1 = fl(x1); y1 = fl(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    this.ctx.fillStyle = this.col(c);
    for (let n = 0; n < 2000; n++) {
      this.ctx.fillRect(x0, y0, 1, 1);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  // Filled circle via scanlines (no anti-aliasing)
  circle(cx, cy, r, c) {
    cx = fl(cx); cy = fl(cy); r = fl(r);
    this.ctx.fillStyle = this.col(c);
    for (let dy = -r; dy <= r; dy++) {
      const hw = fl(Math.sqrt(r * r - dy * dy + r * 0.8));
      this.ctx.fillRect(cx - hw, cy + dy, hw * 2 + 1, 1);
    }
  }
  ring(cx, cy, r, c, step = 1) {
    cx = fl(cx); cy = fl(cy);
    this.ctx.fillStyle = this.col(c);
    const n = Math.max(8, fl(r * 6.3 / step));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.ctx.fillRect(fl(cx + Math.cos(a) * r), fl(cy + Math.sin(a) * r), 1, 1);
    }
  }
  ellipse(cx, cy, rx, ry, c) {
    cx = fl(cx); cy = fl(cy);
    this.ctx.fillStyle = this.col(c);
    for (let dy = -ry; dy <= ry; dy++) {
      const hw = fl(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / ((ry + 0.4) * (ry + 0.4)))));
      this.ctx.fillRect(cx - hw, cy + dy, hw * 2 + 1, 1);
    }
  }
  // 2x2 checker dither between a and b (allowed for skies and lamp falloff)
  dither(x, y, w, h, a, b) {
    this.rect(x, y, w, h, a);
    this.checker(x, y, w, h, b);
  }
  // Checker of colour c over whatever is underneath (also used to dim behind modals, on-palette).
  checker(x, y, w, h, c) {
    c = this.col(c);
    this.patterns = this.patterns || new Map();
    let p = this.patterns.get(c);
    if (!p) {
      const cv = document.createElement('canvas'); cv.width = 2; cv.height = 2;
      const cx = cv.getContext('2d'); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); cx.fillRect(1, 1, 1, 1);
      p = this.ctx.createPattern(cv, 'repeat');
      this.patterns.set(c, p);
    }
    this.ctx.fillStyle = p;
    this.ctx.fillRect(fl(x), fl(y), fl(w), fl(h));
  }
  // Vertical banded sky: list of colours, band height, with a dithered row between bands
  bands(x, y, w, cols, bh) {
    cols.forEach((c, i) => {
      this.rect(x, y + i * bh, w, bh, c);
      if (i > 0) this.dither(x, y + i * bh, w, 2, c, cols[i - 1]);
    });
  }
  tri(x0, y0, x1, y1, x2, y2, c) {
    // flat scanline fill
    const pts = [[x0, y0], [x1, y1], [x2, y2]].sort((a, b) => a[1] - b[1]);
    const [a, b, d] = pts;
    this.ctx.fillStyle = this.col(c);
    const ix = (p, q, y) => (q[1] === p[1] ? p[0] : p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]));
    for (let y = fl(a[1]); y <= fl(d[1]); y++) {
      const xa = ix(a, d, y);
      const xb = y < b[1] ? ix(a, b, y) : ix(b, d, y);
      const l = fl(Math.min(xa, xb)), r = fl(Math.max(xa, xb));
      this.ctx.fillRect(l, y, r - l + 1, 1);
    }
  }
  // Iris mask: everything outside circle radius r filled with c
  iris(cx, cy, r, c) {
    this.ctx.fillStyle = c;
    if (r <= 0) { this.ctx.fillRect(0, 0, W, H); return; }
    cx = fl(cx); cy = fl(cy);
    for (let y = 0; y < H; y++) {
      const dy = y - cy;
      if (Math.abs(dy) >= r) { this.ctx.fillRect(0, y, W, 1); continue; }
      const hw = fl(Math.sqrt(r * r - dy * dy));
      this.ctx.fillRect(0, y, Math.max(0, cx - hw), 1);
      this.ctx.fillRect(cx + hw, y, W, 1);
    }
  }
  push(x = 0, y = 0, s = 1, flip = false) {
    this.ctx.save();
    this.ctx.translate(fl(x), fl(y));
    if (flip) this.ctx.scale(-s, s); else if (s !== 1) this.ctx.scale(s, s);
  }
  pop() { this.ctx.restore(); }
  alpha(a) { this.ctx.globalAlpha = a; }

  atlas(color) {
    let a = this.atlases.get(color);
    if (a) return a;
    a = document.createElement('canvas');
    a.width = CHARS.length * 6; a.height = GLYPH_H;
    const c = a.getContext('2d');
    c.fillStyle = color;
    CHARS.forEach((ch, i) => {
      const g = GLYPHS[ch];
      g.rows.forEach((m, y) => { for (let x = 0; x < g.w; x++) if (m & (1 << x)) c.fillRect(i * 6 + x, y, 1, 1); });
    });
    this.atlases.set(color, a);
    return a;
  }
  _run(str, x, y, color, s) {
    const at = this.atlas(this.col(color));
    let cx = fl(x);
    for (const ch of String(str)) {
      const g = glyphFor(ch);
      if (!g) { cx += 3 * s; continue; }
      const i = this.gIndex.get(g);
      this.ctx.drawImage(at, i * 6, 0, g.w, GLYPH_H, cx, fl(y), g.w * s, GLYPH_H * s);
      cx += (g.w + 1) * s;
    }
  }
  // text(str, x, y, {color, scale, align, shadow, outline})
  text(str, x, y, o = {}) {
    const s = o.scale || 1, color = o.color || '#f4f1e8';
    str = String(str);
    const w = measure(str, s);
    if (o.align === 'center') x = x - fl(w / 2);
    else if (o.align === 'right') x = x - w;
    if (o.outline) {
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) this._run(str, x + dx * (o.ow || 1), y + dy * (o.ow || 1), o.outline, s);
    }
    if (o.shadow) this._run(str, x + s, y + s, o.shadow, s);
    this._run(str, x, y, color, s);
    return w;
  }
  // Wrapped paragraph; returns number of lines. maxChars limits typewriter reveal.
  para(str, x, y, maxW, o = {}) {
    const s = o.scale || 1;
    const lines = wrap(str, maxW, s);
    let left = o.reveal ?? Infinity;
    lines.forEach((ln, i) => {
      if (left <= 0) return;
      const part = ln.slice(0, left);
      left -= ln.length + 1;
      const lx = o.align === 'center' ? x + fl(maxW / 2) : x;
      this.text(part, lx, y + i * (o.lh || LINE_H) * s, { ...o, align: o.align === 'center' ? 'center' : 'left' });
    });
    return lines.length;
  }
}
export { measure, wrap, LINE_H };
export const SILHOUETTE = SIL;
