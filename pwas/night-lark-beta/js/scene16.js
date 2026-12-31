// The 16-bit scene (art/scene16, baked by tools/art16/bake_scene.py and bake_rooms.py): parallax
// layers behind the room, and the room's own art. Render only: it reads the level and never writes it.
//
// Room art is painted once into 256 px world chunks and kept until the room's tiles change. Each chunk
// keeps two versions: the art as baked (evenly lit), and what is on screen where no light falls: the
// back wall sunk into night, a little moon spilling in round the open bays, dark under every ledge.
// Light is then a recolour, not an overlay: a lamp remaps the baked pixels inside its circle through
// the warm or cold ramps (scene.json `ramps`), ordered-dithered, and edges that face the lamp catch a
// rim; a beam or cone does the same inside its own shape. Lit stone keeps hard palette pixels.
//
// No outline is drawn round any light, and no light is a flat disc: it is bright at the lamp, falls off
// all the way out, and its last few px break up into the dark. The last lit pixel is where the rule ends
// (TUNING.hideLampRadius, a cone's range and angle, stone in the way): what you see is what counts.
// Past the rule home light only bounces: dark stone turns brown, no brighter, and edges that face the
// lamp catch a little amber. Company light does not bounce: past its edge there is only night.
import { guardOut } from './setpiece.js';
import { fearLight, fearReach } from './r3-draw.js';
import { TILE_PX, VIEW_W, VIEW_H, HUD_H, TUNING } from './config.js';
import { tileAt, isStandable, isWood, isGrating, isBoard } from './level.js';
import { drawBoardTile } from './board-draw.js';
import { PALETTE, drawFrame } from './art.js';
import { isWarmLamp } from './fx.js';
import { rayLength, guardEyeOf } from './los.js';
import { miniTowerPool } from './mini-tower.js';
import { blitCell, drawProps, drawGrating, facadeCellId } from './kit/draw.js';
import { drawHarborTile, drawLampSprite, drawMoonPieces } from './draw-sprites.js';
import { backdropRise } from './skyline.js';

export const SCENE16 = Object.freeze({
  chunk: 256, keep: 56, // px, chunks kept
  openShare: 0.84, maxRun: 3, maxStack: 2, // open bays: share of the free wall blocks, longest run across and up
  riseMax: 72, // px a layer may sink in a tall room
  windowGlow: 30, // px: art-only light round a lit window (weak: it thins out, it has no edge)
  night: 0.44, moonSpill: 0.6, spillPx: 20, // back wall: share of its baked brightness in shadow, and what an open bay adds
  poolEdge: 0.5, // lamp strength where the hide rule ends (1 at the lamp, 0 past the rule)
  fray: 9, frayKeep: 0.35, // px over which a pool's edge breaks up, and the share of px still lit at the rule
  pocketFray: 20, // px, the same for a relit mini tower's dome (and a third of it along the foot)
  beamFray: 4, // px, the same for a beam's sides and end
  bounce: 38, // px past the rule that home light tints (never brightens)
  rays: 48, intoStone: 5, // beam: rays per cone; px of lit face on the stone that stops it
  halo: 0.62, haloCold: 0.42, haloFlicker: 0.08,
  mistDrift: 5, // px/s
});
const T = TILE_PX;
const BAYER8 = (() => { let b = [[0]]; for (let k = 0; k < 3; k++) { const n = b.length; b = Array.from({ length: n * 2 }, (_, y) => Array.from({ length: n * 2 }, (_, x) => 4 * b[y % n][x % n] + [[0, 2], [3, 1]][y < n ? 0 : 1][x < n ? 0 : 1])); } return b.flat().map((v) => (v + 0.5) / 64); })();
const mod = (a, n) => ((a % n) + n) % n;
const hash = (a, b, c = 0) => { let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b) ^ Math.imul(c | 0, 0xc2b2ae35); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export const hasScene16 = (sheets) => !!(sheets && sheets.scene16);

/** Load a set into sheets[set], all or nothing: 'scene16' (the city, Zone 1) or 'docks16' (Zone 2, same files). */
export async function loadScene16(sheets, baseUrl, set = 'scene16') {
  try {
    const dir = `${baseUrl}${set}/`;
    const json = await (await fetch(`${dir}scene.json`)).json();
    const load = (f) => new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = () => reject(new Error(f)); im.src = dir + f; });
    const [rooms, mist, halo, haloCold, ...layers] = await Promise.all([json.rooms, json.mist, json.halo, json.haloCold, ...json.layers.map((l) => l.file)].map(load));
    const cells = {};
    for (const [id, [x, y, w, h]] of Object.entries(json.cells)) cells[id] = { img: rooms, x, y, w, h };
    const tex = {}; // seamless textures as canvases of their own, for world-aligned patterns
    for (const id of ['wall', 'brick', 'stone-0', 'stone-1', 'stone-2', 'shade', 'top', 'moss', 'drip', 'shade-top', 'wood', 'wood-shade']) { const c = cells[id]; const k = mk(c.w, c.h); k.getContext('2d').drawImage(rooms, c.x, c.y, c.w, c.h, 0, 0, c.w, c.h); tex[id] = k; }
    sheets[set] = { json, cells, tex, mist, halo, haloCold, layers: json.layers.map((l, i) => ({ ...l, img: layers[i], h: layers[i].height / (l.frames || 1) })), relight: relightTables(json), night: abgr(json.palette.NV0), rooms: new WeakMap() };
    return true;
  } catch { return false; }
}

/** The sheets a level is drawn with: a docks room swaps in the docks set and its own kit cells (cell ids 'kit:...'). */
export function sheetsFor(sheets, level) {
  const D = sheets && level?.zone === 'docks' && sheets.scene16 ? sheets.docks16 : null; if (!D) return sheets;
  if (!D.view || D.view.from !== sheets.kit) {
    const cells = { ...(sheets.kit?.cells || {}) }; for (const [id, c] of Object.entries(D.cells)) if (id.startsWith('kit:') && cells[id.slice(4)]) cells[id.slice(4)] = { ...cells[id.slice(4)], ...c };
    D.view = { from: sheets.kit, sheets: { ...sheets, scene16: D, kit: sheets.kit ? { ...sheets.kit, cells } : sheets.kit } };
  }
  return D.view.sheets;
}

// ---------------------------------------------------------------- parallax
/** How far a layer has sunk after the camera rose `rise` px in a room that can rise `most`. */
export const layerSink = (f, rise, most) => Math.round(rise * Math.min(f, most > 0 ? (SCENE16.riseMax * Math.min(1, f * 2.2)) / most : f));

/** Sky, clouds, harbour, city and the Moon Tower, back to front, each at whole px and 1:1.
 *  view.moonX and view.place ({ layer file: px }) put the moon and the layers where the title wants them. */
export function drawBackdrop16(ctx, sc, world, cam, time, view = { w: VIEW_W, h: VIEW_H }) {
  const rise = backdropRise(world, cam); const most = Math.max(0, (world.level?.rows ?? 0) * T - view.h + HUD_H);
  const H = sc.json.height; const shift = view.moonX != null ? Math.round(view.moonX) - sc.json.moon[0] : moonShift(sc, world.level, view);
  ctx.fillStyle = PALETTE.NV1; ctx.fillRect(0, 0, view.w, view.h);
  for (const l of sc.layers) {
    const f = l.f || 0; const w = l.img.width;
    const dy = layerSink(f, rise, most);
    const y = Math.round(l.frames ? view.h - (H - sc.json.horizon) + dy : view.h - l.h + dy);
    if (l.moon) { // the moon's path on the water, under the moon
      const fr = Math.floor(time * 3.5) % l.frames;
      ctx.drawImage(l.img, 0, fr * l.h, w, l.h, sc.json.moon[0] + shift - (w >> 1), y, w, l.h); continue;
    }
    const sky = (l.up ? shift : 0) + (view.place?.[l.file] || 0);
    const x0 = -mod(Math.round(cam.x * f - (l.drift || 0) * time) - sky, w);
    const fr = l.frames ? Math.floor(time * 3.5) % l.frames : 0;
    for (let x = x0; x < view.w; x += w) ctx.drawImage(l.img, 0, fr * l.h, w, l.h, x, y, w, l.h);
    const m = CITY_MIST[l.file]; if (m) mistRoll(ctx, sc, cam, time, view.h - H + m[0] + dy, Math.min(1, m[1] * fogOf(sc, world.level)), m[2], m[3], view.w);
  }
}
/** 'No fog without a permit': the docks are dry (scene.json fog) until a moon tower wakes, and then it rolls in (fogRelit). */
const fogOf = (sc, level) => ((level?.miniTowers || []).some((t) => t.relit) ? sc.json.fogRelit : sc.json.fog) ?? 1;
/** Mist between the city's layers: [y in the 320 px frame, alpha, parallax, drift]. */
const CITY_MIST = Object.freeze({ 'city-far.png': [176, 0.45, 0.14, -1], 'city-mid.png': [246, 0.7, 0.34, 1.4], 'moon-tower.png': [262, 0.9, 0.6, -2] });
function mistRoll(ctx, sc, cam, time, y, alpha, f, sp, vw) {
  const w = sc.mist.width; if (y > VIEW_H || y + sc.mist.height < 0) return;
  ctx.globalAlpha = alpha;
  for (let x = -mod(Math.round(cam.x * f + time * SCENE16.mistDrift * sp), w); x < vw; x += w) ctx.drawImage(sc.mist, x, Math.round(y));
  ctx.globalAlpha = 1;
}
/** Sky offset for a room, whole px: puts the moon in its widest open bay near the spawn, else off centre. */
function moonShift(sc, level, view) {
  const R = level && sc.rooms.get(level); if (!R) return 0;
  if (R.moon == null || R.moonW !== view.w) {
    const cam0 = Math.max(0, Math.min(level.cols * T - view.w, (level.spawn ? level.spawn.x : 0) * T - view.w / 2)); const cx = level.cols * T <= view.w ? -(view.w - level.cols * T) / 2 : cam0;
    let best = null;
    for (const b of R.bays) { // the moon rides 238 px above the foot of the view
      const x = b.c * T + b.w * T * 0.5 - cx; const y = b.r * T - (level.rows * T - view.h + HUD_H);
      const off = Math.abs(y + 48 - (view.h - sc.json.height + sc.json.moon[1])) + (x < 40 || x > view.w - 40 ? 900 : 0) + Math.abs(x - view.w * 0.68) * 0.3;
      if (!best || off < best.off) best = { off, x };
    }
    R.moon = Math.round((best && best.off < 400 ? best.x : view.w * 0.72) - sc.json.moon[0]); R.moonW = view.w;
  }
  return R.moon;
}

// ---------------------------------------------------------------- the room, chunk by chunk
const isSolid = (ch) => ch === '#' || ch === 's' || ch === 'b'; // (boards are not: the stone beside them shows its edge, and the wall runs on behind)
/** Props that stand on a floor or hang from a ledge: they need no wall behind them. */
const FREE_PROPS = /^(railing|pots|misc|statue|balcony-post|hanging-lantern|cage|chain-ring|grapple-hook|support|bird|vines)/;
/** (block) -> does something hang on this wall block, so it has to stay a wall? */
export function blockBusy(level) {
  const inBox = (b, x, y, m) => x > b.c - m && x < b.c + b.w + m && y > b.r - m && y < b.r + b.h + m;
  const held = (r) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const ch = tileAt(level, Math.floor(r.x) + i, Math.floor(r.y) + j); if (ch !== '.' && ch !== 'L') return true; } return false; }; // on a ledge, not loose on the wall
  return (b) => b.lit || (level.rings || []).some((r) => !held(r) && inBox(b, r.x, r.y, 0.5))
    || (level.props || []).some((p) => !FREE_PROPS.test(p.type) && inBox(b, p.c + 0.5, p.r + 0.5, 0.4))
    || (level.setpieces || []).some((s) => inBox(b, s.x + 1, s.y + 0.5, 1))
    || (level.items || []).some((i) => i.cover && inBox(b, i.x, i.y, 0.5));
}
/** Which back-wall blocks are open to the sky: those with nothing hung on them (no loose grapple point, wall prop,
 *  lit window or set piece), thinned by a hash of the block so a room always looks the same. */
export function openBays(level, busy = blockBusy(level)) {
  const F = (level.facade || []).filter((b) => b.type !== 'corner'); const at = new Map(F.map((b) => [`${b.c},${b.r}`, b]));
  /** Mostly behind stone: a hole there would only show slivers. */
  const buried = (b) => { let n = 0; for (let r = 0; r < b.h; r++) for (let c = 0; c < b.w; c++) if (isSolid(tileAt(level, b.c + c, b.r + r))) n++; return n > b.w * b.h * 0.4; };
  const open = new Set();
  const run = (b, dc, dr, max) => { let n = 0; for (let k = 1; k <= max && open.has(`${b.c + dc * k},${b.r + dr * k}`); k++) n++; return n; };
  for (const b of [...F].sort((p, q) => p.r - q.r || p.c - q.c)) {
    if (busy(b) || buried(b)) continue;
    const beside = run(b, -b.w, 0, SCENE16.maxRun); const above = run(b, 0, -b.h, SCENE16.maxStack);
    if (beside >= SCENE16.maxRun || above >= SCENE16.maxStack) continue;
    if (hash(b.c, b.r, 7) < (beside ? 0.9 : SCENE16.openShare)) open.add(`${b.c},${b.r}`);
  }
  const has = (b, dc, dr) => open.has(`${b.c + dc},${b.r + dr}`);
  return [...open].map((k) => { const b = at.get(k); return { ...b, mask: (has(b, 0, -b.h) ? 1 : 0) | (has(b, b.w, 0) ? 2 : 0) | (has(b, 0, b.h) ? 4 : 0) | (has(b, -b.w, 0) ? 8 : 0) }; });
}

function roomOf(sc, level, world) {
  let R = sc.rooms.get(level);
  const doors = !!world.doorsOpen; const lampN = level.lamps.reduce((n, l) => n + (l.flare === undefined ? 1 : 0), 0); // a thrown flare lights the room without repainting it
  const propN = (level.props || []).length;
  if (R && R.doors === doors && R.lampN === lampN && R.propN === propN && R.grid.length === level.grid.length && R.grid.every((g, i) => g === level.grid[i])) return R;
  if (!R) {
    const busy = blockBusy(level); const bays = openBays(level, busy);
    R = { busy, bays, bay: new Map(bays.map((b) => [`${b.c},${b.r}`, b])), blocks: new Set((level.facade || []).map((b) => `${b.c},${b.r}`)), v: 0, lamps: new WeakMap(), glows: new Map(), beams: new WeakMap(), floor: mainFloor(level) };
    R.covered = new Set(); // tiles a platform piece paints over
    for (const q of level.pieces || []) if (sc.cells[q.piece] && q.piece !== 'wall-segment') for (let r = 0; r < q.h; r++) for (let c = 0; c < q.w; c++) R.covered.add(`${q.c + c},${q.r + r}`);
    sc.rooms.set(level, R);
  }
  R.doors = doors; R.lampN = lampN; R.propN = propN; R.grid = [...level.grid]; R.chunks = new Map(); R.v++;
  return R;
}

/** The row she mostly walks on: the top of the solid rows at the room's foot (mist lies on it). */
function mainFloor(level) {
  const full = (r) => { let n = 0; for (let c = 0; c < level.cols; c++) if (isSolid(tileAt(level, c, r))) n++; return n > level.cols * 0.6; };
  let r = level.rows; while (r > 0 && full(r - 1)) r--;
  return r;
}

const paint = { ctx: null };
function painter() { if (!paint.ctx) paint.ctx = mk(SCENE16.chunk, SCENE16.chunk).getContext('2d', { willReadFrequently: true }); return paint.ctx; }
const put = (g, c, x, y, flip = false) => blitCell(g, c, x, y, flip);

/** Is there back wall right behind this point (px)? */
function wallBehind(R, level, x, y) {
  const c = Math.floor(x / T); const r = Math.floor(y / T);
  if (isSolid(tileAt(level, c, r))) return true;
  for (const b of level.facade || []) if (c >= b.c && c < b.c + b.w && r >= b.r && r < b.r + b.h) return !R.bay.has(`${b.c},${b.r}`);
  return false;
}

/** Which closed blocks are brick: pairs of blocks, so the brick runs in bays between stone piers. */
const isBrick = (R, b) => b.type !== 'corner' && b.type !== 'broken-wall' && b.art !== 'plain-wall-v2' && !R.bay.has(`${b.c},${b.r}`) && hash(Math.floor(b.c / (b.w * 2)), b.r, 31) < 0.55;

function paintWall(g, sc, R, level, cam, S, fills) {
  for (const b of level.facade || []) {
    const x = b.c * T - cam.x; const y = b.r * T - cam.y; const w = b.w * T; const h = b.h * T;
    if (x > S || y > S + 20 || x + w < 0 || y + h < 0) continue;
    g.fillStyle = isBrick(R, b) ? fills.brick : fills.wall; g.save(); g.translate(-cam.x, -cam.y); g.fillRect(b.c * T, b.r * T, w, h); g.restore();
    const bay = R.bay.get(`${b.c},${b.r}`);
    if (bay) {
      g.globalCompositeOperation = 'destination-out'; put(g, sc.cells[`hole-${bay.mask}`], x, y); g.globalCompositeOperation = 'source-over';
      put(g, sc.cells[`bay-${bay.mask}`], x, y);
    } else {
      const id = facadeCellId(b); const clear = sc.cells[`${id}-hole`] && !R.busy(b); // a clear window or doorway, unless something hangs in it
      if (clear) { g.globalCompositeOperation = 'destination-out'; put(g, sc.cells[`${id}-hole`], x, y); g.globalCompositeOperation = 'source-over'; }
      const cell = sc.cells[clear ? `${id}-open` : id];
      if (cell) put(g, cell, x, y, b.type === 'corner' && b.bc > 0);
    }
    if (b.r <= 0 && !R.blocks.has(`${b.c},${b.r - b.h}`) && tileAt(level, b.c, b.r - 1) === '.') put(g, sc.cells.merlon, x, y - 20); // the wall head against the sky
  }
  for (const b of level.facade || []) { // a stone pier at each side of a brick bay
    if (!isBrick(R, b)) continue;
    for (const c of [b.c, b.c + b.w]) { const o = c === b.c ? b.c - b.w : c; if (R.blocks.has(`${o},${b.r}`) && !R.bay.has(`${o},${b.r}`)) put(g, sc.cells.pier, c * T - 8 - cam.x, b.r * T - cam.y); }
  }
}

/** How much of its baked brightness the back wall keeps in the dark, on a 4 px grid over a chunk. */
function wallField(R, level, cam, S) {
  const n = S / 4; const out = new Float32Array(n * n); const C = SCENE16;
  const holes = R.bays.map((b) => [b.c * T + 8, b.r * T + 10, b.c * T + 56, b.r * T + 84]).filter(([x0, y0, x1, y1]) => x1 > cam.x - 90 && x0 < cam.x + S + 90 && y1 > cam.y - 90 && y0 < cam.y + S + 90);
  const block = (c, r) => tileAt(level, c, r) !== '.' && tileAt(level, c, r) !== 'L' || R.covered.has(`${c},${r}`);
  const soft = (x, y) => { const a = Math.floor(x); const b = Math.floor(y); const u = x - a; const v = y - b; return (hash(a, b, 3) * (1 - u) + hash(a + 1, b, 3) * u) * (1 - v) + (hash(a, b + 1, 3) * (1 - u) + hash(a + 1, b + 1, 3) * u) * v; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = cam.x + i * 4 + 2; const y = cam.y + j * 4 + 2; const c = Math.floor(x / T); const r = Math.floor(y / T);
    let spill = 0; for (const [x0, y0, x1, y1] of holes) { const d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1)); if (d < 90) spill = Math.max(spill, Math.exp(-d / C.spillPx)); }
    let a = C.night + (soft(x / 58, y / 46) - 0.5) * 0.26 + C.moonSpill * spill;
    for (let k = 1; k <= 2; k++) if (block(c, r - k)) { a *= 1 - 0.75 * Math.exp(-(y - (r - k + 1) * T) / 11); break; } // the shadow a ledge or ceiling casts down the wall
    if (block(c - 1, r)) a *= 1 - 0.5 * Math.exp(-(x - c * T) / 7);
    if (block(c + 1, r)) a *= 1 - 0.5 * Math.exp(-((c + 1) * T - x) / 7);
    out[j * n + i] = a;
  }
  return out;
}

function paintTiles(g, sc, sheets, R, level, cam, S, fills, world) {
  const c0 = Math.floor(cam.x / T) - 1; const r0 = Math.floor(cam.y / T) - 1; const n = S / T + 2;
  const open = (c, r) => { const ch = tileAt(level, c, r); return !isSolid(ch) && !(ch === 'D' && !world.doorsOpen); };
  const near = (c, r, d) => { for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (open(c + i, r + j)) return true; return false; };
  const fill = (id, c, r, y, h) => { g.fillStyle = fills[id]; g.save(); g.translate(-cam.x, -cam.y); g.fillRect(c * T, r * T + y, T, h); g.restore(); };
  for (let r = r0; r < r0 + n; r++) for (let c = c0; c < c0 + n; c++) {
    const ch = tileAt(level, c, r); if (ch === '.') continue;
    const x = c * T - cam.x; const y = r * T - cam.y;
    if (R.covered.has(`${c},${r}`)) continue;
    if (ch === '#' || ch === 's') {
      const sh = ch === 's';
      fill(sh ? 'shade' : near(c, r, 1) ? 'stone-0' : near(c, r, 2) ? 'stone-1' : 'stone-2', c, r, 0, T);
      if (open(c - 1, r)) put(g, sc.cells['side-l'], x, y);
      if (open(c + 1, r)) put(g, sc.cells['side-r'], x, y);
      if (open(c, r + 1)) put(g, sc.cells.under, x, y);
      if (isStandable(level, c, r, world.doorsOpen)) { stripe(g, sc, sh ? 'shade-top' : 'top', c, x, y, 8); if (!sh) stripe(g, sc, 'moss', c, x, y, T); }
      if (!sh && open(c, r + 1) && y + T < S) stripe(g, sc, 'drip', c, x, y + T, T);
    } else if (isWood(ch)) {
      const sh = ch === '~'; stripe(g, sc, sh ? 'wood-shade' : 'wood', c, x, y, T);
      if (!isWood(tileAt(level, c - 1, r)) && open(c - 1, r)) put(g, sc.cells['wood-l'], x, y);
      if (!isWood(tileAt(level, c + 1, r)) && open(c + 1, r)) put(g, sc.cells['wood-r'], x, y);
      if (sh) { g.fillStyle = sc.json.palette.HL1; g.fillRect(x, y, T, 1); }
    } else if (isGrating(ch)) drawGrating(g, level, c, r, x, y, T, sheets.kit);
    else if (isBoard(ch)) drawBoardTile(g, level, c, r, x, y);
    else if (ch === 'b') { if (!drawHarborTile(g, sheets, level, c, r, cam, T, world.doorsOpen)) { g.fillStyle = PALETTE.NV3; g.fillRect(x + 1, y + 2, T - 2, T - 2); } }
    else if (ch === 'D' && !world.doorsOpen) {
      const door = sheets['door-locked'];
      if (door && door.img) drawFrame(g, door, 0, x + 8, y + 48, 1); else { g.fillStyle = PALETTE.TB1; g.fillRect(x + 2, y, T - 4, T); }
    }
  }
}
/** One tile's 16 px slice of a seamless strip, by world column. */
function stripe(g, sc, id, c, x, y, h) { g.drawImage(sc.tex[id], mod(c, sc.tex[id].width / T) * T, 0, T, h, x, y, T, h); }

/** Company lanterns burn cold: the kit's lantern cell with its amber pixels moved to the SW ramp. */
function coldKit(sc, kit) {
  if (sc.coldKit && sc.coldKit.from === kit) return sc.coldKit;
  const c = kit.cells['hanging-lantern']; if (!c) return kit;
  const k = mk(c.w, c.h); const x = k.getContext('2d'); x.drawImage(c.img, c.x, c.y, c.w, c.h, 0, 0, c.w, c.h);
  const id = x.getImageData(0, 0, c.w, c.h); const to = { LG0: 'SL3', LG1: 'SL5', LG5: 'SL3', LG6: 'SL5', LG2: 'SW0', LG7: 'SW0', LG3: 'SW1', LG4: 'SW2', LG8: 'SL2' };
  const map = new Map(Object.entries(to).map(([a, b]) => [key(sc.json.palette[a]), rgb(sc.json.palette[b])]));
  for (let i = 0; i < id.data.length; i += 4) { const q = id.data[i + 3] && map.get((id.data[i] << 16) | (id.data[i + 1] << 8) | id.data[i + 2]); if (q) id.data.set(q, i); }
  x.putImageData(id, 0, 0);
  sc.coldKit = { from: kit, cells: { ...kit.cells, 'hanging-lantern': { ...c, img: k, x: 0, y: 0 } } };
  return sc.coldKit;
}

function buildChunk(sc, sheets, R, level, world, cx, cy) {
  const S = SCENE16.chunk; const g = painter(); const cam = { x: cx * S, y: cy * S };
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = false; g.clearRect(0, 0, S, S);
  if (!sc.fills) { sc.fills = {}; for (const id of ['wall', 'brick', 'stone-0', 'stone-1', 'stone-2', 'shade']) sc.fills[id] = g.createPattern(sc.tex[id], 'repeat'); }
  const kit = sheets.kit || null;
  paintWall(g, sc, R, level, cam, S, sc.fills);
  const back = new Uint32Array(g.getImageData(0, 0, S, S).data.buffer); g.clearRect(0, 0, S, S); // the wall apart, so only the wall sinks into shadow
  for (const r of level.rings || []) { // a dark iron plate wherever a grapple point would sit on open sky
    const x = Math.round(r.x * T) - 8 - cam.x; const y = Math.round(r.y * T) - 8 - cam.y;
    if (x > -16 && y > -16 && x < S && y < S && !r.setpiece && !wallBehind(R, level, r.x * T, r.y * T)) put(g, sc.cells.plate, x, y);
  }
  paintTiles(g, sc, sheets, R, level, cam, S, sc.fills, world);
  for (const q of level.pieces || []) {
    const cell = sc.cells[q.piece]; const x = q.c * T - cam.x; const y = q.r * T - cam.y;
    if (!cell || q.piece === 'wall-segment' || x > S || y > S || x + cell.w < 0 || y + cell.h < 0) continue;
    put(g, cell, x, y, q.flip);
  }
  drawMoonPieces(g, sheets, level, cam, T);
  for (let r = Math.floor(cam.y / T) - 1; r <= (cam.y + S) / T; r++) for (let c = Math.floor(cam.x / T) - 1; c <= (cam.x + S) / T; c++) { // lamps on their own (kit rooms hang lanterns instead)
    if (tileAt(level, c, r) !== 'L') continue;
    const lamp = level.lamps.find((l) => Math.floor(l.x) === c && Math.floor(l.y) === r);
    if (lamp && kit && kit.cells['hanging-lantern'] && (level.props || []).some((p) => p.type === 'hanging-lantern' && Math.abs(p.c - c) < 1.1 && Math.abs(p.r + 1 - r) < 1.6)) continue; // the kit's lantern is the lamp
    const x = c * T - cam.x; const y = r * T - cam.y;
    if (lamp && isWarmLamp(lamp)) { if (drawLampSprite(g, { lamp: sheets.lamp }, { ...lamp, kind: 'home' }, cam, T, true)) continue; }
    else if (lamp && drawLampSprite(g, { 'lamp-company': sheets['lamp-company'], lamp: sheets.lamp }, lamp, cam, T, true)) continue;
    g.fillStyle = PALETTE.GD0; g.fillRect(x + 4, y + 2, 8, 2); g.fillStyle = lamp ? PALETTE.SW1 : PALETTE.SL0; g.fillRect(x + 5, y + 4, 6, 5);
  }
  const cold = (p) => p.type === 'hanging-lantern' && level.lamps.some((l) => !isWarmLamp(l) && Math.floor(l.x) === p.c && Math.abs(l.y - p.r - 1) < 1.1);
  drawProps(g, { props: (level.props || []).filter((p) => !cold(p)) }, cam, T, kit);
  drawProps(g, { props: (level.props || []).filter(cold) }, cam, T, kit && coldKit(sc, kit));
  const id = g.getImageData(0, 0, S, S); const shown = new Uint32Array(id.data.buffer); const px = new Uint32Array(S * S); const fore = new Uint8Array(S * S);
  const field = wallField(R, level, cam, S); let last = 0; let e = null;
  for (let i = 0; i < px.length; i++) {
    const a = shown[i] >>> 24; const w = back[i];
    if (a > 127) { shown[i] = px[i] = (shown[i] | 0xff000000) >>> 0; fore[i] = 1; continue; } // the playfield: hard pixels, its own light
    px[i] = w; shown[i] = w; if (!(w >>> 24)) continue;
    if (w !== last) { last = w; e = sc.relight.get(w); } if (!e) continue;
    const x = i & (S - 1); const y = i >> 8; const n = e.cool.length;
    const q = Math.floor((e.v * (n - 1) + 1) * field[(y >> 2) * (S >> 2) + (x >> 2)] + (BAYER8[(y & 7) * 8 + (x & 7)] - 0.5) * 0.8 + 0.5);
    shown[i] = q <= 0 ? sc.night : e.cool[Math.min(n, q) - 1];
  }
  const canvas = mk(S, S); canvas.getContext('2d').putImageData(id, 0, 0);
  return { canvas, px, fore, shown, cold: null, used: 0 };
}

function chunkAt(sc, sheets, R, level, world, cx, cy) {
  const k = `${cx},${cy}`; let ch = R.chunks.get(k);
  if (!ch) {
    if (R.chunks.size >= SCENE16.keep) { let old = null; for (const e of R.chunks) if (!old || e[1].used < old[1].used) old = e; R.chunks.delete(old[0]); }
    ch = buildChunk(sc, sheets, R, level, world, cx, cy); R.chunks.set(k, ch);
  }
  ch.used = ++sc.tick; return ch;
}

// ---------------------------------------------------------------- light
const rgb = (hex) => { const v = parseInt(hex.replace('#', ''), 16); return [v >> 16, (v >> 8) & 255, v & 255]; };
const key = (hex) => parseInt(hex.replace('#', ''), 16);
const abgr = (hex) => { const [r, g, b] = rgb(hex); return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0; };
/** Palette colour -> { v (its place on the moonlit ramp), cool, warm, cold (ABGR ramps) }. Colours that make
 *  their own light (lamp gold, searchlight white) and pure ink keep their colour. */
export function relightTables(json) {
  const P = json.palette; const out = new Map();
  const add = (id, v, mat) => { const k = abgr(P[id]); if (!out.has(k)) out.set(k, { v, cool: json.ramps[mat].cool.map((n) => abgr(P[n])), warm: json.ramps[mat].warm.map((n) => abgr(P[n])), cold: json.ramps[mat].cold.map((n) => abgr(P[n])) }); };
  add('TB0', 0.2, 'brick'); // shared with wood: the bricks' mortar must not stay brown in cold light
  for (const mat of ['stone', 'wood', 'iron', 'moss', 'brick', 'cloth', 'shade', 'wet', 'dark', 'brass', 'roof']) { const r = json.ramps[mat]; if (r) r.cool.forEach((id, i) => add(id, i / (r.cool.length - 1), mat)); }
  const keep = /^(LG|SW|WK|WH|IX|AR)/;
  for (const id of Object.keys(P)) if (!keep.test(id)) { const [r, g, b] = rgb(P[id]); add(id, Math.min(1, (0.3 * r + 0.59 * g + 0.11 * b) / 205), 'stone'); }
  return out;
}
const pick = (e, ramp, nv, b) => ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(nv * (ramp.length - 1) + (b - 0.5) * 0.6 + 0.5)))];

/** The whole chunk under Company light at three strengths, for beams and cones to look through. */
function coldChunk(sc, ch) {
  if (ch.cold) return ch.cold;
  const n = ch.px.length; const low = new Uint32Array(n); const mid = new Uint32Array(n); const full = new Uint32Array(n);
  let last = 0; let e = null;
  for (let i = 0; i < n; i++) {
    const p = ch.px[i]; if (!(p >>> 24)) continue;
    if (p !== last) { last = p; e = sc.relight.get(p); }
    if (!e) { low[i] = mid[i] = full[i] = p; continue; }
    const b = BAYER8[((i >> 8) & 7) * 8 + (i & 7)]; const f = ch.fore[i];
    low[i] = pick(e, e.cold, f ? e.v * 0.86 + 0.06 : e.v * 0.78 + 0.06, b); mid[i] = pick(e, e.cold, f ? e.v * 0.98 + 0.12 : e.v * 1.02 + 0.12, b); full[i] = pick(e, e.cold, f ? e.v * 1.05 + 0.2 : e.v * 1.25 + 0.2, b);
  }
  ch.cold = [low, mid, full];
  return ch.cold;
}

/** Run fn over the chunks under a world box: fn(chunk, chunk x0, y0, box clipped to it). */
function overChunks(sc, sheets, R, level, world, x0, y0, x1, y1, fn) {
  const S = SCENE16.chunk;
  for (let cy = Math.floor(y0 / S); cy <= Math.floor((y1 - 1) / S); cy++) for (let cx = Math.floor(x0 / S); cx <= Math.floor((x1 - 1) / S); cx++) {
    fn(chunkAt(sc, sheets, R, level, world, cx, cy), cx * S, cy * S, Math.max(x0, cx * S), Math.max(y0, cy * S), Math.min(x1, cx * S + S), Math.min(y1, cy * S + S));
  }
}
/** Does this playfield pixel face the light: is there no playfield one px toward it? (sx, sy: that step) */
const facing = (ch, x, y, sx, sy) => { const S = SCENE16.chunk; const u = x + sx; const v = y + sy; return u >= 0 && v >= 0 && u < S && v < S && !ch.fore[v * S + u]; };

/** Lamp strength at d px of radius r: 1 at the lamp, still poolEdge at the rule, 0 past it. */
export const poolLight = (d, r) => (d >= r ? 0 : 1 - (1 - SCENE16.poolEdge) * (d / r));

/** One light's circle, recoloured from the chunks under it. Kept until the lamp or the room changes.
 *  kind: 'lamp' (ends at the hide rule), 'pocket' (a relit mini tower's dome, ends at the pocket), or
 *  'window' (art only: it thins out and never has an edge). foot: nothing below this world y. */
function lampPatch(sc, sheets, R, level, world, lx, ly, r, warm, kind = 'lamp', foot = Infinity) {
  const S = SCENE16.chunk; const n = r * 2 + 1; const x0 = lx - r; const y0 = ly - r; const rule = kind !== 'window';
  const id = new ImageData(n, n); const out = new Uint32Array(id.data.buffer);
  const P = sc.json.palette; const air = (warm ? ['LG1', 'LG6', 'LG2'] : ['SL4', 'MN0', 'SL6']).map((q) => abgr(P[q]) & 0xffffff);
  const C = SCENE16;
  overChunks(sc, sheets, R, level, world, x0, y0, x0 + n, Math.min(y0 + n, foot), (ch, ox, oy, xa, ya, xb, yb) => {
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
      const dx = x - lx; const dy = y - ly; const d = Math.hypot(dx, dy); if (d >= r) continue;
      const b = BAYER8[mod(y, 8) * 8 + mod(x, 8)]; const m = kind === 'pocket' ? Math.min(r - d, (foot - y) * 3) / C.pocketFray : (r - d) / C.fray; if (rule && m < 1 && b > C.frayKeep + (1 - C.frayKeep) * m) continue; // the edge breaks up: light running out, not a line
      const o = (y - y0) * n + x - x0; const i = (y - oy) * S + x - ox; const p = ch.px[i];
      const k = kind === 'lamp' ? poolLight(d, r) : kind === 'pocket' ? 0.5 * poolLight(d, r) + 0.06 : 1.02 - d / r;
      const s = kind === 'lamp' ? (k - C.poolEdge) / (1 - C.poolEdge) : kind === 'pocket' ? (1 - d / r) * 0.5 : 0; // 1 at the lamp, 0 at the rule
      if (!(p >>> 24)) { // open air: a haze that thins outward
        if (rule) { const q = s + (b - 0.5) * 0.3; out[o] = (air[q > 0.72 ? 2 : q > 0.4 ? 1 : 0] | (Math.round(50 + 74 * s * s) << 24)) >>> 0; } else if (b < k * k * 0.3) out[o] = (air[0] | 0x90000000) >>> 0;
        continue;
      }
      if (!rule && k < b * 0.95) continue;
      const e = sc.relight.get(p); if (!e) { out[o] = p; continue; }
      const f = ch.fore[i]; const h = Math.max(0, k - 0.55) / 0.45;
      let v = kind === 'window' ? e.v * (0.42 + 0.84 * k) + 0.07 + 0.28 * h * h : kind === 'pocket' ? e.v * (0.52 + 0.9 * s) + 0.03
        : warm ? e.v * (0.72 + 1.0 * s) + 0.04 + 0.2 * s * s : e.v * (0.62 + 0.9 * s) + 0.04 + 0.24 * s * s;
      if (f && kind === 'lamp') v = Math.max(v, e.v * 0.8 + 0.08); // the playfield never sinks inside a pool
      if (f && d > 2 && facing(ch, x - ox, y - oy, -Math.round(dx / d), -Math.round(dy / d))) v += 0.34 * k; // rim
      out[o] = pick(e, warm ? e.warm : e.cold, v, b);
    }
  });
  const c = mk(n, n); c.getContext('2d').putImageData(id, 0, 0);
  return c;
}

/** Home light past the rule: the wall round the pool turns from blue night to brown at the same darkness,
 *  thinning out, and playfield edges that face the lamp catch amber. Drawn under every pool. */
function bouncePatch(sc, sheets, R, level, world, lx, ly, r) {
  const S = SCENE16.chunk; const far = r + SCENE16.bounce; const n = far * 2 + 1; const x0 = lx - far; const y0 = ly - far;
  const id = new ImageData(n, n); const out = new Uint32Array(id.data.buffer);
  overChunks(sc, sheets, R, level, world, x0, y0, x0 + n, y0 + n, (ch, ox, oy, xa, ya, xb, yb) => {
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
      const dx = x - lx; const dy = y - ly; const q = dx * dx + dy * dy; if (q >= far * far || q < (r - SCENE16.fray) ** 2) continue;
      const i = (y - oy) * S + x - ox; const f = ch.fore[i]; const p = f ? ch.px[i] : ch.shown[i]; if (!(p >>> 24)) continue;
      const d = Math.sqrt(q); const k = Math.min(1, (far - d) / SCENE16.bounce); const b = BAYER8[mod(y, 8) * 8 + mod(x, 8)];
      const e = sc.relight.get(p); if (!e) continue;
      if (f) { if (b < k * 1.1 && facing(ch, x - ox, y - oy, -Math.round(dx / d), -Math.round(dy / d))) out[(y - y0) * n + x - x0] = pick(e, e.warm, e.v * (0.5 + 0.35 * k), b); continue; }
      if (b < k * 0.85) out[(y - y0) * n + x - x0] = pick(e, e.warm, e.v * 0.8, b);
    }
  });
  const c = mk(n, n); c.getContext('2d').putImageData(id, 0, 0);
  return c;
}

/** The room as a Company beam shows it: a fan from (x, y) px, aim a, half angle, range px, each ray cut
 *  where it meets stone (the samples line of sight takes). Full light down the middle, dimmer toward the
 *  sides and the far end, where its last few px break up. Kept per source while it does not move. Returns { img, x, y } in world px. */
function beamPatch(sc, sheets, R, level, world, src, x, y, a, half, range) {
  a = Math.round(a * 700) / 700; const key = `${R.v},${x},${y},${a},${Math.round(half * 200)},${Math.round(range)},${!!world.doorsOpen}`;
  let B = R.beams.get(src); if (B && B.key === key) return B;
  const N = SCENE16.rays; const th = Math.tan(half); const reach = new Float32Array(N + 1); const ca = Math.cos(a); const sa = Math.sin(a);
  let x0 = x; let x1 = x; let y0 = y; let y1 = y;
  for (let i = 0; i <= N; i++) {
    const q = a + Math.atan(((i / N) * 2 - 1) * th); const d = rayLength(level, x / T, y / T, q, range / T, world.doorsOpen) * T;
    reach[i] = d < range - 0.01 ? d + SCENE16.intoStone : range;
    const ex = x + Math.cos(q) * reach[i]; const ey = y + Math.sin(q) * reach[i]; x0 = Math.min(x0, ex); x1 = Math.max(x1, ex); y0 = Math.min(y0, ey); y1 = Math.max(y1, ey);
  }
  if (Math.abs(sa) < half) { x0 = Math.min(x0, ca < 0 ? x - range : x0); x1 = Math.max(x1, ca > 0 ? x + range : x1); }
  x0 = Math.floor(x0); y0 = Math.floor(y0); const w = Math.ceil(x1) - x0 + 1; const h = Math.ceil(y1) - y0 + 1; const S = SCENE16.chunk;
  if (!B || B.img.width < w || B.img.height < h) { B = { img: mk(Math.max(w, B ? B.img.width : 0), Math.max(h, B ? B.img.height : 0)) }; B.g = B.img.getContext('2d', { willReadFrequently: true }); R.beams.set(src, B); }
  const id = new ImageData(B.img.width, B.img.height); const out = new Uint32Array(id.data.buffer); const W = id.width;
  const P = sc.json.palette; const air = [P.SB1, P.MN0, P.SL6].map((q) => abgr(q) & 0xffffff); const rim = abgr(P.SW1); const F = SCENE16.beamFray;
  overChunks(sc, sheets, R, level, world, x0, y0, x0 + w, y0 + h, (ch, ox, oy, xa, ya, xb, yb) => {
    let cold = null;
    for (let py = ya; py < yb; py++) for (let px = xa; px < xb; px++) {
      const dx = px + 0.5 - x; const dy = py + 0.5 - y; const f = dx * ca + dy * sa; if (f <= 1) continue;
      const u = (dy * ca - dx * sa) / (f * th); const au = u < 0 ? -u : u; if (au >= 1) continue;
      const d = Math.sqrt(dx * dx + dy * dy); const lim = reach[Math.round((u + 1) * 0.5 * N)]; if (d >= lim) continue;
      const b = BAYER8[(py & 7) * 8 + (px & 7)];
      const m = Math.min((1 - au) * f * th, range - d); if (m < F && d > 10 && b > 0.25 + 0.75 * (m / F)) continue; // the edge breaks up
      const q = 1.1 - 0.7 * au * au - 0.55 * (d / range) + (b - 0.5) * 0.42; const hi = q > 0.72 ? 2 : q > 0.34 ? 1 : 0;
      const i = (py - oy) * S + px - ox; const o = (py - y0) * W + px - x0;
      if (!(ch.px[i] >>> 24)) { out[o] = (air[hi] | ((44 + hi * 22) << 24)) >>> 0; continue; }
      if (!cold) cold = coldChunk(sc, ch);
      out[o] = ch.fore[i] && facing(ch, px - ox, py - oy, -Math.round(dx / d), -Math.round(dy / d)) ? rim : cold[hi][i];
    }
  });
  B.g.putImageData(id, 0, 0); B.key = key; B.x = x0; B.y = y0;
  return B;
}

/** Everything static in the room plus its light: call after drawBackdrop16, before set pieces. */
export function drawRoom16(ctx, sheets, world, cam, fx = null) {
  const sc = sheets.scene16; const level = world.level; sc.tick = sc.tick || 0;
  const S = SCENE16.chunk; const R = roomOf(sc, level, world); const time = fx ? fx.time : world.time || 0; const still = !fx || fx.reduced;
  const cx0 = Math.floor(cam.x / S); const cx1 = Math.floor((cam.x + VIEW_W - 1) / S); const cy0 = Math.floor(cam.y / S); const cy1 = Math.floor((cam.y + VIEW_H - 1) / S);
  const eachChunk = (fn) => { for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) fn(chunkAt(sc, sheets, R, level, world, cx, cy), cx * S - cam.x, cy * S - cam.y); };
  eachChunk((ch, x, y) => ctx.drawImage(ch.canvas, x, y));
  const seen = (x, y, r) => x + r >= 0 && y + r >= HUD_H && x - r <= VIEW_W && y - r <= VIEW_H;
  const glow = (wx, wy, r, warm, kind, foot) => { // a light that never moves, kept per room version
    if (!seen(wx - cam.x, wy - cam.y, r)) return;
    const k = `${wx},${wy},${kind}`; let p = R.glows.get(k);
    if (!p || p.v !== R.v) { p = { v: R.v, img: lampPatch(sc, sheets, R, level, world, wx, wy, r, warm, kind, foot) }; R.glows.set(k, p); }
    ctx.drawImage(p.img, wx - r - cam.x, wy - r - cam.y);
  };
  for (const b of level.facade || []) { // lit windows: home light on the stone round them, art only
    if (!b.lit || isSolid(tileAt(level, Math.floor(b.c + b.w / 2), Math.floor(b.r + b.h / 2)))) continue; // none, or behind stone
    glow(Math.round((b.c + b.w / 2) * T), Math.round((b.r + b.h / 2) * T), SCENE16.windowGlow, !sc.json.coldWindows, 'window');
  }
  const rad = Math.round(TUNING.hideLampRadius * T);
  const lampPool = (l, far = false) => {
    const lx = Math.round(l.x * T); const ly = Math.round(l.y * T); if (!seen(lx - cam.x, ly - cam.y, rad + (far ? SCENE16.bounce : 0))) return;
    const k = `${lx},${ly},${R.v},${isWarmLamp(l)}`; let p = R.lamps.get(l);
    if (!p || p.k !== k) { p = { k, img: lampPatch(sc, sheets, R, level, world, lx, ly, rad, isWarmLamp(l)), far: isWarmLamp(l) ? bouncePatch(sc, sheets, R, level, world, lx, ly, rad) : null }; R.lamps.set(l, p); }
    const im = far ? p.far : p.img; const o = im.width >> 1; ctx.drawImage(im, lx - o - cam.x, ly - o - cam.y);
  };
  for (const l of level.lamps) if (isWarmLamp(l)) lampPool(l, true); // the bounce lies under every pool
  for (const l of level.lamps) if (!isWarmLamp(l)) lampPool(l); // where circles cross, home light is drawn over the cold
  for (const t of level.miniTowers || []) { // a relit mini tower's safe pocket: the dome watchers ignore her in
    if (!t.relit || (world.time || 0) - (t.relitAt ?? -Infinity) < 1.6) continue; // the relight's own reveal plays first
    const p = miniTowerPool(t); glow(Math.round(p.x * T), Math.round(p.y * T), Math.round(p.r * T), true, 'pocket', Math.round((p.y + 0.25) * T) + 4);
  }
  for (const l of level.lamps) if (isWarmLamp(l)) lampPool(l);
  // halos: home lamps breathe, Company lamps are steady. Both end at the rule too
  ctx.globalCompositeOperation = 'lighter';
  const flare = (im, x, y, r, a) => { ctx.globalAlpha = a; ctx.drawImage(im, 0, 0, im.width, im.height, x - r, y - r, r * 2, r * 2); }; // whole halo, so its edge is always round
  level.lamps.forEach((l, i) => {
    const x = Math.round(l.x * T - cam.x); const y = Math.round(l.y * T - cam.y); if (!seen(x, y, rad)) return;
    if (isWarmLamp(l)) flare(sc.halo, x, y, rad, SCENE16.halo + (still ? 0 : SCENE16.haloFlicker * Math.sin(time * 7.3 + i * 2.1) * Math.sin(time * 3.1 + i)));
    else flare(sc.haloCold, x, y, rad, SCENE16.haloCold);
  });
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  // Company beams and flashlights: the same room, relit cold inside the shape that sees her
  const beam = (src, x, y, a, half, range) => {
    if (!seen(x - cam.x, y - cam.y, range) || guardOut(src)) return;
    const f = fearLight(src, world.time || 0, still); const reach = fearReach(src); half *= reach; range *= reach; // scared (Moonrise): short, thin and broken
    const B = beamPatch(sc, sheets, R, level, world, src, x, y, a, half, range);
    ctx.globalAlpha = f; ctx.drawImage(B.img, B.x - cam.x, B.y - cam.y); ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'lighter'; flare(sc.haloCold, Math.round(x - cam.x), Math.round(y - cam.y), 14, 0.8); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  };
  for (const s of level.searchlights || []) beam(s, s.x * T, s.y * T, s.angle, s.half, s.range * T);
  for (const g of level.guards || []) {
    if (g.state === 'tied' || g.state === 'down' || g.dazed) continue;
    const e = guardEyeOf(g); beam(g, Math.round(e.x * T), Math.round(e.y * T), g.dir > 0 ? 0 : Math.PI, TUNING.coneHalfAngle, TUNING.coneRange * T);
  }
  // mist: a thin roll on the floor she walks, two thicker ones at the room's foot
  const t = still ? 0 : time; const foot = level.rows * T - cam.y;
  mistRoll(ctx, sc, cam, t, R.floor * T - cam.y - 34, 0.5, 1.06, 0.8, VIEW_W);
  mistRoll(ctx, sc, cam, t, foot - 42, 0.6, 1.12, 1, VIEW_W); mistRoll(ctx, sc, cam, t, foot - 28, 0.5, 1.3, -0.6, VIEW_W);
}

/** The puddles in the flagstones (tools/art16/bake_rooms.py PUDDLES): a squashed, rippling mirror of
 *  what stands over them, Wren and the lamps too, and glints that slide across. Call after her. */
export function drawPuddles16(ctx, sheets, world, cam, fx = null) {
  const sc = sheets.scene16; const level = world.level; const R = sc.rooms.get(level); if (!R) return 0;
  const time = !fx || fx.reduced ? 0 : fx.time; const spots = [];
  const r0 = Math.floor((cam.y + HUD_H) / T); const r1 = Math.floor((cam.y + VIEW_H) / T); const b0 = Math.floor(cam.x / 128); const b1 = Math.floor((cam.x + VIEW_W) / 128);
  for (let r = r0; r <= r1; r++) for (let b = b0; b <= b1; b++) for (const [px, rows] of sc.json.puddles) {
    const wx = b * 128 + px; const ok = (x) => { const c = Math.floor(x / T); return tileAt(level, c, r) === '#' && !R.covered.has(`${c},${r}`) && isStandable(level, c, r, world.doorsOpen); };
    const half = Math.max(...rows); if (ok(wx) && ok(wx - half) && ok(wx + half - 1)) spots.push([wx, r * T, rows, b]);
  }
  if (!spots.length) return 0;
  const m = ctx.getTransform ? ctx.getTransform() : null;
  if (m && m.a === 1 && m.d === 1) { // one copy of the frame, then its rows; skipped while a scaled zoom step draws
    if (!sc.mirror || sc.mirror.width < VIEW_W || sc.mirror.height < VIEW_H) sc.mirror = mk(VIEW_W, VIEW_H);
    const g = sc.mirror.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(ctx.canvas, 0, 0, VIEW_W, VIEW_H, 0, 0, VIEW_W, VIEW_H);
    ctx.globalAlpha = 0.6;
    for (const [wx, y, rows] of spots) rows.forEach((q, i) => {
      const from = y - cam.y - 3 - i * 8; if (from < HUD_H) return;
      const x = wx - q - cam.x; ctx.drawImage(sc.mirror, x + Math.round(Math.sin(time * 2.6 + i * 1.7 + wx) * 1.2), from, q * 2, 1, x, y + 2 + i - cam.y, q * 2, 1);
    });
    ctx.globalAlpha = 1;
  }
  for (const [wx, y, rows, b] of spots) for (let i = 0; i < 3; i++) {
    const u = Math.sin(time * (0.7 + i * 0.35) + wx * 0.7 + i * 2.4); const w = 2 + ((i + b) & 1) * 2;
    ctx.fillStyle = i ? sc.json.palette.HL1 : sc.json.palette.HL3; ctx.fillRect(Math.round(wx + u * (rows[i + 1] - 4)) - cam.x, y + 3 + i - cam.y, w, 1);
  }
  return spots.length;
}
