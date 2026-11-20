// Props and set pieces, drawn in code from the locked palette.
import * as C from '../engine/palette.js';
import { outlined } from './chars.js';
import { rankLabel, SUITS } from '../logic/cards.js';

export function martini(g, x, y, o = {}) {
  outlined(g, () => {
    g.tri(x - 5, y - 9, x + 5, y - 9, x, y - 4, C.TB3);
    g.rect(x, y - 4, 1, 3, C.TB3); g.rect(x - 2, y - 1, 5, 1, C.TB3);
  });
  if (!g.sil) { g.tri(x - 3, y - 8, x + 3, y - 8, x, y - 5, C.TB2); g.px(x + 1, y - 7, C.CG2); g.line(x + 2, y - 8, x + 4, y - 12, C.GY1); if (o.glint) g.px(x - 3, y - 9, C.WH0); }
}

export function card(g, x, y, rank, suit, o = {}) {
  const w = o.w || 22, h = o.h || 30;
  g.rect(x, y + 1, w, h, C.SIL);
  g.panel(x, y, w, h, o.back ? C.RD0 : C.WH0, C.OL0);
  if (o.back) {
    for (let j = 3; j < h - 3; j += 3) for (let i = 3 + (j % 2); i < w - 3; i += 3) g.px(x + i, y + j, C.RD1);
    g.rect(x + w / 2 - 3, y + h / 2 - 3, 6, 6, C.GD1); g.rect(x + w / 2 - 2, y + h / 2 - 2, 4, 4, C.RD0);
    return;
  }
  const red = suit % 2 === 0;
  const col = red ? C.RD1 : C.SIL;
  const lab = rankLabel(rank);
  g.text(lab, x + 3, y + 3, { color: col });
  g.text(SUITS[suit] === '◆' ? '♥' : SUITS[suit], x + 3, y + 12, { color: col });
  g.text(lab, x + w / 2 + 1, y + h / 2 - 1, { color: col, scale: 2, align: 'center' });
}

export function chips(g, x, y, n, c = C.RD1) {
  for (let i = 0; i < n; i++) { g.rect(x - 4, y - i * 2 - 2, 8, 2, i % 2 ? C.WH0 : c); g.px(x - 4, y - i * 2 - 2, C.OL0); g.px(x + 3, y - i * 2 - 2, C.OL0); }
}

export function pine(g, x, y, s = 1) {
  outlined(g, () => {
    g.rect(x - 1, y - 4 * s, 3, 4 * s, C.HR0);
    g.tri(x - 8 * s, y - 4 * s, x + 8 * s, y - 4 * s, x, y - 14 * s, C.CG0);
    g.tri(x - 6 * s, y - 10 * s, x + 6 * s, y - 10 * s, x, y - 20 * s, C.CG1);
  });
  if (!g.sil) { g.tri(x - 6 * s, y - 10 * s, x - 1, y - 10 * s, x, y - 19 * s, C.CG2); g.rect(x - 4 * s, y - 10 * s, 8 * s, 1, C.WH0); g.px(x, y - 20 * s, C.WH0); }
}

export function rock(g, x, y) {
  outlined(g, () => { g.ellipse(x, y - 5, 8, 5, C.GY1); });
  if (!g.sil) { g.rect(x - 5, y - 9, 6, 2, C.WH0); g.rect(x + 3, y - 5, 4, 4, C.NV1); }
}

export function snowman(g, x, y, t = 0) {
  outlined(g, () => { g.circle(x, y - 5, 5, C.WH0); g.circle(x, y - 13, 4, C.WH0); g.rect(x - 4, y - 19, 8, 2, C.SIL); g.rect(x - 3, y - 22, 6, 3, C.SIL); });
  if (!g.sil) { g.px(x - 2, y - 14, C.SIL); g.px(x + 1, y - 14, C.SIL); g.rect(x, y - 13, 3, 1, C.OR1); g.rect(x - 3, y - 10, 7, 1, C.RD1); g.px(x, y - 6, C.SIL); g.px(x, y - 3, C.SIL); }
}

export function bowler(g, x, y, gold = false, t = 0) {
  const b = gold ? C.GD1 : C.SIL, rim = gold ? C.GD2 : C.GY1;
  outlined(g, () => { g.ellipse(x, y - 4, 5, 4, b); g.rect(x - 8, y - 2, 16, 2, rim); });
  if (!g.sil) { g.rect(x - 4, y - 3, 8, 1, gold ? C.GD0 : C.NV0); if (Math.floor(t * 6) % 2) g.px(x - 3, y - 6, C.WH0); }
}

export function cello(g, x, y) {
  outlined(g, () => { g.ellipse(x, y - 6, 5, 6, C.HR0); g.ellipse(x, y - 15, 4, 4, C.HR0); g.rect(x - 1, y - 23, 2, 5, C.HR0); });
  if (!g.sil) { g.rect(x - 3, y - 9, 6, 1, C.GD1); g.px(x - 2, y - 16, C.SK0); g.px(x, y - 22, C.GD2); }
}

// Top-down car. kind: 'hero' | 'goon' | 'bus' | 'cab' | 'van'
export function carTop(g, x, y, kind = 'hero', o = {}) {
  const spec = {
    hero: { w: 14, h: 24, body: C.GY1, roof: C.NV1, trim: C.WH0 },
    goon: { w: 14, h: 22, body: C.OL0, roof: C.NV0, trim: C.GY1 },
    bus: { w: 16, h: 36, body: C.RD1, roof: C.RD0, trim: C.WH0 },
    cab: { w: 14, h: 22, body: C.SIL, roof: C.OL0, trim: C.GD2 },
    van: { w: 15, h: 28, body: C.WH0, roof: C.GY1, trim: C.TB2 },
  }[kind];
  const { w, h } = spec;
  const lx = Math.floor(x - w / 2), ty = Math.floor(y - h / 2);
  g.push(0, 0);
  if (o.spin) { g.ctx.translate(Math.floor(x), Math.floor(y)); g.ctx.rotate(Math.round(o.spin / (Math.PI / 4)) * (Math.PI / 4)); g.ctx.translate(-Math.floor(x), -Math.floor(y)); }
  outlined(g, () => {
    g.rect(lx, ty + 2, w, h - 4, spec.body); g.rect(lx + 1, ty, w - 2, h, spec.body);
    g.rect(lx - 1, ty + 4, 1, 5, C.SIL); g.rect(lx + w, ty + 4, 1, 5, C.SIL); g.rect(lx - 1, ty + h - 9, 1, 5, C.SIL); g.rect(lx + w, ty + h - 9, 1, 5, C.SIL);
  });
  if (!g.sil) {
    if (kind === 'bus') { g.rect(lx + 2, ty + 3, w - 4, h - 6, spec.roof); for (let i = ty + 5; i < ty + h - 5; i += 5) g.rect(lx + 3, i, w - 6, 2, C.RD2); }
    else {
      g.rect(lx + 2, ty + Math.floor(h * 0.3), w - 4, Math.floor(h * 0.4), spec.roof);
      g.rect(lx + 2, ty + Math.floor(h * 0.25), w - 4, 2, C.TB2); g.rect(lx + 2, ty + Math.floor(h * 0.7), w - 4, 1, C.TB0);
      g.px(lx + 2, ty, C.GD2); g.px(lx + w - 3, ty, C.GD2);
      if (kind === 'hero') { g.rect(lx + 6, ty + 1, 2, h - 2, C.WH0); g.rect(lx + 1, ty + h - 1, 3, 1, C.RD1); g.rect(lx + w - 4, ty + h - 1, 3, 1, C.RD1); }
      if (kind === 'cab') g.rect(lx + 5, ty + Math.floor(h * 0.45), 4, 2, spec.trim);
      if (kind === 'goon') { g.rect(lx + 3, ty + 1, w - 6, 1, C.GY1); }
    }
  }
  g.pop();
}

export function suitcase(g, x, y) {
  outlined(g, () => { g.rect(x - 6, y - 4, 12, 9, C.GD0); g.rect(x - 2, y - 6, 4, 2, C.SIL); });
  if (!g.sil) { g.rect(x - 6, y - 1, 12, 1, C.GD1); g.px(x - 4, y + 2, C.PK1); g.px(x + 3, y - 3, C.TB2); }
}

export function seaweed(g, x, top, w, h, t) {
  for (let i = 0; i < w; i += 4) {
    const sway = Math.round(Math.sin(t * 1.5 + i * 0.7) * 2);
    for (let yy = top; yy < top + h; yy += 2) {
      const k = (yy - top) / h;
      g.rect(x + i + Math.round(sway * (1 - k)), yy, 3, 2, (i / 4) % 2 ? C.CG1 : C.CG0);
    }
    g.px(x + i + 1 + sway, top, C.CG2);
  }
}

export function shell(g, x, y, t) {
  outlined(g, () => { g.tri(x - 6, y, x + 6, y, x, y - 8, C.SK3); g.rect(x - 2, y, 4, 2, C.SK3); });
  if (!g.sil) { g.line(x, y - 7, x - 4, y - 1, C.PK1); g.line(x, y - 7, x, y - 1, C.PK1); g.line(x, y - 7, x + 4, y - 1, C.PK1); if (Math.floor(t * 3) % 3 === 0) g.px(x + 3, y - 5, C.WH0); }
}

export function carSub(g, x, y, t = 0) {
  outlined(g, () => {
    g.rect(x - 16, y - 6, 32, 7, C.WH0); g.rect(x - 9, y - 11, 16, 5, C.WH0);
    g.rect(x - 14, y + 1, 5, 2, C.SIL); g.rect(x + 9, y + 1, 5, 2, C.SIL);
  });
  if (!g.sil) {
    g.rect(x - 8, y - 10, 6, 4, C.TB2); g.rect(x, y - 10, 6, 4, C.TB2); g.rect(x - 16, y - 2, 32, 1, C.GY1);
    g.rect(x + 14, y - 4, 2, 2, C.GD2); g.rect(x - 18, y - 4, 2, 3, C.GY1);
    if (Math.floor(t * 4) % 2) { g.px(x - 21, y - 5, C.TB3); g.px(x - 23, y - 2, C.TB3); }
  }
}

export function boat(g, x, y, o = {}) {
  outlined(g, () => {
    g.tri(x - 18, y - 6, x + 18, y - 6, x + 12, y, C.GY1); g.rect(x - 14, y - 6, 26, 6, C.GY1);
    g.rect(x - 6, y - 12, 12, 6, C.WH0);
  });
  if (!g.sil) { g.rect(x - 14, y - 4, 28, 1, C.RD1); g.rect(x - 4, y - 11, 3, 3, C.TB2); g.rect(x + 2, y - 11, 3, 3, C.TB2); g.rect(x - 1, y - 14, 3, 2, C.GD2); }
}

export function trophyCup(g, x, y) {
  outlined(g, () => {
    g.rect(x - 5, y - 14, 10, 7, C.GY1); g.rect(x - 7, y - 13, 2, 4, C.GY1); g.rect(x + 5, y - 13, 2, 4, C.GY1);
    g.rect(x - 1, y - 7, 2, 4, C.GY1); g.rect(x - 4, y - 3, 8, 3, C.HR0);
  });
  if (!g.sil) { g.rect(x - 4, y - 13, 2, 5, C.WH0); g.rect(x + 2, y - 13, 2, 5, C.NV1); g.rect(x - 1, y - 11, 2, 2, C.TB2); }
}

export function goldStatue(g, x, y, t) {
  outlined(g, () => {
    g.rect(x - 8, y - 4, 16, 4, C.GD0);
    g.circle(x, y - 26, 4, C.GD1); g.rect(x - 3, y - 22, 6, 10, C.GD1); g.rect(x - 3, y - 12, 2, 8, C.GD1); g.rect(x + 1, y - 12, 2, 8, C.GD1);
    g.rect(x + 3, y - 30, 2, 9, C.GD1); g.rect(x - 5, y - 21, 2, 7, C.GD1);
  });
  if (!g.sil) { g.rect(x - 2, y - 28, 2, 3, C.GD2); g.rect(x - 2, y - 21, 2, 8, C.GD2); if (Math.floor(t * 2) % 4 === 0) { g.px(x + 4, y - 32, C.WH0); g.px(x + 3, y - 31, C.WH0); g.px(x + 5, y - 31, C.WH0); } }
}

export function clapper(g, x, y) {
  outlined(g, () => { g.rect(x, y, 16, 11, C.SIL); g.rect(x, y - 4, 16, 3, C.WH0); });
  if (!g.sil) { for (let i = 0; i < 16; i += 4) g.rect(x + i, y - 4, 2, 3, C.SIL); g.rect(x + 2, y + 3, 12, 1, C.GY1); g.rect(x + 2, y + 6, 8, 1, C.GY1); }
}

export function heart(g, x, y, c = C.PK1) { g.text('♥', x, y, { color: c }); }

export function confetti(g, t, seed = 0, area = { x: 0, y: 0, w: 320, h: 180 }) {
  const cols = [C.GD2, C.PK1, C.TB2, C.WH0, C.OR1, C.CG2];
  for (let i = 0; i < 40; i++) {
    const sx = area.x + ((i * 53 + seed * 7) % area.w);
    const sy = area.y + ((i * 29 + Math.floor(t * (30 + (i % 5) * 9))) % area.h);
    g.rect(sx + Math.round(Math.sin(t * 3 + i) * 2), sy, (i % 3) ? 2 : 1, 2, cols[i % cols.length]);
  }
}
