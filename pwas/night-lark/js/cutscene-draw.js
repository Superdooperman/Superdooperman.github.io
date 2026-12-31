// Draws the cutscenes, the night cards and the reveal's stage in 16-bit art (art/cut16, baked by
// tools/art16/bake_cut.py) over the rooms' own skies, cities and water. Draw only: it is given a scene and a time.
//
// Every shot is composed for any view from 480x270 up: from the middle column (X) and the ground line (G, the top of the
// text band). Everything lands on whole px and is drawn 1:1. Light is ordered dither in palette colours, never a
// smooth disc and never outlined. Reduced motion: one still per shot, cuts between them, no flash.
import { VIEW_W, VIEW_H } from './config.js';
import { PALETTE, drawFrame, tintSilhouette } from './art.js';
import { drawText } from './font.js';
import { promptText } from './prompts.js';
import { hasScene16, drawBackdrop16 } from './scene16.js';
import { hasWren16 } from './wren16.js';
import { drawNpc } from './npc16.js';
import { drawTitleText } from './title16.js';
import { SCENES, STILL_AT, shotOf } from './cutscene.js';

let P = PALETTE; // the page's roles, and with the art every role of palette v5 (cut.json colours)
const R = Math.round; const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (k) => { const x = clamp(k); return x * x * (3 - 2 * x); };
const mod = (a, n) => ((a % n) + n) % n;
const hash = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
export const BARS = Object.freeze({ top: 18, foot: 42, card: 92, talk: 56 });

export const hasCut16 = (sheets) => !!(sheets && sheets.cut16 && hasScene16(sheets) && hasWren16(sheets));
/** Load the set into sheets.cut16, all or nothing. */
export async function loadCut16(sheets, baseUrl) {
  try {
    const dir = `${baseUrl}cut16/`; const json = await (await fetch(`${dir}cut.json`)).json();
    const img = await new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = () => reject(new Error(json.atlas)); im.src = dir + json.atlas; });
    P = { ...PALETTE, ...json.colours }; sheets.cut16 = { json, img, sets: {} }; return true;
  } catch { return false; }
}

// ---------------------------------------------------------------- the brushes
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dots = new Map();
/** A fill of `level`/16 dithered px of a colour. */
function dither(ctx, id, level) {
  const n = clamp(R(level), 0, 16); const key = id + n; let c = dots.get(key);
  if (!c) { c = document.createElement('canvas'); c.width = 4; c.height = 4; const g = c.getContext('2d'); g.fillStyle = P[id]; for (let i = 0; i < 16; i++) if (BAYER[i] < n) g.fillRect(i & 3, i >> 2, 1, 1); dots.set(key, c); }
  return ctx.createPattern(c, 'repeat');
}
const hazes = new Map();
function haze(id, r, power) {
  const key = `${id}:${r}:${power}`; let c = hazes.get(key); if (c || r < 1) return c;
  if (hazes.size > 80) hazes.clear(); // a size that animates makes many
  c = document.createElement('canvas'); c.width = r * 2; c.height = r * 2; const g = c.getContext('2d'); const d = g.createImageData(r * 2, r * 2); const v = parseInt(P[id].slice(1), 16);
  for (let y = 0; y < r * 2; y++) for (let x = 0; x < r * 2; x++) {
    const k = 1 - Math.hypot(x + 0.5 - r, y + 0.5 - r) / r; if (k <= 0 || k * k * power * 0.62 < (BAYER[(y & 3) * 4 + (x & 3)] + 0.6) / 16) continue;
    const i = (y * r * 2 + x) * 4; d.data[i] = v >> 16; d.data[i + 1] = (v >> 8) & 255; d.data[i + 2] = v & 255; d.data[i + 3] = 150;
  }
  g.putImageData(d, 0, 0); hazes.set(key, c); return c;
}
/** What a shot draws with. G: ground line. T: under the top bar. X: middle. */
function brushes(ctx, sheets, t, k, still, foot) {
  const w = VIEW_W; const h = VIEW_H; const C = sheets.cut16; const cells = C.json.cells;
  const D = { ctx, sheets, w, h, t, k, still, T: BARS.top, G: h - foot, X: R(w / 2) };
  D.rect = (id, x, y, a, b) => { ctx.fillStyle = P[id]; ctx.fillRect(R(x), R(y), R(a), R(b)); };
  /** Frame f of a cell with its top left at x, y. */
  D.cel = (name, f, x, y, flip = false) => {
    const c = cells[name]; const [sx, sy] = c.at[mod(Math.floor(f), c.at.length)];
    if (!flip) { ctx.drawImage(C.img, sx, sy, c.w, c.h, R(x), R(y), c.w, c.h); return c; }
    ctx.save(); ctx.translate(R(x) + c.w, R(y)); ctx.scale(-1, 1); ctx.drawImage(C.img, sx, sy, c.w, c.h, 0, 0, c.w, c.h); ctx.restore(); return c;
  };
  /** The same, standing on y with its middle at x. */
  D.on = (name, f, x, y, flip) => D.cel(name, f, x - cells[name].w / 2, y - cells[name].h, flip);
  /** A cell tiled across the view, or across x0..x1. off: px it has scrolled. */
  D.tile = (name, off, y, x0 = 0, x1 = w, from = 0) => {
    const c = cells[name]; const [sx, sy] = c.at[0]; let x = x0; let u = mod(R(off) + x0, c.w);
    while (x < x1) { const n = Math.min(c.w - u, x1 - x); ctx.drawImage(C.img, sx + u, sy + from, n, c.h - from, x, R(y) + from, n, c.h - from); x += n; u = 0; }
  };
  D.dots = (id, level, x, y, a, b) => { if (level < 1) return; ctx.fillStyle = dither(ctx, id, level); ctx.fillRect(R(x), R(y), R(a), R(b)); };
  /** A shape of light: [[x, y], ...] filled row by row, so its sides are hard px. */
  D.shape = (id, level, pts) => {
    if (level < 1) return; ctx.fillStyle = dither(ctx, id, level); const ys = pts.map((p) => p[1]);
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < Math.min(h, Math.max(...ys)); y++) {
      let a = Infinity; let b = -Infinity;
      for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i]; const [x1, y1] = pts[(i + 1) % pts.length]; if ((y0 <= y + 0.5) === (y1 <= y + 0.5)) continue; const x = x0 + ((y + 0.5 - y0) / (y1 - y0)) * (x1 - x0); a = Math.min(a, x); b = Math.max(b, x); }
      a = Math.max(0, R(a)); b = Math.min(w, R(b)); if (b > a) ctx.fillRect(a, y, b - a, 1);
    }
  };
  /** Light falling from (x, y): three nested shapes, thinning outward. top, foot: half widths. to: where it lands. */
  D.beam = (id, x, y, to, top, foot2, power = 1, lean = 0) => { for (const [q, l] of [[1, 2.2], [0.72, 3], [0.42, 4]]) D.shape(id, l * power, [[x - top * q, y], [x + top * q, y], [x + lean + foot2 * q, to], [x + lean - foot2 * q, to]]); };
  D.halo = (kind, x, y, a) => { const im = sheets.scene16[kind === 'cold' ? 'haloCold' : 'halo']; ctx.globalAlpha = clamp(a); ctx.drawImage(im, R(x) - (im.width >> 1), R(y) - (im.height >> 1)); ctx.globalAlpha = 1; };
  /** Haze round a light: dither that thins evenly to nothing, so it has no edge. */
  D.glow = (id, x, y, r, power = 1) => { const im = haze(id, R(r), R(power * 5) / 5); if (im) ctx.drawImage(im, R(x) - R(r), R(y) - R(r)); };
  /** A stepped line of px, size thick. */
  D.line = (ids, x0, y0, x1, y1, size = 1) => { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= n; i++) { ctx.fillStyle = P[ids[Math.floor(i / 2) % ids.length]]; ctx.fillRect(R(x0 + ((x1 - x0) * i) / n), R(y0 + ((y1 - y0) * i) / n), size, size); } };
  /** Sky, water and city. set: 'scene16' or 'docks16'. o: { cam, moonX, look, lift, place }. */
  D.back = (set, o = {}) => {
    const sc = skies(C, sheets[set] || sheets.scene16, set, o.look || '');
    drawBackdrop16(ctx, sc, { level: null }, { x: o.cam || 0, y: 0 }, still ? 0 : t, { w, h: h - (o.lift || 0), moonX: o.moonX ?? w * 0.72, place: o.place });
  };
  D.mist = (y, a, speed = 1) => { const im = sheets.scene16.mist; ctx.globalAlpha = clamp(a); for (let x = -mod(R(t * 9 * speed), im.width); x < w; x += im.width) ctx.drawImage(im, x, R(y)); ctx.globalAlpha = 1; };
  /** One of her play strips, feet (or hand) at x, y. */
  D.wren = (strip, f, x, y, face = 1) => { const s = sheets[`w16-${strip}`]; drawFrame(ctx, s, mod(Math.floor(f), s.frames), R(x), R(y), face); };
  D.npc = (who, x, y, o = {}) => drawNpc(ctx, sheets, who, R(x), R(y), { time: t, still, ...o });
  D.guard = (f, x, y, face = 1) => { const s = sheets['guard-watchman-v2'] || sheets['guard-watchman']; if (!s || !s.img) return; const rim = tintSilhouette(s.img, 'SL5'); if (rim) { drawFrame(ctx, s, f, R(x) - 1, R(y), face, rim); drawFrame(ctx, s, f, R(x), R(y) - 1, face, rim); } drawFrame(ctx, s, f, R(x), R(y), face); };
  return D;
}

/** A set's layers as a shot wants them, recoloured once and kept. Looks: 'open' no near masts; 'far' sky and far city only;
 *  'dark' the Company's lamps out ('calm': and no near masts); 'home' the same with every one of those windows lit amber by the people behind it. */
function skies(C, sc, set, look) {
  const key = `${set}:${look}`; if (!look) return sc; if (C.sets[key]) return C.sets[key];
  const out = look === 'dark' || look === 'calm' || look === 'home'; const to = {}; const hex = (id) => parseInt(P[id].slice(1), 16);
  const glass = ['SL4', 'SL5', 'SL6', 'SW0', 'SW1', 'SW2']; const home = ['LG5', 'LG1', 'LG2', 'LG3', 'LG3', 'LG4'];
  if (set === 'docks16') glass.forEach((id, i) => { to[hex(id)] = hex(look === 'home' ? home[i] : i < 3 ? 'HG1' : 'HG0'); });
  const paint = (l) => {
    if (!out || !/city|moon-tower/.test(l.file)) return l;
    const c = document.createElement('canvas'); c.width = l.img.width; c.height = l.img.height; const g = c.getContext('2d'); g.drawImage(l.img, 0, 0);
    const near = l.file === 'moon-tower.png'; const W = c.width; const d = g.getImageData(0, 0, W, c.height); const px = d.data; const put = (i, v) => { px[i] = v >> 16; px[i + 1] = (v >> 8) & 255; px[i + 2] = v & 255; };
    for (let i = 0; i < px.length; i += 4) {
      if (!px[i + 3]) continue; const v = to[(px[i] << 16) | (px[i + 1] << 8) | px[i + 2]]; const x = (i / 4) % W; const y = (i / 4 / W) | 0;
      if (v !== undefined && !(near && x > 215 && x < 290)) put(i, near && y < 236 ? hex('HG0') : v); // the masts' own lamps stay out, the old stone light keeps its colours
    }
    if (look === 'home') for (let n = 0; n < 420; n++) { // and small ones everywhere, that nobody dared to show
      const x = 2 + Math.floor(hash(n) * (W - 6)); const y = 190 + Math.floor(hash(n + 800) * 125); const at = (a, b) => ((y + b) * W + x + a) * 4; if (near && x > 210 && x < 295) continue;
      if ([[-2, -3], [3, -3], [-2, 4], [3, 4], [0, 0]].every(([a, b]) => y + b < c.height && px[at(a, b) + 3])) for (const [a, b, id] of [[0, 0, 'LG2'], [1, 0, 'LG3'], [0, 1, 'LG6'], [1, 1, 'LG2']]) put(at(a, b), hex(id));
    }
    g.putImageData(d, 0, 0); return { ...l, img: c };
  };
  const keep = (l) => (look === 'open' || look === 'calm' ? l.file !== 'moon-tower.png' : look === 'far' ? !/moon-tower|city-mid/.test(l.file) : true);
  C.sets[key] = { ...sc, json: look === 'home' || look === 'dark' ? { ...sc.json, fog: 1.1 } : sc.json, layers: sc.layers.filter(keep).map(paint) };
  return C.sets[key];
}

// ---------------------------------------------------------------- pieces several shots share
/** The street under a Moon Tower. n: bricks, 0 open to 4 shut. mode(x): the street's light at a column. */
function towerStreet(D, n, runs, power) {
  const { ctx, X, G } = D; const road = G - 38; const top = road - 138;
  D.back('scene16', { look: 'far', moonX: X + 150, cam: 40 });
  for (const [mode, a, b] of runs) for (const [x0, x1, from] of [[0, X - 82, 0], [X + 82, D.w, 0], [X - 82, X + 82, 138]]) { const p = Math.max(a, x0); const q = Math.min(b, x1); if (q > p) D.tile(`street-${mode}`, 90, top, p, q, from); }
  if (n < 4) D.glow('MN1', X, road - 66, 78, power * (1 - n * 0.24));
  D.on('crown', n, X, road + 2);
  if (n < 4) { const s = power * (1 - n * 0.22); D.beam('MN1', X, road - 22, G, 24, 96, s); D.beam('MN0', X, road - 96, road - 18, 22, 27, s * 0.6); ctx.globalAlpha = 1; }
}
/** The harbor wall with water under it, and the Big Cold (or the first tower, awake) standing on it. */
const lightFoot = (D, y) => Math.max(y + 3, D.T + 226); // the light is taller than a small view: its foot goes down behind the wall
function wall(D, light, tx, o = {}) {
  D.back('docks16', { look: o.look || 'open', cam: o.cam ?? 60, moonX: o.moonX ?? D.X - 40, lift: 20 });
  const y = D.G - 30; if (tx != null) D.on(light, o.f || 0, tx, lightFoot(D, y)); D.tile(o.mole || 'mole-cold', 0, y); return y;
}
/** Open water: rows of glints, brighter under the moon. y0: the horizon. */
function sea(D, y0, moonX, silver = 1) {
  const { ctx, t, still, w } = D; const H = D.h - y0; const step = still ? 0 : Math.floor(t * 4);
  for (let j = 0; j < H; j++) { ctx.fillStyle = P[['HN1', 'HG0', 'HN2', 'HG1'][(j >> 2) % 4]]; ctx.fillRect(0, y0 + j, w, 1); }
  for (let i = 0; i < 420; i++) {
    const v = hash(i); const y = y0 + 2 + R(v * v * (H - 4)); const x = hash(i + 500) * w; const near = Math.abs(x - moonX) / (26 + (y - y0) * 0.9);
    if ((i + step) % 4 === 0) continue; const len = 2 + R((y - y0) / 9 + hash(i + 900) * 4);
    ctx.fillStyle = P[near < 1 && silver ? (near < 0.45 ? 'MN3' : 'MN0') : i % 5 ? 'HG1' : 'HM3']; ctx.fillRect(R(x + (((i + step) % 4) - 1.5)), y, len, 1);
  }
}
/** Gloamport from above. lit: spokes gone silver. blink: 0..1, the next one. */
const SPOKES = [-150, -112, -68, -28, 28, 66, 114, 152];
function city(D, lit, blink) {
  const { X } = D; const cy = R((D.T + D.G) / 2); D.rect('NV0', 0, 0, D.w, D.h); D.glow('NV2', X, cy, 230, 1); D.on('map', 0, X, cy + 105);
  SPOKES.forEach((a, i) => {
    const q = (a * Math.PI) / 180; const x = X + 142 * Math.cos(q); const y = cy + 84 * Math.sin(q); const silver = lit.includes(i); const next = i === 3 && blink;
    const [glow, line, head] = silver ? ['MN0', 'MN1', 'MN3'] : next ? ['SL3', 'SL4', 'SL5'] : ['SB1', 'SW0', 'SW2'];
    D.line([glow, line], X, cy, x, y, silver ? 2 : 1); D.glow(glow, x, y, silver ? 26 : 17, silver ? 2.2 : 1.6); D.rect(line, x - 2, y - 8, 4, 11); D.rect(head, x - 1, y - 7, 2, 4); D.rect(line, x - 3, y + 2, 6, 2);
  });
  D.on(blink ? 'hub-silver' : 'hub-cold', 0, X, cy + 15);
}

// ---------------------------------------------------------------- the shots
export const SHOTS = {
  // ---- they sold us the night
  river(D) {
    const cam = 20 + D.t * 34; D.back('scene16', { look: 'open', cam, moonX: D.w * 0.3 });
    for (let i = 0; i < 8; i++) { const x = mod(i * 126 + 40 - cam * 0.34, 1008) - 60; const y = D.G - 24 + [0, 14, -8, 10, 4, 18, -4, 12][i]; D.glow('MN1', x, y - 118, 26, 1.5 + (D.still ? 0 : 0.4 * Math.sin(D.t * 2 + i))); D.on('tower-small', 0, x, y); }
    D.mist(D.G - 82, 0.7); D.tile('street-warm', cam * 0.8, D.G - 88);
  },
  crown(D) {
    const pulse = 1 + (D.still ? 0 : 0.22 * Math.sin(D.t * 2.6)); towerStreet(D, 0, [['warm', 0, D.w]], pulse);
    D.on('cat', D.t * 9, D.X - 150 + D.t * 62, D.G - 8);
  },
  bricks(D) { const n = Math.min(4, 1 + Math.floor(D.t / 0.9)); towerStreet(D, n, [[n < 4 ? 'warm' : 'dark', 0, D.w]], 1); },
  floods(D) {
    const n = 5; const gap = D.w / n; const on = clamp(Math.floor((D.t - 0.6) / 0.6) + 1, 0, n); const edge = R(gap * on);
    towerStreet(D, 4, [['cold', 0, edge], ['dark', edge, D.w]], 0);
    for (let i = 0; i < n; i++) { const x = gap * (i + 0.5); const y = D.G - 14 + (i % 2) * 4; if (i < on) { D.halo('cold', x, y - 128, 1); D.beam('SW1', x, y - 112, D.G, 26, 74, 1.5); } D.on('flood', i < on ? 1 : 0, x, y); }
    if (on === n) D.dots('SW0', 1.6, 0, 0, D.w, D.h);
    const since = D.t - 0.6 - (on - 1) * 0.6; if (!D.still && on && since < 0.07) { D.ctx.globalAlpha = 0.22; D.rect('SW1', 0, 0, D.w, D.h); D.ctx.globalAlpha = 1; }
  },
  taking(D) {
    const { X, G } = D; D.rect('TB0', 0, 0, D.w, D.h); for (let y = 0; y < G; y += 14) D.dots('TB1', 7 - Math.abs(y - G * 0.5) / 26, 0, y, D.w, 13);
    const y = G - 176; D.cel('sill', 0, X - 130, y); D.rect('TB1', X - 110, 0, 220, Math.max(0, y)); const sill = y + 150;
    const out = ease((D.t - 1.9) / 0.9); const reach = ease((D.t - 0.5) / 0.9) - out; const hx = X + 230 - reach * 214 + out * 40; const held = D.t > 1.5; const bx = held ? Math.max(X - 34, hx - 22) : X - 34;
    D.shape('SW0', 2.4, [[X - 96, y], [X + 96, y], [X + 10, D.h], [X - 220, D.h]]);
    if (!held || out < 1) D.cel('musicbox', 0, bx, sill - 54 - (held ? 5 : 0)); else D.rect('TB1', X - 26, sill - 1, 48, 2);
    D.cel('hand', held ? 1 : 0, hx, sill - 74 - (held ? 5 : 0));
    const l = ease((D.t - 2.4) / 0.6); if (l > 0) D.cel('ledger', D.t > 3.5 ? 2 : D.t > 3.2 ? 1 : 0, X - 190 + l * 8, D.h - l * (D.h - G + 82));
  },
  perch(D) {
    const { X, G } = D; D.back('scene16', { look: 'open', cam: 30 + D.t * 3, moonX: X + 46 }); const y = G - 66;
    D.halo('cold', X - 150, G - 108, 0.8); D.on('tower-small', 1, X - 168, G + 14); D.on('flood', 1, X - 128, G + 34); D.mist(G - 60, 0.8);
    D.cel('gargoyle', 0, X - 78, y - 26); D.tile('parapet', 0, y, X + 131, D.w); D.dots('NV0', 5, 0, G - 30, D.w, 30);
    D.cel('crouch', D.still ? 0 : D.t * 3, X + 16 - 66, y - 104);
  },
  line(D) {
    D.back('scene16', { look: 'far', cam: 200 + D.t * 90, moonX: D.w * 0.62 }); const k = D.still ? 1 : clamp((D.t - 0.1) / 0.5); const y = (x) => D.h * 0.62 - x * 0.24 + (k < 1 || D.still ? 0 : Math.sin(x * 0.045) * 5 * Math.exp(-(D.t - 0.6) * 3) * Math.cos(D.t * 38));
    const x1 = k * (D.w - 60); for (let x = 0; x < x1; x++) { const q = R(y(x)); D.rect('WK0', x, q - 1, 1, 6); D.rect(['WH2', 'WH2', 'WH1', 'WH1', 'WH0'][mod(x, 5)], x, q, 1, 2); D.rect(['WH1', 'WH0', 'WH0', 'WH1', 'WH2'][mod(x, 5)], x, q + 2, 1, 2); }
    D.cel('hook', 0, x1 - 4, y(x1) - 11);
  },
  swing(D) {
    const { X } = D; const cy = R((D.T + D.G) / 2); D.back('scene16', { look: 'far', cam: 300, moonX: -200 }); D.glow('MN0', X, cy, 150, 1.6); D.on('bigmoon', 0, X, cy + 108);
    const k = ease(D.t / 2.5); const a = ((-66 + 132 * k) * Math.PI) / 180; const L = 210; const ay = cy - 196; const hx = X + L * Math.sin(a); const hy = ay + L * Math.cos(a);
    if (D.t < 2.5) { D.line(['WH1', 'WH2'], X, Math.min(ay, 0), hx, hy); D.wren('swing', R((a * 18) / Math.PI + 7), hx, hy); }
    const logo = D.sheets['title-logo']; if (D.t > 2.5 && logo?.img) { D.dots('NV0', 9, 0, 0, D.w, D.h); D.ctx.drawImage(logo.img, X - 117, cy - 48); }
  },
  // ---- the view from up there
  roof(D) {
    const { X, G } = D; D.back('scene16', { cam: 120 + D.t * 4, moonX: X + 110 }); const y = G - 46; D.tile('parapet', 0, y); D.halo('warm', X - 16, y - 12, 0.5);
    D.cel('sit', D.still ? 0 : D.t * 2.6, X - 60, y - 57);
    if (!D.still) for (let i = 0; i < 6; i++) { const q = mod(D.t * 0.45 + i / 6, 1); D.rect(q < 0.6 ? 'LG3' : 'LG2', X - 6 + i * 3 + Math.sin(q * 7 + i) * 6, y - 22 - q * 60, i % 2 ? 1 : 2, 2); }
  },
  look(D) {
    const k = ease(D.t / D.len); D.back('docks16', { cam: k * 420, moonX: D.w * 0.2 - k * 60 });
    D.dots('SW0', 1 + k * 2.2, 0, 0, D.w, D.h); D.dots('SW1', k * 2, 0, D.G - 150 * k, D.w, 150 * k);
  },
  chained(D) {
    const { X, G } = D; D.back('docks16', { look: 'open', cam: 150, moonX: -200, lift: 26 }); const y = G - 34; const bob = D.still ? 0 : R(Math.sin(D.t * 1.4)); D.cel('ferry', 0, X - 172, y - 84 + bob); D.tile('mole-cold', 0, y);
    const lx = X + 96; D.rect('GD0', lx - 1, 0, 2, D.T + 14); D.cel('cranelamp', 0, lx - 32, D.T + 10); D.beam('SW1', lx, D.T + 38, G, 22, 104, 1.6); D.halo('cold', lx, D.T + 40, 0.9);
    D.on('bollard', 0, X + 98, y + 4); D.cel('odellsit', D.still ? 0 : D.t * 1.3, X + 80, y - 58, false);
    const [ax, ay, bx, by] = [X + 66, y - 14 + bob, X + 90, y - 22]; for (let i = 0; i <= 14; i++) { const q = i / 14; const sag = Math.sin(q * Math.PI) * (15 + (D.still ? 0 : Math.sin(D.t * 2.2) * 3)); D.rect(i % 2 ? 'GD3' : 'MT1', ax + (bx - ax) * q - 1, ay + (by - ay) * q + sag, i % 2 ? 3 : 2, i % 2 ? 2 : 3); }
  },
  bigcold(D) {
    const { X } = D; const tx = X + 110; const y = wall(D, 'bigcold', tx, { f: 0 }); const ly = lightFoot(D, y) - 169; const a = (-0.95 + ease(D.t / 4.2) * 1.5); D.halo('cold', tx, ly, 1);
    for (const [q, l] of [[0.17, 2.4], [0.11, 3], [0.05, 4]]) D.shape('SW1', l, [[tx - 24, ly - 8], [tx - 24, ly + 8], [tx - 24 - 700 * Math.cos(a - q), ly + 700 * Math.sin(a - q)], [tx - 24 - 700 * Math.cos(a + q), ly + 700 * Math.sin(a + q)]]);
    D.on('gaslighter', D.still ? 0 : D.t * 3, X - 14, y + 1);
  },
  hood(D) { const f = D.still ? 0 : D.t < 0.9 ? 2 : D.t < 1.15 ? 1 : 0; close(D, f, true); },
  drop(D) {
    const { X, G } = D;
    if (D.t < 1.5) { D.back('scene16', { cam: 140, moonX: X + 100 }); const y = D.T + 96; D.tile('parapet', 0, y, 0, X - 30); for (let q = y + 90; q < D.h; q += 90) D.tile('parapet', 0, q - 9, 0, X - 30, 9); const q = Math.max(0, D.t - 0.35); if (q <= 0) D.wren('idle', 0, X - 44, y + 1, -1); else D.wren(q < 0.5 ? 'fall' : 'dive', D.t * 14, X - 40 + q * 74, y + 330 * q * q, -1); return; }
    D.back('docks16', { cam: 200 + D.t * 8, moonX: X - 190 }); D.dots('NV0', 8, 0, 0, D.w, D.h); D.mist(G - 60, 1); title(D, 'ZONE 2', 'THE COLDWATER DOCKS');
  },
  // ---- the first lamp
  unbrick(D) {
    const { X } = D; const n = clamp(4 - Math.floor((D.t + 0.7) / 0.9), 0, 4); const y = D.G - 26; D.back('docks16', { look: 'open', cam: 40, moonX: X + 170, lift: 20 });
    if (n < 4) D.glow('MN1', X, y - 58, 60 + (4 - n) * 34, 0.8 + (4 - n) * 0.45); D.on('crown', n, X, y + 4); D.tile(n < 2 ? 'mole-silver' : 'mole-night', 0, y); if (n < 3) D.beam('MN1', X, y - 24, D.G, 26, 80 + (3 - n) * 40, 1.5 - n * 0.3);
    if (!D.still) for (let i = 0; i < 22; i++) { const at = 0.2 + Math.floor(i / 6) * 0.9; const q = D.t - at - hash(i) * 0.15; if (q < 0) continue; const bx = X + (hash(i + 40) - 0.5) * 46 + (hash(i + 60) - 0.5) * 110 * q; const by = y - 40 - Math.floor(i / 6) * 20 - 60 * q * hash(i + 80) + 240 * q * q; if (by < D.h) D.cel('brick', q * 12 + i, bx, by); }
  },
  dies(D) {
    const seq = [[0.3, 0], [0.42, 1], [0.8, 0], [0.92, 1], [1.05, 0], [1.2, 1], [2, 2], [2.6, 3], [9, 4]]; const f = D.still ? 4 : seq.find(([at]) => D.t < at)[1]; const tx = D.X; const y = wall(D, 'bigcold', null, { mole: f < 2 ? 'mole-cold' : 'mole-night', look: f < 2 ? 'open' : 'calm', moonX: D.X + 150, cam: 520 });
    const ft = lightFoot(D, y); if (f === 0) { D.halo('cold', tx, ft - 169, 1); D.beam('SW1', tx, ft - 153, D.G, 40, 190, 1.7); } if (f === 2) D.halo('warm', tx, ft - 169, 1); D.on('bigcold', f, tx, ft); D.tile(f < 2 ? 'mole-cold' : 'mole-night', 0, y);
  },
  dark(D) {
    const { ctx, w, h, t } = D; const cam = 330 - ease(t / D.len) * 260; const o = { cam, moonX: w * 0.66, lift: 10 }; D.back('docks16', { ...o, look: 'dark' });
    const on = D.still ? 1 : clamp((t - 0.6) / 3); const step = 22; // window by window, all along the water
    ctx.save(); ctx.beginPath(); for (let i = 0; i * step < w; i++) for (let j = 0; j * step < h; j++) if (hash(i * 31 + j * 7) < on) ctx.rect(i * step, j * step, step, step); ctx.clip(); D.back('docks16', { ...o, look: 'home' }); ctx.restore();
    for (let i = 0; i < 26; i++) { const tw = D.still ? 0 : Math.sin(t * 3 + i * 1.7); D.rect(tw > 0.3 ? 'MN1' : 'SL5', hash(i) * w, D.T + 4 + hash(i + 70) * (D.G * 0.42), 1, 1); if (tw > 0.8) { D.rect('SL4', hash(i) * w - 1, D.T + 4 + hash(i + 70) * (D.G * 0.42), 3, 1); } }
  },
  wall(D) { const y = duel(D); D.wren('idle', D.still ? 0 : D.t * 6, D.X - 84, y + 1, 1); D.on('gaslighter', D.still ? 0 : D.t * 3, D.X + 72, y + 1); },
  close(D) { const f = D.still ? 2 : D.t < 0.8 ? 2 : D.t < 0.95 ? 4 : D.t < 2.2 ? 2 : D.t < 3.2 ? 3 : D.t < 3.35 ? 4 : 2; close(D, f, true); },
  goes(D) {
    const y = duel(D); const { X, t } = D; const q = D.still ? 1.6 : Math.max(0, t - 2); D.wren('idle', D.still ? 0 : t * 6, X - 84, y + 1, 1);
    if (t > 1.1 || D.still) D.on('lamp-out', 0, X + 58, y + 1);
    if (!D.still && t < 1.7) D.on('gaslighter', t < 0.4 ? 0 : t < 1.3 ? 4 : 5, X + 72, y + 1); else D.on('gaslighter-walk', q * 7, X + 76 + q * 34, y + 1);
    for (let i = 0; i < 4; i++) { D.ctx.save(); D.ctx.beginPath(); D.ctx.rect(X + 96 + i * 26, 0, D.w, D.h); D.ctx.clip(); D.mist(y - 40 - i * 7, 0.9, 1 + i * 0.4); D.mist(y - 22, 0.9, -1); D.ctx.restore(); }
  },
  herring(D) {
    const y0 = D.G - 104; D.back('docks16', { look: 'home', cam: 90, moonX: D.w * 0.55, lift: D.h - y0 - 4 }); sea(D, y0, D.w * 0.55);
    for (let i = 0; i < 9; i++) { const life = 1.1 + hash(i) * 0.5; const q = D.still ? 0.5 : mod(D.t / life + hash(i + 9), 1); const lap = D.still ? 0 : Math.floor(D.t / life + hash(i + 9)); const x = D.w * (0.2 + 0.68 * hash(i * 3 + lap * 17)); const y = y0 + 28 + hash(i + 30) * 70; D.cel('herring', q * 4, x + q * 26, y - Math.sin(q * Math.PI) * 26 - 8, false); if (q < 0.12 || q > 0.88) { D.rect('MN3', x + q * 26 + 4, y + 2, 14, 1); D.rect('MN0', x + q * 26 + 1, y + 4, 20, 1); } }
    D.mist(y0 - 26, 1, 1.4); D.mist(y0 + 6, 0.8, -1); D.mist(D.G - 40, 0.6 * D.k, 2);
  },
  sails(D) {
    const y0 = D.G - 78; const { t } = D; D.back('docks16', { look: 'home', cam: 120 + t * 16, moonX: D.w * 0.6, lift: D.h - y0 - 4 }); sea(D, y0, D.w * 0.6);
    const bob = D.still ? 0 : R(Math.sin(t * 1.6) * 1.5); const x = D.X - 170 + t * 17; const y = y0 - 62 + bob; const S = D.sheets.npc16; const kx = x - 34 + Math.sin(t * 1.3) * 7; const ky = Math.max(D.T + 4, y - 42) + Math.sin(t * 1.9) * 4;
    D.line(['PX2'], kx + 15, ky + 27, x + 32, y + 42); D.cel('kite', D.still ? 0 : t * 5, kx, ky); D.npc('ada', x + 20, y + 74, { face: -1 }); D.cel('ferry', 0, x, y);
    if (S) { const J = S.json; D.ctx.drawImage(S.img, 0, J.rows.odell * J.frameH, J.frameW, 14, R(x + 156), R(y + 31), J.frameW, 14); D.rect('TB1', x + 184, y + 31, 4, 16); D.rect('TB3', x + 169, y + 33, 2, 12); }
    for (let i = 0; i < 16; i++) { const q = (i * 17 + (D.still ? 0 : Math.floor(t * 6)) * 3) % 250; D.rect(i % 3 ? 'MN0' : 'MN3', x + q, y + 103 + (i % 3) * 3, 7 + (i % 4) * 3, 1); } D.dots('HN1', 9, x + 10, y + 102, 224, 5); D.mist(y0 - 20, 0.7, 1);
  },
  map(D) { city(D, [0, 4], !D.still && D.t > 1.4 && D.t < 2.1); },
  // ---- the night cards: one still, one moving thing
  neighbors(D) {
    const { X, G } = D; D.back('scene16', { look: 'open', cam: 60, moonX: X + 170 }); const y = G - 24; D.on('crown', 4, X - 14, y + 8); D.tile('parapet', 0, y);
    ['pell', 'peck', 'ada', 'tock', 'odell'].forEach((who, i) => D.npc(who, X - 112 + i * 54 + (i > 1 ? 14 : 0), y + 1, { still: true, face: i > 2 ? -1 : 1 }));
    const f = D.still ? 0 : Math.sin(D.t * 7) * Math.sin(D.t * 3.1); const lx = X - 90; D.rect('GD1', lx - 4, y - 15, 8, 2); D.rect('LG1', lx - 3, y - 13, 6, 10); D.rect('LG3', lx - 2, y - 12, 4, 8); D.rect('LG4', lx - 1, y - 10 - R(f), 2, 5); D.rect('GD1', lx - 4, y - 3, 8, 3); D.halo('warm', lx, y - 9, 0.8 + f * 0.14);
  },
  stair(D) {
    const x0 = D.X - 210; const y0 = D.G - 200; D.rect('NV1', 0, 0, D.w, D.h); D.cel('stair', 0, x0, y0); D.tile('stair', 0, y0, 0, Math.max(0, x0)); if (x0 + 420 < D.w) D.tile('stair', -x0 + 390, y0, x0 + 420, Math.min(D.w, x0 + 450)); if (x0 + 450 < D.w) D.rect('NV0', x0 + 450, 0, D.w, D.h);
    const back = D.sheets.title16?.back; const s = D.still ? 0 : Math.sin(D.t * 0.9) * 9; const j = D.still ? 0 : Math.floor(D.t * 7);
    if (back) { const [cw, ch] = back.cell; const sil = tintSilhouette(back.img, 'NV0'); if (sil) { D.ctx.globalAlpha = 0.82; D.ctx.drawImage(sil, (j % back.frames) * cw, 0, cw, ch, R(x0 + 128 + s), D.T - 6, cw * 2, ch * 2); D.ctx.globalAlpha = 1; } }
    D.guard(6, x0 + 420 - 8 * 26 + 14, y0 + 40 + 7 * 12 + 1); D.dots('NV0', 6, 0, 0, D.w, 40);
  },
  bell(D) {
    const { X } = D; D.back('scene16', { cam: 200, moonX: X + 10 }); for (const x of [X - 128, X + 98]) { D.tile('parapet', 0, D.G - 90, x, x + 30); D.tile('parapet', 0, D.G - 171, x, x + 30, 9); D.tile('parapet', 0, D.G - 252, x, x + 30, 9); } D.rect('TB1', X - 128, D.T + 2, 256, 10); D.rect('TB3', X - 128, D.T + 2, 256, 1); D.tile('parapet', 0, D.G - 12, X - 128, X + 128);
    D.cel('bell', 0, X - 65, D.T + 4); const a = D.still ? 0 : D.t; D.cel('moth', D.still ? 0 : a * 11, X + 66 * Math.cos(a * 0.9) - 6, D.G - 50 + 20 * Math.sin(a * 1.7));
  },
  logbook(D) {
    const { X, G } = D; D.rect('TB0', 0, 0, D.w, D.h); for (let y = 0; y < D.h; y += 22) { D.dots('TB1', 9, 0, y, D.w, 21); D.rect('NV0', 0, y + 21, D.w, 1); } const y = R((D.T + G) / 2) - 40;
    for (const q of [150, 100, 60]) D.glow('LG0', X + 150, y + 20, q, 1.5); D.halo('warm', X + 150, y + 14, 0.9); D.dots('NV0', 6, X - 116, y + 98, 236, 6); D.cel('logbook', D.still ? 0 : [0, 0, 1, 2, 3, 0][Math.floor(D.t * 2.4) % 6], X - 120, y); D.rect('PX3', X + 146, y + 16, 8, 26); D.rect('UI4', X + 146, y + 16, 3, 26); D.rect('GD2', X + 140, y + 40, 20, 4); D.rect('LG3', X + 148, y + 8, 4, 8); D.rect('LG4', X + 149, y + 10, 2, 5);
  },
  chimney(D) { const { X, G } = D; D.back('scene16', { cam: 260 + D.t * 2, moonX: X + 60 }); D.cel('chimney', 0, X - 30, G - 96); D.cel('chimney', 0, X - 170, G - 52); D.cel('chimney', 0, X + 130, G - 38); D.npc('ada', X - 2, G - 89); if (!D.still) for (let i = 0; i < 7; i++) { const q = mod(D.t * 0.5 + i / 7, 1); D.dots('SL5', 10 * (1 - q), D.w * (1 - q) , G - 130 + i * 15, 16, 1); } },
  cargo(D) {
    const { X, G } = D; D.back('docks16', { look: 'open', cam: 300, moonX: -200 }); const y = G - 20; const s = D.still ? 0 : R(Math.sin(D.t * 1.1) * 2); D.tile('mole-cold', 0, y); const lx = X - 130; D.rect('GD0', lx - 1, 0, 2, D.T + 8); D.cel('cranelamp', 0, lx - 32, D.T + 4); D.beam('SW1', lx, D.T + 32, y, 22, 90, 1.5);
    const cy = Math.min(D.T + 20, y - 144); D.line(['PX2', 'TB4'], X + 34, 0, X + 34 + s, cy + 2, 2); D.cel('cargo', 0, X - 41 + s, cy); const q = D.still ? 1 : clamp(D.t - 1); D.line(['PX3'], X + 35, D.T + 6, X + 35 + q * 7, D.T + 9 + q * 7); D.on('sleeper', D.still ? 0 : D.t * 0.8, X + 34, y + 1);
  },
  ropewalk(D) { const { X, G } = D; const y = G - 170; D.rect('TB0', 0, 0, D.w, D.h); D.tile('shed', 0, y); for (let i = 0; i < Math.ceil(D.w / 84); i++) D.on('drone', D.still ? (i === 2 ? 2 : 0) : i === 2 ? clamp(D.t * 2 - 1.6, 0, 2) : 0, 40 + i * 84, y + 119); if (D.still || D.t > 1.4) D.halo('cold', 208, y + 100, 0.9); D.dots('NV0', 7, 0, 0, D.w, 50); D.rect('NV0', X - 1, 0, 0, 0); },
  gasworks(D) { const { X, G } = D; D.back('docks16', { cam: 380, moonX: X }); D.on('gasholder', 0, X - 150, G + 30); D.on('gasholder', 0, X + 170, G + 44); D.on('gasholder', 0, X + 10, G + 8); D.dots('NV0', 4, 0, G - 60, D.w, 60); const gx = X + 10; const gy = G - 58; D.cel('gauge', 0, gx - 37, gy - 37); const a = D.still ? -0.5 : -0.9 + Math.sin(D.t * 1.3) * 0.25 + Math.sin(D.t * 9) * 0.03; D.line(['AR1'], gx, gy, gx + Math.cos(a) * 24, gy + Math.sin(a) * 24, 2); D.rect('GD1', gx - 3, gy - 3, 6, 6); },
  breakwater(D) { SHOTS.bigcold({ ...D, t: D.still ? 2 : 2.1 + Math.sin(D.t * 0.6) * 1.8 }); },
};
/** Wren, close, with the moon behind her. */
function close(D, f, moon) { const { X } = D; D.back('scene16', { look: 'far', cam: 80, moonX: -200 }); if (moon) { D.glow('MN0', X + 50, D.T + 92, 140, 1.4); D.on('bigmoon', 0, X + 50, D.T + 200); } D.on('wrenface', f, X, D.G + 4); }
/** The two of them on the wall, the first tower awake behind. */
function duel(D) { const y = wall(D, 'firstlight', D.X + 172, { mole: 'mole-silver', look: 'calm', moonX: D.X - 6 }); const ft = lightFoot(D, y); D.glow('MN1', D.X + 172, ft - 162, 110, 1.6); D.on('firstlight', 0, D.X + 172, ft); D.tile('mole-silver', 0, y); D.mist(y - 30, 0.8); return y; }
/** Two lines in the title's cut letters, or the small font without them. */
function title(D, a, b) {
  const t = D.sheets.title16; const y = R((D.T + D.G) / 2) - 14; drawText(D.ctx, a, D.X - a.length * 4, y - 12, P.UI4, 2);
  if (!t) { drawText(D.ctx, b, D.X - b.length * 4, y + 8, P.UI4, 2); return; }
  const wide = [...b].reduce((n, ch) => n + (ch === ' ' ? 6 : (t.json.cells[`lit-${ch}`]?.[2] ?? 9) - 1), -1); drawTitleText(D.ctx, t, b, D.X - R(wide / 2), y + 8, true);
}

// ---------------------------------------------------------------- the frame round them
const mid = (ctx, s, y, col, scale) => drawText(ctx, s, R(VIEW_W / 2 - s.length * 2 * scale), y, col, scale);
function bars(ctx, foot) { ctx.fillStyle = P.NV0; ctx.fillRect(0, 0, VIEW_W, BARS.top); ctx.fillRect(0, VIEW_H - foot, VIEW_W, foot); }
function paint(ctx, id, sheets, t, len, still, foot) {
  if (!hasCut16(sheets)) return false;
  const D = brushes(ctx, sheets, t, clamp(t / len), still, foot); D.len = len; SHOTS[id](D); ctx.globalAlpha = 1; return true;
}
const HINT = { key: 'Z: NEXT  ENTER: SKIP', pad: 'A: NEXT  START: SKIP', touch: 'TAP: NEXT  START: SKIP' };
export const CUT_HINTS = Object.freeze(Object.values(HINT));

/** The cut on screen. o: { dev, still }. */
export function drawCut(ctx, cut, sheets, o = {}) {
  const s = shotOf(cut); ctx.fillStyle = P.NV0; ctx.fillRect(0, 0, VIEW_W, VIEW_H); if (!s) return;
  const t = o.still ? s.len * STILL_AT : cut.t; const art = paint(ctx, s.id, sheets, t, s.len, !!o.still, BARS.foot);
  if (!art && s.card) s.card.forEach((c, i) => mid(ctx, c, VIEW_H / 2 - 20 + i * 20, P.UI4, 2));
  if (!o.still) { const last = cut.i === SCENES[cut.id].shots.length - 1; const f = Math.max(1 - cut.t / 0.25, last ? 1 - (s.len - cut.t) / 0.3 : 0); if (f > 0) { ctx.fillStyle = dither(ctx, 'NV0', f * 16); ctx.fillRect(0, 0, VIEW_W, VIEW_H); } }
  bars(ctx, BARS.foot); const y = VIEW_H - BARS.foot;
  if (s.who) mid(ctx, s.who, y + 5, P.SL5, 1);
  const text = o.still ? s.text : s.text.slice(0, Math.max(0, Math.floor((cut.t - 0.15) * 42))); if (text) drawText(ctx, text, R(VIEW_W / 2 - s.text.length * 4), y + (s.who ? 14 : 10), s.look === 'wren' ? P.WL1 : P.UI4, 2);
  const h = HINT[o.dev] || HINT.key; drawText(ctx, h, VIEW_W - h.length * 4 - 32, VIEW_H - 9, P.UI2, 1);
}
/** A night card's picture, with room for its words under it. Returns where the words start, or null without the art. */
export function drawNightCard(ctx, card, sheets, t, still) {
  if (!paint(ctx, card.id, sheets, still ? 2 : t, 4, still, BARS.card)) return null;
  bars(ctx, BARS.card); return VIEW_H - BARS.card;
}
/** A picture behind an end card, sunk into the night so the figures read. */
export function drawBehind(ctx, id, sheets, t, still) {
  if (!paint(ctx, id, sheets, still ? 2 : t % 400, 4, still, 0)) return false;
  ctx.globalAlpha = 0.72; ctx.fillStyle = P.NV0; ctx.fillRect(0, 0, VIEW_W, VIEW_H); ctx.globalAlpha = 1; return true;
}
/** The reveal, page by page (game.js REVEAL). Returns false without the art. */
export function drawRevealStage(ctx, page, t, sheets, still) {
  if (!hasCut16(sheets)) return false;
  const D = brushes(ctx, sheets, t, 0, still, BARS.talk); D.len = 4; const { X, G } = D; const y = G - 26;
  if (page === 1) close(D, 0, true);
  else if (page === 2) close(D, still || t > 0.75 ? 2 : t > 0.45 ? 1 : 0, true);
  else {
    D.back('scene16', { cam: 100 + (still ? 0 : t * 3), moonX: X + 4 }); D.tile('parapet', 0, y); D.halo('warm', X - 150, y - 60, 0.8); D.rect('GD1', X - 151, y - 58, 2, 58); D.rect('LG3', X - 153, y - 66, 6, 8); D.rect('GD1', X - 154, y - 68, 8, 2);
    if (page === 0) { D.on('harbormaster', still ? 2 : (t < 2 ? 2 : 0) + (Math.floor(t * 4) % 2), X - 62, y + 1); D.wren('idle', still ? 0 : t * 6, X + 62, y + 1, -1); }
    else for (const [i, x] of [[3, -44], [4, 44]]) { const hop = !still && page === i && t < 0.5 ? R(Math.sin((t / 0.5) * Math.PI) * 6) : 0; D.guard(6, X + x, y + 1 - hop); if (page === i) { D.rect('UI4', X + x - 1, y - 62 - hop, 3, 7); D.rect('UI4', X + x - 1, y - 53 - hop, 3, 3); } }
  }
  ctx.globalAlpha = 1; bars(ctx, BARS.talk); return true;
}
export const cutHint = (dev) => HINT[dev] || HINT.key;
export const nextHint = (dev) => (dev === 'touch' ? 'TAP: NEXT' : `${promptText('{A}', dev)}: NEXT`);
