// Hi-res art pipeline (M0 stub). Brook's sprites arrive later as PNG strips listed in
// art/manifest.json. Until then every sprite falls back to a placeholder coloured rect.
//
// "Hi-res": art may be authored at ART_SCALE x the logical size (1 = native 480x270 pixel
// art; 4 = 1080p-native). Frames are drawn at logical size, so the engine never changes
// when the art resolution does. Palette swap (the Lark's throat accent, Samus-style) is a
// canvas pixel remap at load: a reserved key-colour ramp is replaced per power-up.
import { SPRITE_W, SPRITE_H, TILE_PX } from './config.js';
import { WREN_SHEETS, frameBox, stripCoil, rotationKeys, rotateFrameData, artRad, gripAt, SWING_LOOK } from './wren.js';

export const ART_SCALE = 1;

/** Reserved accent key ramp painted into every Lark frame (pure hues no other art uses). */
export const ACCENT_KEY_RAMP = Object.freeze([[0, 255, 0], [0, 200, 0], [0, 150, 0]]);
/** The locked palette (STYLE-GUIDE section 3, nightlark-v3-base.hex). Warm/amber = home;
 *  cold SW = Company danger. CK0/CK1 = hub-city glow. Every placeholder colour below is one
 *  of these; base art must use only these exact values. */
export const PALETTE = Object.freeze({
  WP0: '#170F3D', WP1: '#2E1A64', WP2: '#4C2C94', WP3: '#8058D6', WP4: '#B086EE',
  WL0: '#9283D8', WL1: '#BBA8F0', WL2: '#E2CDFB', WL3: '#FBF3FF',
  WK0: '#0B0B10', WK1: '#1C1828', WK2: '#332D4A',
  WS0: '#9C6656', WS1: '#D49A82', WS2: '#F2C9AE', WH0: '#857B66', WH1: '#C4B894', WH2: '#EEE6CB',
  NV0: '#04060E', NV1: '#0B1122', NV2: '#132140', NV3: '#1E3557',
  SL0: '#0E1626', SL1: '#1A283C', SL2: '#283C56', SL3: '#3C5674', SL4: '#587896', SL5: '#86A6BF',
  TB0: '#1C1614', TB1: '#352821', TB2: '#574031', TB3: '#7A5F48', TB4: '#938662',
  FG0: '#182C36', FG1: '#365461', FG2: '#6A8A96', MN0: '#7AA2C8', MN1: '#B5D2EA',
  LG0: '#5C2E0E', LG1: '#A85A18', LG2: '#E3952C', LG3: '#FFC45E', LG4: '#FFE8AE',
  SW0: '#A3ABC7', SW1: '#E8EDF7', SW2: '#FFFFFF',
  AR0: '#4E0B17', AR1: '#991A22', AR2: '#D9322B', AR3: '#FF6B50',
  PC0: '#2B8645', PC1: '#4CC566', PC2: '#93F2A0', PR0: '#0F7F7C', PR1: '#1EC2B6', PR2: '#7DF2E6',
  PL0: '#2A5BC8', PL1: '#4C90FF', PL2: '#A2CEFF',
  PX0: '#2B2522', PX1: '#6E3A36', PX2: '#9C9483', PX3: '#CFC8B5',
  GD0: '#182124', GD1: '#2D3A3E', GD2: '#4A5C5E', GD3: '#728A87',
  UI0: '#090C13', UI1: '#242B39', UI2: '#556073', UI3: '#A4ADBB', UI4: '#EEF1F5',
  IX0: '#3A9ED6', IX1: '#8FDCFF', FX0: '#6A798B', FX1: '#8EA6BF', FX2: '#8E959E', FX3: '#C3C8CE',
  CK0: '#313B49', CK1: '#3D4A5C', HA1: '#2E2726', HA2: '#2F5A50', HA3: '#6E7466', MT1: '#B6CAD6',
});
export const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const ramp = (...ids) => Object.freeze(ids.map((id) => Object.freeze(hexToRgb(PALETTE[id]))));

/** Throat accent ramps, light/mid/dark for the key ramp above (STYLE-GUIDE "Throat accent swap").
 *  Default is the lavender (WL2/WL1/WL0); the power-up tiers are green, teal and blue. No gold,
 *  no yellow, no red (those are danger colours). */
export const DEFAULT_ACCENT_RAMP = ramp('WL2', 'WL1', 'WL0');
export const ACCENT_RAMPS = Object.freeze({
  default: DEFAULT_ACCENT_RAMP,
  common: ramp('PC2', 'PC1', 'PC0'),
  rare: ramp('PR2', 'PR1', 'PR0'),
  legendary: ramp('PL2', 'PL1', 'PL0'),
});

const P = PALETTE;
/** Placeholder colours, all from the locked palette. Purple/lavender (WP/WL) are only the Lark's.
 *  Lamp gold, searchlight white and alarm red only mean danger. */
export const PLACEHOLDER = Object.freeze({
  // the Lark: purple cloak, lavender front/throat, black mask, the eye glint, the hidden ghost rim
  lark: P.WP3, larkFront: P.WL1, larkAccent: P.WL2, larkMask: P.WK0, larkGlint: P.WL3, ghostRim: P.WP3,
  // watchmen and what they see with
  guard: P.GD2, guardDark: P.GD0, guardCap: P.GD3,
  cone: P.SW0, coneEdge: P.SW1, coneSeen: P.AR2, coneAlertEdge: P.AR3,
  searchlight: P.SW1, searchlightCore: P.SW2,
  meterBg: P.UI0, meterFill: P.AR1, bang: P.AR2, bangHi: P.AR3, bangOutline: P.UI0,
  lamp: P.LG3, lampHousing: P.LG1, lampPool: P.LG2, lampEdge: P.LG3,
  // rooms: harbor slate stone, a darker hide-able shadow stone, timber
  ground: P.SL2, groundTop: P.SL3, shadow: P.SL0, shadowTop: P.FG1,
  hideStone: P.NV3, door: P.TB1,
  wood: P.TB2, woodTop: P.TB3, woodGap: P.TB0,
  shadowWood: P.TB1, shadowWoodTop: P.FG1,
  // grapple and pickups: interact blue for rings/targets, silver loot
  reticle: P.IX1, thunk: P.FX0, prompt: P.UI4, promptBg: P.UI0,
  ring: P.SL5, ringTarget: P.IX1, rope: P.WL1,
  mote: P.SL5, note: P.PX3, exit: P.IX0, key: P.TB3, spark: P.UI4,
  sky: P.NV1, hud: P.UI4, hudDim: P.UI2, feather: P.UI4, featherLost: P.UI1,
  overlay: P.UI0, hudStrip: P.UI0, // M3: the HUD strip above the playfield
});

/** Sprite specs the renderer asks for; sizes are logical px. */
export const SPRITES = Object.freeze({
  lark: { w: SPRITE_W, h: SPRITE_H, color: PLACEHOLDER.lark },
  guard: { w: SPRITE_W, h: SPRITE_H, color: PLACEHOLDER.guard },
  tile: { w: TILE_PX, h: TILE_PX, color: PLACEHOLDER.ground },
});

/** Replace exact RGB matches in RGBA pixel data. map: [[fromRGB, toRGB], ...]. Pure-ish:
 *  mutates and returns `data` (a Uint8ClampedArray or plain array). Alpha is kept. */
export function remapColors(data, map) {
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    for (const [from, to] of map) {
      if (data[i] === from[0] && data[i + 1] === from[1] && data[i + 2] === from[2]) {
        data[i] = to[0]; data[i + 1] = to[1]; data[i + 2] = to[2];
        break;
      }
    }
  }
  return data;
}

/** Build the remap list from the key ramp to an accent ramp. */
export function accentMap(ramp = DEFAULT_ACCENT_RAMP) {
  return ACCENT_KEY_RAMP.map((k, i) => [k, ramp[Math.min(i, ramp.length - 1)]]);
}

/** Merge Brook's working manifests into the engine manifest, for a LOCAL look-test build only
 *  (tools/build-beta.mjs --local-art). base: art/manifest.json ({sprites}); extras: Brook's
 *  art/in/manifest.json ({sprites}) and art/in/manifest-swing-proposal.json ({entries}), whose
 *  `file`s are relative to art/in/. A name already in base keeps base's entry; later extras
 *  never override earlier ones. Every key is copied as-is (frameNames, fps, grip, tailAnchor,
 *  ownsCloak, ledgeHand...), so nothing is hand-copied. Returns a new object; inputs untouched. */
export function mergeManifests(base, ...extras) {
  const out = { ...base, sprites: [...((base && base.sprites) || [])] };
  const have = new Set(out.sprites.map((s) => s.name));
  for (const m of extras) for (const s of (m && (m.sprites || m.entries)) || []) {
    if (!s || !s.name || have.has(s.name)) continue;
    have.add(s.name); out.sprites.push({ ...s, file: 'in/' + s.file });
  }
  return out;
}

/** Load art/manifest.json entries (browser). Missing files are fine: placeholders stay.
 *  Sheets flagged accentKey get the key ramp remapped to the default accent at load, and the
 *  Wren strips get two derived copies (never written back to the art files): `noCoil` (the
 *  hemp coil cleared, for while the line is out) and `lit` (an LG2 silhouette for lamp light). */
export async function loadArt(baseUrl = './art/') {
  const sheets = {};
  try {
    const res = await fetch(`${baseUrl}manifest.json`);
    const manifest = await res.json();
    await Promise.all((manifest.sprites || []).map((s) => new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { try { sheets[s.name] = prepareSheet(img, s); } catch { sheets[s.name] = { img, ...s }; } resolve(); };
      img.onerror = () => resolve();
      img.src = `${baseUrl}${s.file}`;
    })));
    const kits = await Promise.all((manifest.kits || []).map(async (f) => {
      try {
        const json = await (await fetch(`${baseUrl}${f}`)).json();
        const dir = f.includes('/') ? f.slice(0, f.lastIndexOf('/') + 1) : '';
        const img = await new Promise((resolve) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = () => resolve(null); im.src = `${baseUrl}${dir}${json.atlas}`; });
        return img ? { json, img } : null;
      } catch { return null; }
    }));
    const kit = kitIndex(kits.filter(Boolean));
    if (kit) sheets.kit = kit;
    if (manifest.skyline) {
      try { sheets.skyline = await (await fetch(`${baseUrl}${manifest.skyline}`)).json(); } catch { /* optional */ }
    }
    if (manifest.miniTower) {
      try { sheets.miniTower = await (await fetch(`${baseUrl}${manifest.miniTower}`)).json(); } catch { /* optional */ }
    }
  } catch { /* no manifest yet: placeholders */ }
  return sheets;
}

/** Brook's tower kit atlases (art/in/kit-harbor-*.json + .png, ATLAS-SPEC): one lookup of every
 *  cell by id (and by each alias), { img, x, y, w, h, layer, ...his cell fields }. x, y are the
 *  art box in the atlas (the 1 px extrusion is outside it). null when nothing loaded: the
 *  placeholder draws stay (js/kit/draw.js). */
export function kitIndex(list) {
  const cells = {};
  for (const { json, img } of list || []) for (const c of json.cells || []) {
    const cell = { ...c, img, layer: json.layer };
    cells[c.id] = cell;
    for (const al of c.aliases || []) if (!cells[al]) cells[al] = cell;
  }
  return Object.keys(cells).length ? { cells } : null;
}

/** STYLE-GUIDE §4 Hidden / crouch-hide §6.1: value ×0.5 + 50% desaturation, alpha kept.
 *  Used once at load to build sheet.dim (same pattern as sheet.lit). Engine-layer may go
 *  off-palette; source PNGs stay on-palette. */
export function dimHidden(data) {
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    let r = data[i], g = data[i + 1], b = data[i + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    r = r + (y - r) * 0.5;
    g = g + (y - g) * 0.5;
    b = b + (y - b) * 0.5;
    data[i] = (r * 0.5 + 0.5) | 0;
    data[i + 1] = (g * 0.5 + 0.5) | 0;
    data[i + 2] = (b * 0.5 + 0.5) | 0;
  }
}

const tints = new WeakMap(); // strip -> { palette id: its silhouette }
/** A one-colour silhouette of a loaded strip (rims and body tints, render.js), made on first use and
 *  kept per strip and colour. null without a DOM. */
export function tintSilhouette(src, id) {
  if (!src || typeof document === 'undefined') return null;
  let by = tints.get(src); if (!by) { by = {}; tints.set(src, by); }
  if (id in by) return by[id];
  let c = null;
  try {
    c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    const x = c.getContext('2d');
    x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = PALETTE[id]; x.fillRect(0, 0, c.width, c.height);
  } catch { c = null; }
  by[id] = c;
  return c;
}
export const rimSilhouette = (src) => tintSilhouette(src, 'LG3');

/** Buff halo (STYLE-GUIDE v3.3 sec 4 (1)): LG2 pixels outside her silhouette only, HALO_PAD px of
 *  room round each frame. Reach 4 px at the hood down to 2 at the hem (WARM_GLOW), full at the edge
 *  and fading outward. Pure: RGBA in, RGBA of a horizontal strip of padded frames out. */
export const HALO_PAD = 4;
export function haloData(data, width, fw, fh, frames, cols = frames, pad = HALO_PAD) {
  const w = fw + pad * 2; const h = fh + pad * 2; const W = w * frames;
  const out = new Uint8ClampedArray(W * h * 4); const rgb = hexToRgb(PALETTE.LG2);
  for (let f = 0; f < frames; f++) {
    const x0 = (f % cols) * fw; const y0 = Math.floor(f / cols) * fh;
    const solid = (x, y) => x >= 0 && y >= 0 && x < fw && y < fh && data[((y0 + y) * width + x0 + x) * 4 + 3] > 0;
    let top = fh; let bot = -1;
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) if (solid(x, y)) { if (y < top) top = y; bot = y; }
    if (bot < 0) continue;
    for (let y = -pad; y < fh + pad; y++) {
      const k = Math.max(0, Math.min(1, (y - top) / Math.max(1, bot - top)));
      const reach = Math.round(4 - 2 * k);
      for (let x = -pad; x < fw + pad; x++) {
        if (solid(x, y)) continue;
        let d = Infinity;
        for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) if (solid(x + dx, y + dy)) d = Math.min(d, Math.hypot(dx, dy));
        if (d > reach) continue;
        const o = ((y + pad) * W + f * w + x + pad) * 4;
        out[o] = rgb[0]; out[o + 1] = rgb[1]; out[o + 2] = rgb[2];
        out[o + 3] = Math.round(255 * (1 - (d - 1) / reach));
      }
    }
  }
  return { data: out, w: W, h };
}
const halos = new WeakMap();
function bakeHalo(src, fw, fh, frames, cols, pad) {
  try {
    let from = src;
    if (!from.getContext) { from = document.createElement('canvas'); from.width = src.width; from.height = src.height; from.getContext('2d').drawImage(src, 0, 0); }
    const id = from.getContext('2d').getImageData(0, 0, src.width, src.height);
    const r = haloData(id.data, src.width, fw, fh, frames, cols, pad);
    const c = document.createElement('canvas'); c.width = r.w; c.height = r.h;
    c.getContext('2d').putImageData(new ImageData(r.data, r.w, r.h), 0, 0);
    return c;
  } catch { return null; }
}
/** The halo of a strip copy (base or noCoil) as a sheet that draws like the strip itself (pivot moved
 *  by the padding). Baked on first use, kept per copy. null without a DOM. */
export function haloSheet(sheet, src) {
  if (!src || typeof document === 'undefined') return null;
  if (halos.has(src)) return halos.get(src);
  const n = Math.max(1, sheet.frames || 1);
  const img = bakeHalo(src, sheet.frameW * ART_SCALE, sheet.frameH * ART_SCALE, n, sheet.cols || n, HALO_PAD);
  const [px, py] = sheet.pivot || [sheet.frameW / 2, sheet.frameH - 1];
  const s = img ? { img, frameW: sheet.frameW + HALO_PAD * 2, frameH: sheet.frameH + HALO_PAD * 2, frames: n, pivot: [px + HALO_PAD, py + HALO_PAD] } : null;
  halos.set(src, s);
  return s;
}
/** The halo of a cached rotated swing frame: same size (it already has rotPad margin). */
export function haloOfRotated(src) {
  if (!src || typeof document === 'undefined') return null;
  if (!halos.has(src)) halos.set(src, bakeHalo(src, src.width, src.height, 1, 1, 0));
  return halos.get(src);
}

const COIL_RGB = ['WH0', 'WH1', 'WH2'].map((id) => hexToRgb(PALETTE[id]));
export function prepareSheet(img, spec) {
  const sheet = { img, ...spec };
  if (typeof document === 'undefined' || !(spec.accentKey || WREN_SHEETS.includes(spec.name))) return sheet;
  const mk = () => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; return c; };
  const base = mk(); const bx = base.getContext('2d');
  bx.drawImage(img, 0, 0);
  const id = bx.getImageData(0, 0, img.width, img.height);
  if (spec.accentKey) { remapColors(id.data, accentMap()); bx.putImageData(id, 0, 0); }
  sheet.img = base;
  const makeDim = (src) => {
    const d = mk(); const dx = d.getContext('2d');
    dx.drawImage(src, 0, 0);
    const dimId = dx.getImageData(0, 0, img.width, img.height);
    dimHidden(dimId.data);
    dx.putImageData(dimId, 0, 0);
    return d;
  };
  if (WREN_SHEETS.includes(spec.name)) {
    const nc = mk(); const ndata = new ImageData(stripCoil(id.data, img.width, COIL_RGB), img.width, img.height);
    nc.getContext('2d').putImageData(ndata, 0, 0);
    sheet.noCoil = nc;
    const lit = mk(); const lx = lit.getContext('2d');
    lx.drawImage(base, 0, 0); lx.globalCompositeOperation = 'source-in'; lx.fillStyle = PALETTE.LG2; lx.fillRect(0, 0, img.width, img.height);
    sheet.lit = lit;
    const litNc = mk(); const ln = litNc.getContext('2d');
    ln.drawImage(nc, 0, 0); ln.globalCompositeOperation = 'source-in'; ln.fillStyle = PALETTE.LG2; ln.fillRect(0, 0, img.width, img.height);
    sheet.litNoCoil = litNc;
    sheet.dim = makeDim(base);
    sheet.dimNoCoil = makeDim(nc);
  }
  if (!sheet.lit) { // motion strips: a lamp-lit silhouette too, so a lit Wren reads the same in every pose
    const lit = mk(); const lx = lit.getContext('2d');
    lx.drawImage(base, 0, 0); lx.globalCompositeOperation = 'source-in'; lx.fillStyle = PALETTE.LG2; lx.fillRect(0, 0, img.width, img.height);
    sheet.lit = lit;
  }
  if (!sheet.dim) { // hide strips + motion: solid hidden look (value×0.5 + 50% desat)
    sheet.dim = makeDim(base);
  }
  if (ROTATE_SHEETS.includes(spec.name) && SWING_LOOK.rotateArt) buildRotCache(sheet, mk);
  return sheet;
}

/** Sheets the engine may turn by the swing rotation rule (STYLE-GUIDE §5). */
export const ROTATE_SHEETS = Object.freeze(['lark-swing']);
/** Load-time cache: every (frame, leftover) the swing can show, turned about the grip with
 *  nearest-neighbour sampling, as a base copy and a lamp-lit silhouette. */
function buildRotCache(sheet, mk) {
  const angles = sheet.angleDeg || SWING_LOOK.baked; if (!gripAt(sheet, 0)) return;
  const fw = sheet.frameW * ART_SCALE; const fh = sheet.frameH * ART_SCALE;
  const src = sheet.noCoil || sheet.img;
  const all = src.getContext ? src.getContext('2d').getImageData(0, 0, src.width, src.height) : null; if (!all) return;
  sheet.rotCache = new Map();
  for (const k of rotationKeys(angles)) {
    const g = gripAt(sheet, k.frame); const one = new Uint8ClampedArray(fw * fh * 4);
    for (let y = 0; y < fh; y++) one.set(all.data.subarray(((y * all.width) + k.frame * fw) * 4, ((y * all.width) + k.frame * fw + fw) * 4), y * fw * 4);
    const r = rotateFrameData(one, fw, fh, [g[0] * ART_SCALE, g[1] * ART_SCALE], artRad(k.leftover), SWING_LOOK.rotPad * ART_SCALE);
    const c = document.createElement('canvas'); c.width = r.w; c.height = r.h;
    c.getContext('2d').putImageData(new ImageData(r.data, r.w, r.h), 0, 0);
    const lit = document.createElement('canvas'); lit.width = r.w; lit.height = r.h; const lx = lit.getContext('2d');
    lx.drawImage(c, 0, 0); lx.globalCompositeOperation = 'source-in'; lx.fillStyle = PALETTE.LG2; lx.fillRect(0, 0, r.w, r.h);
    sheet.rotCache.set(k.key, { base: c, lit, w: r.w / ART_SCALE, h: r.h / ART_SCALE, grip: [r.grip[0] / ART_SCALE, r.grip[1] / ART_SCALE] });
  }
}

/** Source rect of a frame in a strip or grid sheet. */
export function frameSrc(sheet, frame) {
  const fw = (sheet.frameW || 16) * ART_SCALE;
  const fh = (sheet.frameH || 16) * ART_SCALE;
  const n = Math.max(1, sheet.frames || 1);
  const i = ((frame % n) + n) % n;
  const cols = sheet.cols || (sheet.layout === 'grid' ? Math.max(1, sheet.cols || n) : n);
  return { sx: (i % cols) * fw, sy: Math.floor(i / cols) * fh, fw, fh };
}

/** Draw one frame of a loaded sheet with its pivot at (x, y) logical px; face < 0 mirrors.
 *  img: which copy of the strip (default the remapped base). */
export function drawFrame(ctx, sheet, frame, x, y, face = 1, img = sheet.img) {
  const b = frameBox(sheet, x, y, face);
  const { sx, sy, fw, fh } = frameSrc(sheet, frame);
  const im = img || sheet.img;
  if (!im) return b;
  if (face < 0) {
    ctx.save(); ctx.translate(b.left + b.w, b.top); ctx.scale(-1, 1);
    ctx.drawImage(im, sx, sy, fw, fh, 0, 0, b.w, b.h);
    ctx.restore();
  } else ctx.drawImage(im, sx, sy, fw, fh, b.left, b.top, b.w, b.h);
  return b;
}

/** Draw one frame with its top-left at (left, top) logical px (a pose that places its own box,
 *  e.g. the ledge climb); face < 0 mirrors inside the box. */
export function drawFrameBox(ctx, sheet, frame, left, top, face = 1, img = sheet.img) {
  const { sx, sy, fw, fh } = frameSrc(sheet, frame);
  const im = img || sheet.img;
  if (!im) return;
  if (face < 0) {
    ctx.save(); ctx.translate(left + sheet.frameW, top); ctx.scale(-1, 1);
    ctx.drawImage(im, sx, sy, fw, fh, 0, 0, sheet.frameW, sheet.frameH);
    ctx.restore();
  } else ctx.drawImage(im, sx, sy, fw, fh, left, top, sheet.frameW, sheet.frameH);
}

/** Blit a frame with its top-left at (left, top). */
export function blitFrame(ctx, sheet, frame, left, top, img = sheet.img) {
  if (!sheet || !img) return;
  const { sx, sy, fw, fh } = frameSrc(sheet, frame);
  ctx.drawImage(img, sx, sy, fw, fh, Math.round(left), Math.round(top), sheet.frameW, sheet.frameH);
}

/** Draw a sprite frame with feet at (x, y) logical px, or its placeholder rect. */
export function drawSprite(ctx, sheets, name, frame, x, y, opts = {}) {
  const spec = SPRITES[name] || { w: 16, h: 16, color: '#ff00ff' };
  const w = opts.w ?? spec.w;
  const h = opts.h ?? spec.h;
  const sheet = sheets && sheets[name];
  const left = Math.round(x - w / 2);
  const top = Math.round(y - h);
  if (sheet) {
    const fw = sheet.frameW * ART_SCALE;
    const fh = sheet.frameH * ART_SCALE;
    ctx.drawImage(sheet.img, (frame % sheet.frames) * fw, 0, fw, fh, left, top, w, h);
    return;
  }
  ctx.fillStyle = opts.color || spec.color;
  ctx.fillRect(left, top, w, h);
}
