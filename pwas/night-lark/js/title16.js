// The 16-bit title (art/title16, baked by tools/art16/bake_title.py): Wren on her tower under the moon, her back to us,
// over the same parallax city the rooms use (scene16.js), with the menu in hand-cut letters.
// Draw only: it is given the menu and the chosen row, and never reads input or writes the game.
//
// The only lights are the moon, her lantern and lit windows. Lantern light is baked into the tower and
// thins out; the haze round it is the rooms' lamp halo. Nothing outlines a light, and the chosen row is
// lit like something held up to the lantern, not boxed. All art is 1:1 in view px.
//
// Any view from 480x270 up works: the scene hangs from the foot of the view and from Wren's column.
import { VIEW_W, VIEW_H } from './config.js';
import { PALETTE as P, tintSilhouette } from './art.js';
import { drawText } from './font.js';
import { promptText } from './prompts.js';
import { hasScene16, drawBackdrop16 } from './scene16.js';
import { hasWren16, frameAt } from './wren16.js';
import { drawTitleBalloon } from './balloon.js';

export const TITLE16 = Object.freeze({
  wrenAt: 0.7, // her column, share of the view's width
  moonDx: 7, // px the moon sits off her column
  menuX: 46, menuXTouch: 150, logo: [14, 11], // on touch the menu clears the on-screen D-pad, which would take the taps
  drop: 0.3, // share of a tall view's extra height the logo and menu move down
  sway: 9, swayT: 46, // px, s: the slow camera drift that shows the parallax
  // art column of each layer that goes a set distance from her: [column, px right of her]
  place: Object.freeze({ 'moon-tower.png': [250, 122], 'city-mid.png': [283, -152], 'city-far.png': [76, 0], 'clouds-low.png': [560, 150], 'clouds-high.png': [240, 52] }),
  shadeW: 300, shade: 0.62, // the night behind the menu: px wide, strongest alpha
  footShade: 0.5,
  halo: 0.62, haloFlicker: 0.08,
  embers: 9,
});
export const CREDIT = '© 2026 Superdooperman';
const HINTS = Object.freeze({ key: 'ARROWS: MOVE  {A}: CHOOSE  M: SOUND', pad: 'STICK OR D-PAD: MOVE  A OR START: CHOOSE', touch: 'TAP A ROW, TAP AGAIN: CHOOSE' });
export const TITLE16_STRINGS = Object.freeze([HINTS.pad, HINTS.touch]);
export const titleHint = (dev) => promptText(HINTS[dev] || HINTS.key, dev);

export const hasTitle16 = (sheets) => !!(sheets && sheets.title16 && hasScene16(sheets) && hasWren16(sheets) && sheets['title-logo'] && sheets['title-logo'].img);
/** How far the logo and menu sit below their 480x270 places in a view this tall. */
export const titleTop = (viewH = VIEW_H) => Math.round(Math.max(0, Math.min(viewH, 480) - 270) * TITLE16.drop);
/** Where the menu's words start. touch: the on-screen controls are up. */
export const titleMenuX = (touch) => (touch ? TITLE16.menuXTouch : TITLE16.menuX);
/** Her column in a view this wide. */
export const wrenColumn = (viewW = VIEW_W) => Math.round(viewW * TITLE16.wrenAt);

/** Load the set into sheets.title16, all or nothing. */
export async function loadTitle16(sheets, baseUrl) {
  try {
    const dir = `${baseUrl}title16/`;
    const json = await (await fetch(`${dir}title.json`)).json();
    const load = (f) => new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = () => reject(new Error(f)); im.src = dir + f; });
    const [front, atlas, back] = await Promise.all([json.front.file, json.atlas, ...(json.back ? [json.back.file] : [])].map(load));
    sheets.title16 = { json, front, atlas, back: back ? { ...json.back, img: back } : null };
    return true;
  } catch { return false; }
}

const cell = (ctx, t, id, x, y) => { const c = t.json.cells[id]; if (c) ctx.drawImage(t.atlas, c[0], c[1], c[2], c[3], x, y, c[2], c[3]); return c; };
/** One menu line in the baked letters (10 px tall, 1 px apart). A sign they lack falls back to the 3x5 font. Returns its width. */
export function drawTitleText(ctx, t, text, x, y, lit) {
  let cx = x;
  for (const ch of text.toUpperCase()) {
    if (ch === ' ') { cx += 6; continue; }
    const c = cell(ctx, t, `${lit ? 'lit' : 'dim'}-${ch}`, cx - 1, y - 1);
    if (c) cx += c[2] - 1; else { drawText(ctx, ch, cx, y, lit ? P.LG3 : P.SL5, 2); cx += 8; }
  }
  return cx - 1 - x;
}

/** Small 3x5 text over the scene: a 1 px ink shadow keeps it readable. */
function smallText(ctx, text, x, y, color) { drawText(ctx, text, x + 1, y + 1, P.UI0, 1); drawText(ctx, text, x, y, color, 1); }

/** Night gathered behind the menu and along the foot, stepped and dithered so it has no edge. One canvas per view size. */
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
function shadeFor(t, w, h, reach) {
  if (t.shade && t.shade.width === w && t.shade.height === h && t.reach === reach) return t.shade;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  const id = g.createImageData(w, h); const n = parseInt(P.NV0.slice(1), 16); const steps = 7; const C = TITLE16;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const side = Math.max(0, 1 - x / reach) ** 0.9 * C.shade; const foot = Math.max(0, 1 - (h - y) / 70) * C.footShade;
    const stamp = Math.max(0, 1 - Math.hypot((w - x) / 70, (h - y) / 26)) ** 0.5 * 0.85; // the build stamp's corner
    const k = 1 - (1 - side) * (1 - foot) * (1 - stamp); const q = Math.floor(k * steps + BAYER4[(y & 3) * 4 + (x & 3)]) / steps;
    const i = (y * w + x) * 4; id.data[i] = n >> 16; id.data[i + 1] = (n >> 8) & 255; id.data[i + 2] = n & 255; id.data[i + 3] = Math.round(255 * Math.min(0.9, q));
  }
  g.putImageData(id, 0, 0); t.shade = c; t.reach = reach;
  return c;
}

/** Sparks off the lantern: each on its own loop, a fixed path for a given time. */
function embers(ctx, x, y, time) {
  for (let i = 0; i < TITLE16.embers; i++) {
    const life = 2.6 + (i % 4) * 0.7; const k = (time / life + i * 0.377) % 1; const lap = Math.floor(time / life + i * 0.377);
    const side = ((i * 7 + lap * 5) % 11) - 5;
    ctx.fillStyle = k < 0.35 ? P.LG3 : k < 0.7 ? P.LG2 : P.LG1;
    if (k > 0.85 && (Math.floor(time * 12) + i) % 2) continue; // it gutters out
    ctx.fillRect(Math.round(x + side + Math.sin(k * 5 + i) * 4 * k + 10 * k * k), Math.round(y - 12 - k * 46), 1, 1);
  }
}

/** o: { menu, sel, y0, row, clears, shards, dev, touch, time, still, balloon }. touch: the on-screen controls are up. y0, row: the menu's place at 480x270 (screens.js). */
export function drawTitle16(ctx, o, sheets) {
  const t = sheets.title16; const sc = sheets.scene16; const C = TITLE16; const w = VIEW_W; const h = VIEW_H; const F = t.json.front;
  const time = o.still ? 0 : o.time; const pan = o.still ? 0 : Math.sin((time / C.swayT) * Math.PI * 2) * C.sway; // reduced motion: a still picture
  const col = wrenColumn(w);
  const place = {}; for (const [f, [art, dx]] of Object.entries(C.place)) place[f] = col + dx - art;
  drawBackdrop16(ctx, sc, { level: null }, { x: pan, y: 0 }, time, { w, h, moonX: col + C.moonDx, place });

  // the near roofs, her tower and her lantern, on one layer
  const wx = col - Math.round(pan); const fx = wx - F.feet[0]; const fy = h - F.size[1];
  ctx.drawImage(t.front, fx, fy);
  const lx = fx + F.lamp[0]; const ly = fy + F.lamp[1];
  const flick = o.still ? 0 : C.haloFlicker * Math.sin(time * 7.3) * Math.sin(time * 3.1);
  const halo = (x, y, a) => { ctx.globalAlpha = a; ctx.drawImage(sc.halo, x - (sc.halo.width >> 1), y - (sc.halo.height >> 1)); ctx.globalAlpha = 1; };
  // Wren faces away from us, over the city, her cloak on the wind (wren-back.png); an older set without it shows her idle strip
  const b = t.back; const s = b ? { img: b.img } : sheets['w16-idle']; const f = o.still ? 0 : b ? Math.floor(time * b.fps) % b.frames : frameAt(s.strip, time); const [ox, oy] = b ? b.pivot : s.pivot;
  const wren = b ? (img, dx) => ctx.drawImage(img, f * b.cell[0], 0, b.cell[0], b.cell[1], wx - ox + dx, fy + F.feet[1] - oy, b.cell[0], b.cell[1]) : (img, dx) => { // she looks left, so that strip is flipped
    ctx.save(); ctx.translate(wx + ox + 1 + dx, fy + F.feet[1] - oy - 1); ctx.scale(-1, 1); ctx.drawImage(img, f * s.frameW, 0, s.frameW, s.frameH, 0, 0, s.frameW, s.frameH); ctx.restore();
  };
  const rim = tintSilhouette(s.img, 'LG3'); if (rim) wren(rim, -1); // the lantern on her face and poncho
  wren(s.img, 0);
  halo(lx, ly, C.halo + flick);
  for (const [x, y] of F.windows) halo(fx + x, fy + y, 0.3);
  if (!o.still) embers(ctx, lx, ly, time);

  // words
  const mx = titleMenuX(o.touch);
  ctx.drawImage(shadeFor(t, w, h, C.shadeW + mx - C.menuX), 0, 0);
  const top = titleTop(h); const logo = sheets['title-logo'];
  ctx.drawImage(logo.img, C.logo[0], C.logo[1] + Math.round(top * 0.7));
  o.menu.forEach((m, i) => {
    const y = o.y0 + top + i * o.row + 4; const sel = i === o.sel;
    if (sel) {
      const g = t.json.cells.glow; cell(ctx, t, 'glow', mx - 60, y + 5 - (g[3] >> 1));
      const bob = o.still ? 0 : Math.round(Math.sin(time * 4) * 1.2);
      cell(ctx, t, 'quill', mx - 22 + bob, y);
    }
    drawTitleText(ctx, t, m, mx, y, sel);
  });
  smallText(ctx, `NIGHTS CLEARED: ${o.clears}  SHARDS: ${o.shards || 0}`, 8, h - 22, P.SL5);
  smallText(ctx, titleHint(o.touch && o.dev === 'key' ? 'touch' : o.dev), 8, h - 12, P.SL5);
  if (o.balloon) drawTitleBalloon(ctx, o.balloon, { reducedMotion: o.still, view: { w, h, anchorX: col, lift: 14 } });
  const c = t.json.cells.credit; cell(ctx, t, 'credit', creditX(w, c[2]), h - 13);
}
/** The credit's left edge: centred, but always clear of the hint line on its left and the build stamp on its right. */
export function creditX(w, cw) { return Math.min(w - cw - 36, Math.max(190, Math.round((w - cw) / 2))); }
