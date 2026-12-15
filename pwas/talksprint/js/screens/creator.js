// Speaker creator: face/hair/outfit from the photo library (chroma-keyed) over canvas-drawn
// backgrounds; mask-based clothing (outer / inner top) and hair colours, glasses overlays, solid /
// gradient / custom backgrounds, randomize; name/persona/voice. Works in placeholder mode without photos.
// © 2026 Superdooperman
import { h, btn, topbar, toast, confirmDialog, initials, put, swap } from '../ui.js';
import * as store from '../store.js';
import { createColorPicker, hexToHsl, hslCss } from '../ui/color-picker.js';

const SIZE = 256;
const libCache = new Map();

export const BACKGROUNDS = [
  { id: 'cafe', label: 'Café' }, { id: 'seoul', label: 'Seoul night' }, { id: 'campus', label: 'Campus' },
  { id: 'studio', label: 'Studio' }, { id: 'hanriver', label: 'Han river sunset' }, { id: 'plain', label: 'Plain' },
  { id: 'sand', label: 'Sand', solid: '#E9DCC9' }, { id: 'sky', label: 'Sky', solid: '#BFDDF2' }, { id: 'sage', label: 'Sage', solid: '#B7CDB0' },
  { id: 'blush', label: 'Blush', solid: '#F3C9C4' }, { id: 'slate', label: 'Slate', solid: '#5B6577' }, { id: 'charcoal', label: 'Charcoal', solid: '#2E2B33' },
  { id: 'sunset', label: 'Warm sunset', grad: ['#FFD27A', '#FF8A5B', '#C9577A'] }, { id: 'ocean', label: 'Ocean', grad: ['#7FE0E8', '#2D7DD2', '#1D2A6A'] },
  { id: 'mint', label: 'Mint', grad: ['#F1FFF8', '#A8E6CF', '#5CBFA0'] }, { id: 'lilac', label: 'Lilac', grad: ['#FBF4FF', '#D7C2F5', '#9F86D9'] },
  { id: 'custom', label: 'Custom colour' },
];
export const GLASSES = [
  { id: 'none', label: 'None' }, { id: 'round', label: 'Round wire' }, { id: 'rect', label: 'Black frames' },
  { id: 'cateye', label: 'Cat-eye' }, { id: 'aviator', label: 'Aviator' },
];
const CLOTH_PRESETS = [
  ['Navy', '#22335C'], ['Burgundy', '#7A2335'], ['Forest', '#2F5D45'], ['Mustard', '#D6A12B'], ['Camel', '#B98A5A'], ['Charcoal', '#3A3A40'],
  ['Dusty rose', '#C98B8F'], ['Sky blue', '#86B7E0'], ['Olive', '#6E7442'], ['Coral', '#FF6B4A'], ['Lavender', '#A996D6'], ['Cream', '#EFE3CC'],
].map(([label, color]) => ({ label, color }));
const HAIR_PRESETS = [
  ['Natural black', { h: 30, s: 0.15, l: 0.08 }], ['Dark brown', { h: 25, s: 0.45, l: 0.2 }], ['Chestnut', { h: 20, s: 0.55, l: 0.32 }],
  ['Ash brown', { h: 30, s: 0.15, l: 0.38 }], ['Honey blonde', { h: 38, s: 0.6, l: 0.6 }], ['Platinum', { h: 45, s: 0.18, l: 0.82 }],
  ['Rose pink', { h: 340, s: 0.55, l: 0.65 }], ['Lavender', { h: 270, s: 0.4, l: 0.66 }], ['Teal', { h: 180, s: 0.5, l: 0.38 }],
].map(([label, color]) => ({ label, color }));
const BG_PRESETS = [['Warm white', '#FBF4EA'], ['Butter', '#FFE7A3'], ['Peach', '#FFC9AE'], ['Teal', '#1FA39A'], ['Indigo', '#3B3F8C'], ['Ink', '#1F1B2D']]
  .map(([label, color]) => ({ label, color }));
const COLORS = ['#FF6B4A', '#1FA39A', '#6C5CE7', '#E1A100', '#D6456E', '#2D7DD2', '#3A8F5C', '#8E6C4E'];

export async function loadLibrary(mod) {
  if (libCache.has(mod.code)) return libCache.get(mod.code);
  const creator = (mod.speakersDoc && mod.speakersDoc.creator) || {};
  const manifest = creator.manifest || 'speakers/gen/index.json';
  let lib = null;
  try {
    const r = await fetch(mod.url(manifest), { cache: 'no-cache' });
    if (r.ok) { const j = await r.json(); if (j && j.available !== false && j.files && Object.keys(j.files).length) lib = j; }
  } catch (e) { /* placeholder mode */ }
  if (lib) lib.chroma = lib.chroma || creator.chroma || '#00B140';
  libCache.set(mod.code, lib);
  return lib;
}

function fileFor(lib, r, expr) {
  if (!lib || !r.face) return null;
  const f = lib.files;
  const exact = `${r.face}/${r.hair}_${r.outfit}_${expr}`;
  if (f[exact]) return f[exact];
  const keys = Object.keys(f).filter((k) => k.startsWith(r.face + '/'));
  const score = (k, e) => {
    const [, rest] = k.split('/'); const parts = rest.split('_');
    const ex = parts.slice(2).join('_');
    if (ex !== e) return -1;
    return (parts[0] === r.hair ? 2 : 0) + (parts[1] === r.outfit ? 1 : 0);
  };
  for (const e of [expr, 'neutral']) {
    let best = null, bs = -1;
    for (const k of keys) { const s = score(k, e); if (s > bs) { bs = s; best = k; } }
    if (best) return f[best];
  }
  return keys.length ? f[keys[0]] : null;
}

const imgCache = new Map();
function loadImg(src) {
  if (imgCache.has(src)) return imgCache.get(src);
  const pr = new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error('img')); i.src = src; });
  imgCache.set(src, pr);
  pr.catch(() => imgCache.delete(src));
  return pr;
}

// ---------- backgrounds ----------
function drawBg(g, id, color, custom) {
  const W = SIZE, H = SIZE;
  const def = BACKGROUNDS.find((b) => b.id === id);
  const lin = (stops, x0 = 0, y0 = 0, x1 = 0, y1 = H) => { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; };
  const blob = (x, y, r, c) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); };
  if (id === 'cafe') {
    g.fillStyle = lin([[0, '#6b4a33'], [1, '#2e1f16']]); g.fillRect(0, 0, W, H);
    [[40, 60, 60, 'rgba(255,200,120,.55)'], [200, 40, 70, 'rgba(255,220,150,.5)'], [130, 120, 50, 'rgba(255,170,90,.35)'], [230, 170, 60, 'rgba(200,140,90,.4)'], [20, 200, 70, 'rgba(160,110,70,.4)']].forEach((b) => blob(...b));
    g.fillStyle = 'rgba(40,25,15,.55)'; g.fillRect(0, H * 0.78, W, H * 0.22);
  } else if (id === 'seoul') {
    g.fillStyle = lin([[0, '#0c1236'], [0.6, '#2a1d5c'], [1, '#5a2a6b']]); g.fillRect(0, 0, W, H);
    const cols = ['rgba(255,107,74,.7)', 'rgba(31,163,154,.7)', 'rgba(255,194,75,.7)', 'rgba(140,120,255,.7)'];
    for (let i = 0; i < 26; i++) blob((i * 53) % W, 60 + ((i * 97) % 160), 10 + (i % 4) * 6, cols[i % 4]);
    g.fillStyle = 'rgba(10,10,30,.75)';
    for (let x = 0; x < W; x += 22) { const bh = 40 + ((x * 37) % 70); g.fillRect(x, H - bh, 18, bh); }
  } else if (id === 'campus') {
    g.fillStyle = lin([[0, '#9fd3f0'], [0.55, '#dff0f7'], [0.56, '#7fb069'], [1, '#4f7d43']]); g.fillRect(0, 0, W, H);
    g.fillStyle = '#c96f4a'; g.fillRect(30, 70, 196, 75); g.fillStyle = '#a95a3a'; g.fillRect(30, 70, 196, 10);
    g.fillStyle = 'rgba(255,255,255,.75)'; for (let x = 42; x < 220; x += 26) for (let y = 88; y < 140; y += 22) g.fillRect(x, y, 14, 12);
    blob(20, 120, 50, 'rgba(60,120,60,.8)'); blob(240, 110, 55, 'rgba(60,120,60,.8)');
  } else if (id === 'studio') {
    g.fillStyle = lin([[0, '#ffe2cf'], [1, '#ffb59e']], 0, 0, W, H); g.fillRect(0, 0, W, H);
    blob(W * 0.5, H * 0.35, 150, 'rgba(255,255,255,.65)');
  } else if (id === 'hanriver') {
    g.fillStyle = lin([[0, '#ffb35c'], [0.45, '#ff7a59'], [0.62, '#c9577a'], [0.63, '#3b4f7a'], [1, '#1d2a4a']]); g.fillRect(0, 0, W, H);
    blob(W * 0.62, H * 0.58, 46, 'rgba(255,240,180,.95)');
    g.fillStyle = 'rgba(30,30,50,.7)'; g.fillRect(0, H * 0.6, W, 6);
    for (let x = 0; x < W; x += 30) g.fillRect(x, H * 0.6 - 10, 3, 12);
    g.fillStyle = 'rgba(255,230,170,.35)'; for (let y = H * 0.66; y < H; y += 9) g.fillRect(W * 0.62 - 30 + ((y * 7) % 18), y, 60 - ((y * 3) % 20), 2);
  } else if (def && def.solid) {
    g.fillStyle = def.solid; g.fillRect(0, 0, W, H);
    blob(W * 0.5, H * 0.32, 170, 'rgba(255,255,255,.14)');
  } else if (def && def.grad) {
    g.fillStyle = lin(def.grad.map((c, i, a) => [i / (a.length - 1), c]), 0, 0, W * 0.35, H); g.fillRect(0, 0, W, H);
    blob(W * 0.5, H * 0.3, 160, 'rgba(255,255,255,.18)');
  } else if (id === 'custom' && custom) {
    g.fillStyle = hslCss(custom); g.fillRect(0, 0, W, H);
    blob(W * 0.5, H * 0.32, 170, 'rgba(255,255,255,.12)');
  } else {
    g.fillStyle = color || '#efe6da'; g.fillRect(0, 0, W, H);
  }
}

function parseHex(hex) { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); const n = parseInt(m ? m[1] : '00B140', 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let hh = 0, s = 0; const l = (mx + mn) / 2;
  if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); hh = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh /= 6; }
  return [hh, s, l];
}
function hslToRgb(hh, s, l) {
  if (!s) { const v = Math.round(l * 255); return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t) => { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [Math.round(f(hh + 1 / 3) * 255), Math.round(f(hh) * 255), Math.round(f(hh - 1 / 3) * 255)];
}

/**
 * Chroma-key the green to transparent and optionally tint the clothing region.
 * tint: library hint for the outfit — {mode:'light'|'midgray', region:[y0,y1]} colorizes low-saturation
 * fabric; {mode:'mask', colorize} recolors only the outer garment using a per-image mask built at
 * conversion time (tools/content/build_gen.py); null = outfit not tintable; undefined = generic hue rotation.
 */
function keyAndTint(img, chroma, hue, tint, maskImg) {
  const c = document.createElement('canvas'); c.width = SIZE; c.height = SIZE;
  const g = c.getContext('2d', { willReadFrequently: true });
  const s = Math.max(SIZE / img.width, SIZE / img.height);
  const w = img.width * s, hh = img.height * s;
  g.drawImage(img, (SIZE - w) / 2, SIZE - hh, w, hh);
  const data = g.getImageData(0, 0, SIZE, SIZE);
  const d = data.data;
  const [kr, kg, kb] = parseHex(chroma);
  const region = tint && Array.isArray(tint.region) ? tint.region : [0.65, 1];
  const tintFrom = Math.floor(SIZE * region[0]), tintTo = Math.ceil(SIZE * region[1]);
  let rot = tint === null ? 0 : ((+hue || 0) % 360) / 360;
  const colorize = !!(tint && (tint.mode === 'light' || tint.mode === 'midgray'));
  let mask = null;
  if (tint && tint.mode === 'mask') {
    if (!maskImg || !rot) { rot = 0; } else {
    const mc = document.createElement('canvas'); mc.width = SIZE; mc.height = SIZE;
    const mg = mc.getContext('2d', { willReadFrequently: true });
    mg.drawImage(maskImg, (SIZE - w) / 2, SIZE - hh, w, hh);
    mask = mg.getImageData(0, 0, SIZE, SIZE).data;
    }
  }
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], gg = d[i + 1], b = d[i + 2];
    const dist = Math.sqrt((r - kr) ** 2 + (gg - kg) ** 2 + (b - kb) ** 2);
    const greenness = gg - Math.max(r, b);
    if (greenness > 40 && dist < 150) { d[i + 3] = 0; continue; }
    if (greenness > 12 && dist < 200) { // soft edge + despill
      d[i + 3] = Math.round(d[i + 3] * Math.min(1, Math.max(0, (dist - 90) / 110)));
      d[i + 1] = Math.max(r, b) + Math.round(greenness * 0.25);
    }
    if (mask) {
      const wgt = mask[i] / 255;
      if (wgt > 0.02 && d[i + 3] > 0) {
        const [H, S, L] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
        const [nr, ng, nb] = tint.colorize ? hslToRgb(rot, 0.5, L) : hslToRgb((H + rot) % 1, S, L);
        d[i] = Math.round(d[i] * (1 - wgt) + nr * wgt); d[i + 1] = Math.round(d[i + 1] * (1 - wgt) + ng * wgt); d[i + 2] = Math.round(d[i + 2] * (1 - wgt) + nb * wgt);
      }
      continue;
    }
    const row = (i / 4 / SIZE) | 0;
    if (rot && row >= tintFrom && row < tintTo && d[i + 3] > 0) {
      const [H, S, L] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
      if (colorize) {
        if (S < 0.2 && L > 0.18) { const [nr, ng, nb] = hslToRgb(rot, 0.5, Math.min(L, 0.82)); d[i] = nr; d[i + 1] = ng; d[i + 2] = nb; }
      } else if (S > 0.12) { const [nr, ng, nb] = hslToRgb((H + rot) % 1, S, L); d[i] = nr; d[i + 1] = ng; d[i + 2] = nb; }
    }
  }
  g.putImageData(data, 0, 0);
  return c;
}

/** Per-face tint rule (new library format) with fallback to the old per-outfit map. */
function tintFor(lib, recipe) {
  if (!lib || !lib.tint) return undefined;
  const byFace = lib.tint[recipe.face];
  if (byFace && typeof byFace === 'object' && !('mode' in byFace) && recipe.outfit in byFace) return byFace[recipe.outfit];
  return lib.tint[recipe.outfit];
}
/** Hair tint availability for a face (and, optionally, one hairstyle): {available, weak, bald}. Missing data = available, not weak.
 *  hairTint[face].off lists the hairstyle ids with no hair to tint (a bald style): the hair colour is hidden and ignored for them. */
export function hairRuleFor(lib, face, hair) {
  const r = lib && lib.hairTint && lib.hairTint[face];
  const bald = !!(r && hair && Array.isArray(r.off) && r.off.includes(hair));
  return { available: !bald && (!r || r.available !== false), weak: !!(r && r.weak), bald };
}
const usesNewColors = (r) => !!(r && (r.outerColor || r.innerColor || r.hairColor));

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** Map lightness so the region's mean lands on `t` while keeping the shading around it (folds, highlights). */
function relLight(L, mean, t) {
  const m = Math.min(0.96, Math.max(0.04, mean));
  return clamp01(t <= m ? L * (t / m) : 1 - (1 - L) * ((1 - t) / (1 - m)));
}

/**
 * Recolor garments / hair using the per-photo RGB mask (R = outer garment, G = inner top, B = hair; soft 0..255).
 * jobs: [{ch: 0|1|2, kind: 'cloth'|'hair', color:{h,s,l}, colorize, weak, maxL}]
 */
function recolor(c, maskImg, rect, jobs) {
  const g = c.getContext('2d', { willReadFrequently: true });
  const data = g.getImageData(0, 0, SIZE, SIZE), d = data.data;
  const mc = document.createElement('canvas'); mc.width = SIZE; mc.height = SIZE;
  const mg = mc.getContext('2d', { willReadFrequently: true });
  mg.drawImage(maskImg, rect.x, rect.y, rect.w, rect.h);
  const m = mg.getImageData(0, 0, SIZE, SIZE).data;
  // region statistics (weighted mean lightness / saturation) so shading is kept relative to the garment's own tone
  for (const j of jobs) {
    let sw = 0, sl = 0, ss = 0;
    for (let i = 0; i < d.length; i += 4) {
      const w = m[i + j.ch] / 255;
      if (w < 0.5 || d[i + 3] < 128) continue;
      const [, S, L] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
      sw += w; sl += L * w; ss += S * w;
    }
    j.meanL = sw ? sl / sw : 0.5; j.meanS = sw ? ss / sw : 0.2;
  }
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    for (const j of jobs) {
      let w = m[i + j.ch] / 255;
      if (w < 0.02) continue;
      const [, S, L] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
      const p = j.color;
      let nh = p.h / 360, ns, nl;
      if (j.kind === 'hair') {
        // luminosity-preserving: pull the hair's mean tone toward the preset (lifts dark hair, darkens light hair) and keep texture
        const t = j.meanL + (p.l - j.meanL) * 0.85;
        nl = relLight(L, j.meanL, t);
        nl = Math.max(nl, Math.min(L * 0.5 + p.l * 0.6 * 0.5, nl + 0.12)); // gentle "dodge" so strands stay visible
        ns = clamp01(p.s * (0.75 + 0.25 * Math.min(2, S / Math.max(0.05, j.meanS))));
        w *= j.weak ? 0.7 : 0.9;
      } else {
        nl = Math.min(j.maxL, relLight(L, j.meanL, Math.min(p.l, j.maxL)));
        ns = j.colorize ? p.s : clamp01(p.s * (0.7 + 0.3 * Math.min(2, S / Math.max(0.05, j.meanS))));
        if (j.weak) w *= 0.85;
      }
      const [nr, ng, nb] = hslToRgb(nh, ns, nl);
      d[i] = Math.round(d[i] * (1 - w) + nr * w); d[i + 1] = Math.round(d[i + 1] * (1 - w) + ng * w); d[i + 2] = Math.round(d[i + 2] * (1 - w) + nb * w);
    }
  }
  g.putImageData(data, 0, 0);
  return c;
}

/**
 * Glasses overlay, positioned from the library eye anchors. Source space is 1024px: eyes at x 427.7 / 596.3
 * (interocular 168.6) on the eye line (eye_line_y_percent). rect = where the photo was drawn on the canvas.
 */
export function drawGlasses(g, style, rect, anchor) {
  if (!style || style === 'none') return;
  const a = anchor || {};
  const cxF = (+a.image_center_x || 512) / 1024, eyF = (+a.eye_line_y_percent || 40) / 100;
  const d = (168.6 / 1024) * rect.w;
  const cx = rect.x + cxF * rect.w, ey = rect.y + eyF * rect.h;
  const eyes = [[cx - d / 2, ey, -1], [cx + d / 2, ey, 1]]; // [x, y, outward direction]
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  const temples = (half, dy, color, lw) => {
    g.strokeStyle = color; g.lineWidth = lw; g.beginPath();
    for (const [x, y, s] of eyes) { g.moveTo(x + s * half, y + dy); g.lineTo(x + s * (half + d * 0.22), y + dy - d * 0.03); }
    g.stroke();
  };
  const lens = (fn, fill, stroke, lw) => {
    for (const [x, y, s] of eyes) {
      g.beginPath(); fn(x, y, s);
      if (fill) { g.fillStyle = typeof fill === 'function' ? fill(x, y) : fill; g.fill(); }
      g.strokeStyle = stroke; g.lineWidth = lw; g.stroke();
    }
  };
  if (style === 'round') {
    const r = d * 0.33, lw = Math.max(1.2, d * 0.035), col = '#7a5c33';
    lens((x, y) => g.arc(x, y + d * 0.02, r, 0, Math.PI * 2), 'rgba(255,255,255,.07)', col, lw);
    g.beginPath(); g.moveTo(eyes[0][0] + r, ey - d * 0.02); g.quadraticCurveTo(cx, ey - d * 0.13, eyes[1][0] - r, ey - d * 0.02); g.stroke();
    temples(r, -d * 0.02, col, lw);
  } else if (style === 'rect') {
    const w = d * 0.8, hh = d * 0.5, lw = Math.max(2, d * 0.075), col = '#141414';
    lens((x, y) => { if (g.roundRect) g.roundRect(x - w / 2, y - hh / 2 + d * 0.03, w, hh, d * 0.09); else g.rect(x - w / 2, y - hh / 2 + d * 0.03, w, hh); }, 'rgba(255,255,255,.06)', col, lw);
    g.beginPath(); g.moveTo(eyes[0][0] + w / 2, ey - d * 0.04); g.quadraticCurveTo(cx, ey - d * 0.09, eyes[1][0] - w / 2, ey - d * 0.04); g.stroke();
    temples(w / 2, -d * 0.12, col, lw);
  } else if (style === 'cateye') {
    const lw = Math.max(2, d * 0.07), col = '#3a1626';
    lens((x, y, s) => {
      const P = (u, v) => [x + s * u * d, y + v * d];
      g.moveTo(...P(-0.36, -0.12));
      g.bezierCurveTo(...P(-0.1, -0.2), ...P(0.25, -0.22), ...P(0.46, -0.3)); // upswept outer corner
      g.bezierCurveTo(...P(0.44, -0.05), ...P(0.36, 0.2), ...P(0.08, 0.21));
      g.bezierCurveTo(...P(-0.22, 0.22), ...P(-0.38, 0.1), ...P(-0.36, -0.12));
      g.closePath();
    }, 'rgba(255,255,255,.06)', col, lw);
    g.strokeStyle = col; g.lineWidth = lw * 0.8;
    g.beginPath(); g.moveTo(cx - d * 0.14, ey - d * 0.12); g.quadraticCurveTo(cx, ey - d * 0.17, cx + d * 0.14, ey - d * 0.12); g.stroke();
    temples(0.46 * d, -d * 0.28, col, lw * 0.8);
  } else if (style === 'aviator') {
    const lw = Math.max(1.2, d * 0.035), col = '#b08a45';
    const tint = (x, y) => { const gr = g.createLinearGradient(x, y - d * 0.25, x, y + d * 0.35); gr.addColorStop(0, 'rgba(60,40,25,.62)'); gr.addColorStop(1, 'rgba(150,110,70,.28)'); return gr; };
    lens((x, y, s) => {
      const P = (u, v) => [x + s * u * d, y + v * d];
      g.moveTo(...P(-0.34, -0.17));
      g.bezierCurveTo(...P(-0.05, -0.24), ...P(0.25, -0.24), ...P(0.4, -0.18));
      g.bezierCurveTo(...P(0.46, 0.05), ...P(0.34, 0.36), ...P(0.06, 0.33)); // teardrop
      g.bezierCurveTo(...P(-0.22, 0.3), ...P(-0.36, 0.06), ...P(-0.34, -0.17));
      g.closePath();
    }, tint, col, lw);
    g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
    g.moveTo(eyes[0][0] + d * 0.34, ey - d * 0.17); g.lineTo(eyes[1][0] - d * 0.34, ey - d * 0.17); // double bridge
    g.moveTo(eyes[0][0] + d * 0.36, ey - d * 0.08); g.quadraticCurveTo(cx, ey - d * 0.12, eyes[1][0] - d * 0.36, ey - d * 0.08); g.stroke();
    temples(0.4 * d, -d * 0.18, col, lw);
  }
  g.restore();
}

function drawPlaceholder(g, name, color) {
  g.fillStyle = 'rgba(255,255,255,.92)';
  g.beginPath(); g.arc(SIZE / 2, SIZE * 0.4, SIZE * 0.17, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(SIZE * 0.16, SIZE); g.bezierCurveTo(SIZE * 0.18, SIZE * 0.7, SIZE * 0.32, SIZE * 0.62, SIZE / 2, SIZE * 0.62);
  g.bezierCurveTo(SIZE * 0.68, SIZE * 0.62, SIZE * 0.82, SIZE * 0.7, SIZE * 0.84, SIZE); g.closePath(); g.fill();
  g.fillStyle = color || '#1FA39A';
  g.font = `800 ${Math.round(SIZE * 0.14)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(initials(name || '?'), SIZE / 2, SIZE * 0.85);
}

/** Composite a speaker image on a canvas (background, photo + colours, glasses). Returns the canvas. */
export async function compose(mod, recipe, expr, name, color) {
  const lib = await loadLibrary(mod);
  const c = document.createElement('canvas'); c.width = SIZE; c.height = SIZE;
  const g = c.getContext('2d');
  drawBg(g, recipe.bg || 'studio', color, recipe.bgColor);
  const src = lib ? fileFor(lib, recipe, expr || 'neutral') : null;
  if (src) {
    try {
      const img = await loadImg(mod.url(src));
      const tint = tintFor(lib, recipe);
      const hairRule = hairRuleFor(lib, recipe.face, recipe.hair);
      const modern = usesNewColors(recipe);
      const legacyHue = !modern && +recipe.hue ? +recipe.hue : 0; // old recipes: hue rotation
      const jobs = [];
      if (modern && tint && tint.mode === 'mask') {
        const base = { kind: 'cloth', colorize: !!tint.colorize, weak: !!tint.weak, maxL: +tint.maxLightness || 0.9 };
        if (recipe.outerColor) jobs.push(Object.assign({ ch: 0, color: recipe.outerColor }, base));
        if (recipe.innerColor && tint.inner) jobs.push(Object.assign({ ch: 1, color: recipe.innerColor }, base));
      }
      if (modern && recipe.hairColor && hairRule.available) jobs.push({ ch: 2, kind: 'hair', color: recipe.hairColor, weak: hairRule.weak });
      let maskImg = null;
      if ((jobs.length || (legacyHue && tint && tint.mode === 'mask'))) {
        const mkey = src.replace(/^speakers\/gen\//, '').replace(/\.webp$/, '');
        const mp = lib.tintMasks && lib.tintMasks[mkey];
        if (mp) { try { maskImg = await loadImg(mod.url(mp)); } catch (e) { maskImg = null; } }
      }
      const s = Math.max(SIZE / img.width, SIZE / img.height);
      const rect = { w: img.width * s, h: img.height * s }; rect.x = (SIZE - rect.w) / 2; rect.y = SIZE - rect.h;
      const photo = keyAndTint(img, lib.chroma, legacyHue, tint, legacyHue ? maskImg : null);
      if (jobs.length && maskImg) recolor(photo, maskImg, rect, jobs);
      g.drawImage(photo, 0, 0);
      drawGlasses(g, recipe.glasses, rect, lib.eyeAnchor);
      return c;
    } catch (e) { /* fall through */ }
  }
  drawPlaceholder(g, name, color);
  return c;
}

export function toDataURL(c) {
  let u = '';
  try { u = c.toDataURL('image/webp', 0.85); } catch (e) { u = ''; }
  if (!u.startsWith('data:image/webp')) u = c.toDataURL('image/jpeg', 0.85);
  return u;
}

export async function composeExpressionImage(mod, sp, expr) {
  const lib = await loadLibrary(mod);
  if (!lib || !sp.recipe || !sp.recipe.face) return null;
  return toDataURL(await compose(mod, sp.recipe, expr, sp.name, sp.color));
}

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const jitter = (c, dh = 8, ds = 0.06, dl = 0.05) => ({ h: Math.round((c.h + (Math.random() * 2 - 1) * dh + 360) % 360), s: +clamp01(c.s + (Math.random() * 2 - 1) * ds).toFixed(3), l: +clamp01(c.l + (Math.random() * 2 - 1) * dl).toFixed(3) });
const presetHsl = (p) => (typeof p.color === 'string' ? hexToHsl(p.color) : p.color);

/** The persisted part of the creator state. */
export function recipeOf(st) {
  return {
    face: st.face, hair: st.hair, outfit: st.outfit, bg: st.bg, bgColor: st.bg === 'custom' ? st.bgColor : null,
    outerColor: st.outerColor, innerColor: st.innerColor, hairColor: st.hairColor, glasses: st.glasses || 'none',
  };
}

export async function render(app) {
  const mod = app.mod;
  const lib = await loadLibrary(mod);
  const voices = mod.tts.voices || [];
  // per-language wording (speakers.json "creator": {bgLabels, namePlaceholder, personaPlaceholder}); the Korean text is the fallback
  const cdoc = (mod.speakersDoc && mod.speakersDoc.creator) || {};
  const bgLabels = cdoc.bgLabels || {};
  const st = {
    face: lib && lib.faces && lib.faces[0] ? lib.faces[0].id : null,
    hair: lib && lib.hair && lib.hair[0] ? lib.hair[0].id : null,
    outfit: lib && lib.outfits && lib.outfits[0] ? lib.outfits[0].id : null,
    bg: 'cafe', bgColor: null, expr: 'neutral',
    outerColor: null, innerColor: null, hairColor: null, glasses: 'none',
    name: '', persona: '', voice: mod.tts.defaultVoice || (voices[0] && voices[0].key) || '',
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
  };
  const ui = { target: 'outer', open: { cloth: false, hair: false, bg: false } };
  const root = h('div.screen.creator');
  const canvasWrap = h('div.creator-preview', { 'data-test': 'creator-preview', 'data-rev': '0' });
  let drawSeq = 0, rev = 0;
  const redraw = async () => {
    const seq = ++drawSeq;
    const c = await compose(mod, st, st.expr, st.name || 'New', st.color);
    if (seq !== drawSeq) return;
    c.className = 'creator-canvas';
    swap(canvasWrap, c);
    canvasWrap.dataset.recipe = JSON.stringify(recipeOf(st));
    canvasWrap.dataset.rev = String(++rev);
  };

  // Hair and outfit names differ per face (e.g. "bob" vs "short crop"); show the selected face's own names.
  function faceLabel(key, it) {
    if (!lib || (key !== 'hair' && key !== 'outfit')) return null;
    const f = (lib.faces || []).find((x) => x.id === st.face);
    const map = f && (key === 'hair' ? f.hair : f.outfits);
    const v = map && map[it.id];
    return v ? v.replace(/\b\w/g, (m) => m.toUpperCase()) : null;
  }
  const chipRow = (items, key, label, extra) => h('div.field', null, h('label', null, label),
    h('div.chips.scroll', null, items.map((it) => h('button.chip' + (st[key] === it.id ? '.sel' : ''), {
      type: 'button', 'data-test': key + '-' + it.id, 'aria-pressed': st[key] === it.id ? 'true' : 'false',
      onclick: () => { st[key] = it.id; if (extra) extra(it); drawControls(); redraw(); },
    }, it.dot ? h('span.bg-dot', { style: { background: it.dot } }) : null, faceLabel(key, it) || it.label || it.id))));

  const recentKey = (k) => 'talksprint.recentColors.' + k;
  const controls = h('div.creator-controls');
  function drawControls() {
    const tint = lib ? tintFor(lib, st) : undefined;
    const maskTint = !!(tint && tint.mode === 'mask' && lib.tintMasks);
    const canInner = maskTint && !!tint.inner;
    if (!canInner) ui.target = 'outer';
    const hairRule = hairRuleFor(lib, st.face, st.hair);
    const colorKey = ui.target === 'inner' ? 'innerColor' : 'outerColor';

    const cloth = maskTint ? createColorPicker({
      id: 'cloth', label: ui.target === 'inner' ? 'Inner top colour' : 'Outer garment colour', value: st[colorKey], presets: CLOTH_PRESETS,
      recentKey: recentKey('clothes'), resetLabel: 'Reset', originalLabel: 'Original colour', open: ui.open.cloth,
      onChange: (v) => { st[colorKey] = v; redraw(); },
    }) : null;
    if (cloth) cloth.el.querySelector('.cpk-toggle').addEventListener('click', () => { ui.open.cloth = cloth.el.classList.contains('open'); });
    const hairP = lib && hairRule.available && lib.tintMasks ? createColorPicker({
      id: 'hair', label: 'Hair colour', value: st.hairColor, presets: HAIR_PRESETS, recentKey: recentKey('hair'), resetLabel: 'Reset', open: ui.open.hair,
      onChange: (v) => { st.hairColor = v; redraw(); },
    }) : null;
    if (hairP) hairP.el.querySelector('.cpk-toggle').addEventListener('click', () => { ui.open.hair = hairP.el.classList.contains('open'); });
    const bgP = st.bg === 'custom' ? createColorPicker({
      id: 'bg', label: 'Background colour', value: st.bgColor, presets: BG_PRESETS, recentKey: recentKey('bg'), resetLabel: false, open: true,
      originalLabel: 'Pick a colour', onChange: (v) => { st.bgColor = v; redraw(); },
    }) : null;

    const bgItems = BACKGROUNDS.map((b) => Object.assign({ dot: b.solid || (b.grad ? `linear-gradient(135deg,${b.grad.join(',')})` : b.id === 'custom' ? 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)' : null) }, b, bgLabels[b.id] ? { label: bgLabels[b.id] } : {}));
    swap(controls,
      lib ? chipRow(lib.faces || [], 'face', 'Face') : null,
      lib ? chipRow(lib.hair || [], 'hair', 'Hair') : null,
      lib ? chipRow(lib.outfits || [], 'outfit', 'Outfit') : null,
      lib ? chipRow((lib.expressions || ['neutral']).map((e) => ({ id: e, label: e })), 'expr', 'Preview expression') : null,
      lib ? h('div.field.cpk-field', { 'data-test': 'cloth-field' },
        canInner ? h('div.seg', { role: 'group', 'aria-label': 'Which garment' }, [['outer', 'Outer'], ['inner', 'Inner top']].map(([id, label]) =>
          h('button.seg-btn' + (ui.target === id ? '.sel' : ''), { type: 'button', 'data-test': 'cloth-target-' + id, 'aria-pressed': ui.target === id ? 'true' : 'false', onclick: () => { ui.target = id; ui.open.cloth = true; drawControls(); } }, label))) : null,
        cloth ? cloth.el : h('p.muted.small', null, 'This outfit cannot be recoloured.'),
        cloth && tint.weak ? h('p.note.small', { 'data-test': 'cloth-weak' }, 'Subtle on this outfit — colours are softened so skin tones stay natural.') : null) : null,
      hairP ? h('div.field.cpk-field', { 'data-test': 'hair-field' }, hairP.el,
        hairRule.weak ? h('p.note.small', { 'data-test': 'hair-partial' }, 'Partial on this face — the tint only shows on part of the hair.') : null) : null,
      lib && hairRule.bald ? h('p.muted.small', { 'data-test': 'hair-bald' }, 'No hair to colour on this style.') : null,
      lib ? chipRow(GLASSES, 'glasses', 'Glasses') : null,
      chipRow(bgItems, 'bg', 'Background', (it) => { if (it.id === 'custom' && !st.bgColor) st.bgColor = hexToHsl('#FFC9AE'); }),
      bgP ? h('div.field.cpk-field', null, bgP.el) : null);
  }

  const randomize = () => {
    if (!lib) return;
    const before = JSON.stringify(recipeOf(st));
    for (let tries = 0; tries < 10; tries++) {
      st.face = pick(lib.faces).id; st.hair = pick(lib.hair).id; st.outfit = pick(lib.outfits).id;
      const bgs = BACKGROUNDS.filter((b) => b.id !== 'custom' && b.id !== 'plain');
      if (Math.random() < 0.12) { st.bg = 'custom'; st.bgColor = hexToHsl(pick(BG_PRESETS).color); } else { st.bg = pick(bgs).id; st.bgColor = null; }
      st.glasses = Math.random() < 0.4 ? 'none' : pick(GLASSES.slice(1)).id;
      const tint = tintFor(lib, st);
      st.outerColor = Math.random() < 0.2 ? null : jitter(presetHsl(pick(CLOTH_PRESETS)));
      st.innerColor = tint && tint.inner && Math.random() < 0.5 ? jitter(presetHsl(pick(CLOTH_PRESETS))) : null;
      const natural = HAIR_PRESETS.slice(0, 5);
      st.hairColor = !hairRuleFor(lib, st.face, st.hair).available || Math.random() < 0.3 ? null : presetHsl(Math.random() < 0.75 ? pick(natural) : pick(HAIR_PRESETS));
      if (JSON.stringify(recipeOf(st)) !== before) break;
    }
    drawControls(); redraw();
  };

  const savedList = h('div.saved-list', { 'data-test': 'saved-list' });
  const drawSaved = () => {
    const list = store.getState().customSpeakers;
    const partner = store.settings().partner;
    swap(savedList, ...(list.length ? list.map((sp) => h('div.saved-row', { 'data-test': 'saved-' + sp.id },
      h('img.saved-img', { src: sp.image, alt: sp.name }),
      h('div', null, h('b', null, sp.name), h('small.muted', null, [sp.persona, voices.find((v) => v.key === sp.voice)?.label].filter(Boolean).join(' · ')),
        partner === 'custom:' + sp.id ? h('span.badge.ok', null, 'partner') : null),
      h('div.col', null,
        btn('Use as partner', () => { store.setSetting('partner', 'custom:' + sp.id); store.flush(); toast(sp.name + ' is your role-play partner'); drawSaved(); }, 'small', { 'data-test': 'use-partner' }),
        btn('Delete', async () => {
          if (!(await confirmDialog('Delete ' + sp.name + '?', 'Delete'))) return;
          const s = store.getState(); s.customSpeakers = s.customSpeakers.filter((x) => x.id !== sp.id);
          if (s.settings.partner === 'custom:' + sp.id) s.settings.partner = null;
          store.flush(); drawSaved();
        }, 'small ghost danger', { 'data-test': 'delete-speaker' })))) : [h('p.muted.small', null, 'No custom speakers yet.')]));
  };

  const save = async () => {
    const name = st.name.trim();
    if (!name) { toast('Give your speaker a name'); return; }
    const recipe = recipeOf(st);
    const c = await compose(mod, recipe, 'neutral', name, st.color);
    const sp = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name, persona: st.persona.trim(), voice: st.voice, color: st.color,
      image: toDataURL(c),
      recipe, // every expression is rendered from this same recipe (role-play composes on demand)
      expressions: (lib && lib.expressions) || ['neutral'],
      created: store.now(),
    };
    store.getState().customSpeakers.push(sp);
    store.flush();
    toast('Saved ' + name);
    drawSaved();
  };

  put(root,
    topbar('Create a speaker', { parent: 'speakers' }),
    lib ? null : h('div.banner', { 'data-test': 'placeholder-banner' }, '📷 Photo library coming soon — you can still create speakers with a silhouette, colors and a voice.'),
    // pinned compact preview strip: stays visible while picking colours, controls scroll below it (never under it)
    h('div.creator-strip', { 'data-test': 'creator-strip' }, canvasWrap,
      lib ? h('div.creator-actions', null, btn('🎲 Randomize', randomize, 'small', { 'data-test': 'creator-randomize' })) : null),
    controls,
    h('div.field', null, h('label', null, 'Accent color'), h('div.chips', null, COLORS.map((c) => h('button.swatch' + (st.color === c ? '.sel' : ''), { type: 'button', 'aria-label': 'Color ' + c, style: { background: c }, onclick: (e) => {
      st.color = c; [...e.currentTarget.parentNode.children].forEach((b) => b.classList.toggle('sel', b === e.currentTarget)); redraw();
    } })))),
    h('div.field', null, h('label', { for: 'cr-name' }, 'Name'), h('input#cr-name.text', { type: 'text', maxlength: 24, placeholder: cdoc.namePlaceholder || 'e.g. Min-ji', 'data-test': 'creator-name', oninput: (e) => { st.name = e.target.value; if (!lib) redraw(); } })),
    h('div.field', null, h('label', { for: 'cr-persona' }, 'Persona note'), h('input#cr-persona.text', { type: 'text', maxlength: 60, placeholder: cdoc.personaPlaceholder || 'e.g. Friendly coworker from Busan', 'data-test': 'creator-persona', oninput: (e) => { st.persona = e.target.value; } })),
    h('div.field', null, h('label', { for: 'cr-voice' }, 'Voice'), h('select#cr-voice.text', { 'data-test': 'creator-voice', onchange: (e) => { st.voice = e.target.value; } },
      voices.map((v) => h('option', { value: v.key, selected: v.key === st.voice }, v.label + (v.gender ? ' (' + v.gender + ')' : ''))))),
    btn('Save speaker', save, 'primary big block', { 'data-test': 'creator-save' }),
    h('h2.section', null, 'Your speakers'), savedList);
  drawControls();
  drawSaved();
  redraw();
  return root;
}
