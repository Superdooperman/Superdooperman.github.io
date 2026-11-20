// Immediate-mode UI helpers: buttons, menus, dialogue box, panels.
import * as C from './palette.js';
import { W, H, wrap, measure } from './gfx.js';
import { portrait, CHARS } from '../art/chars.js';

// Gold-trimmed button. Friendly UI never uses RD1.
export function drawButton(game, g, id, x, y, w, h, label, o = {}) {
  const hover = game.button(id, x, y, w, h, label);
  const focus = o.focus || hover;
  const dis = o.disabled;
  g.rect(x, y + 1, w, h, C.SIL);
  g.panel(x, y, w, h, dis ? C.NV0 : focus ? C.GD1 : (o.fill || C.NV0), dis ? C.NV1 : focus ? C.GD2 : C.GD1);
  g.text(label, x + Math.floor(w / 2), y + Math.floor((h - 7) / 2), { align: 'center', color: dis ? C.GY1 : focus ? C.SIL : C.WH0, scale: o.scale || 1 });
  if (focus && !dis) { g.text('▶', x - 6, y + Math.floor((h - 7) / 2), { color: C.GD2 }); }
  return hover;
}

// Vertical menu with keyboard + mouse + touch support.
export class Menu {
  constructor(items, o = {}) {
    this.items = items; // {id, label, onSelect, disabled?}
    this.i = Math.max(0, items.findIndex(it => !it.disabled));
    this.o = { w: 120, h: 14, gap: 4, ...o };
  }
  get focused() { return this.items[this.i]; }
  move(d) {
    const n = this.items.length;
    for (let k = 0; k < n; k++) { this.i = (this.i + d + n) % n; if (!this.items[this.i].disabled) break; }
  }
  update(game) {
    const inp = game.input;
    if (inp.hit('up')) { this.move(-1); game.sfx.play('blip'); }
    if (inp.hit('down')) { this.move(1); game.sfx.play('blip'); }
    for (let k = 0; k < this.items.length; k++) {
      const it = this.items[k];
      if (game.clicked(it.id) && !it.disabled) { this.i = k; return this.select(game); }
    }
    if (game.hoverId) { const k = this.items.findIndex(it => it.id === game.hoverId); if (k >= 0 && !this.items[k].disabled) this.i = k; }
    if (inp.hit('act')) return this.select(game);
    return null;
  }
  select(game) {
    const it = this.items[this.i];
    if (!it || it.disabled) return null;
    game.input.consume('act');
    game.sfx.play('select');
    it.onSelect && it.onSelect();
    return it;
  }
  draw(game, g, x, y) {
    const { w, h, gap } = this.o;
    this.items.forEach((it, k) => {
      const label = typeof it.label === 'function' ? it.label() : it.label;
      drawButton(game, g, it.id, x, y + k * (h + gap), w, h, label, { focus: k === this.i, disabled: it.disabled });
    });
  }
  height() { return this.items.length * (this.o.h + this.o.gap) - this.o.gap; }
}

// Dialogue box with portrait slot. Lines: {who, text, mood}
export class Dialogue {
  constructor(game, lines, o = {}) {
    this.game = game; this.lines = lines; this.k = 0; this.chars = 0; this.t = 0;
    this.onDone = o.onDone; this.done = lines.length === 0; this.top = !!o.top;
    this.speed = o.speed || 70;
    if (this.done && this.onDone) queueMicrotask(() => this.onDone());
  }
  get line() { return this.lines[this.k]; }
  advance() {
    const ln = this.line;
    if (!ln) return;
    if (this.chars < ln.text.length) { this.chars = ln.text.length; return; }
    this.k++; this.chars = 0; this.game.sfx.play('blip');
    if (this.line && this.line.sfx) this.game.sfx.play(this.line.sfx);
    if (this.k >= this.lines.length) { this.done = true; this.onDone && this.onDone(); }
  }
  skipAll() { if (this.done) return; this.k = this.lines.length; this.done = true; this.onDone && this.onDone(); }
  update(dt) {
    if (this.done) return;
    this.t += dt;
    const ln = this.line;
    const before = Math.floor(this.chars);
    this.chars = Math.min(ln.text.length, this.chars + dt * this.speed);
    if (Math.floor(this.chars) !== before && Math.floor(this.chars) % 3 === 0) this.game.sfx.play('type');
    const g = this.game;
    if (g.clicked('dlg') || g.input.hit('act')) { g.input.consume('act'); this.advance(); }
  }
  draw(g) {
    if (this.done) return;
    const game = this.game, ln = this.line;
    const bh = 50, by = this.top ? 2 : H - bh - 2, bx = 2, bw = W - 4;
    game.button('dlg', 0, 0, W, H, 'next');
    g.rect(bx, by + 1, bw, bh, C.SIL);
    g.panel(bx, by, bw, bh, C.OL0, C.GD1);
    g.hline(bx + 2, by + 2, bw - 4, C.NV0);
    const ch = CHARS[ln.who];
    let tx = bx + 6;
    if (ch) {
      g.rect(bx + 5, by + 5, 36, 40, C.GD0);
      g.rect(bx + 6, by + 6, 34, 38, [C.OR1, C.PK1, C.PU1, C.TB1][(ln.who.length) % 4]);
      portrait(g, bx + 7, by + 12, ln.who, { mood: ln.mood, talk: this.chars < ln.text.length, t: this.t, sparkle: ln.who === 'rob' && game.save.sparkle });
      g.rect(bx + 6, by + 6, 34, 4, C.GD0);
      tx = bx + 46;
    }
    const name = ln.name || (ch ? ch.name : '');
    if (name) {
      const nw = measure(name) + 8;
      g.rect(tx - 1, by - 5, nw + 2, 11, C.GD1);
      g.rect(tx, by - 4, nw, 9, C.SIL);
      g.text(name, tx + 4, by - 3, { color: ch ? ch.nameC : C.GD2 });
    }
    const maxW = bx + bw - tx - 8;
    g.para(ln.text, tx, by + 9, maxW, { color: C.WH0, reveal: Math.floor(this.chars), lh: 9 });
    if (this.chars >= ln.text.length && Math.floor(this.t * 3) % 2 === 0) g.text('▼', bx + bw - 10, by + bh - 9, { color: C.GD2 });
  }
}

// Centered modal panel with title; returns inner content y.
export function modal(g, w, h, title, o = {}) {
  const x = Math.floor((W - w) / 2), y = o.y ?? Math.floor((H - h) / 2);
  if (o.dim !== false) g.checker(0, 0, W, H, C.SIL);
  g.rect(x, y + 2, w, h, C.SIL);
  g.panel(x, y, w, h, o.fill || C.OL0, C.GD1);
  g.rect(x + 2, y + 2, w - 4, 1, C.GD0);
  if (title) g.text(title, x + Math.floor(w / 2), y + 6, { align: 'center', color: C.GD2, scale: o.titleScale || 1 });
  return { x, y, w, h };
}

export function starRow(g, x, y, n, of = 5, c = C.GD2) {
  for (let i = 0; i < of; i++) g.text(i < n ? '★' : '☆', x + i * 7, y, { color: i < n ? c : C.GY1 });
}

export { wrap };
