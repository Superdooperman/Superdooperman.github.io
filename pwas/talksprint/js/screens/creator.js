// Speaker creator: face/hair/outfit from the photo library (chroma-keyed) over canvas-drawn
// backgrounds, optional clothing tint, name/persona/voice. Works in placeholder mode without photos.
// © 2026 Superdooperman
import { h, btn, topbar, toast, confirmDialog, initials, put, swap } from '../ui.js';
import * as store from '../store.js';

const SIZE = 256;
const libCache = new Map();

export const BACKGROUNDS = [
  { id: 'cafe', label: 'Café' }, { id: 'seoul', label: 'Seoul night' }, { id: 'campus', label: 'Campus' },
  { id: 'studio', label: 'Studio' }, { id: 'hanriver', label: 'Han river sunset' }, { id: 'plain', label: 'Plain' },
];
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
function drawBg(g, id, color) {
  const W = SIZE, H = SIZE;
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

function drawPlaceholder(g, name, color) {
  g.fillStyle = 'rgba(255,255,255,.92)';
  g.beginPath(); g.arc(SIZE / 2, SIZE * 0.4, SIZE * 0.17, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(SIZE * 0.16, SIZE); g.bezierCurveTo(SIZE * 0.18, SIZE * 0.7, SIZE * 0.32, SIZE * 0.62, SIZE / 2, SIZE * 0.62);
  g.bezierCurveTo(SIZE * 0.68, SIZE * 0.62, SIZE * 0.82, SIZE * 0.7, SIZE * 0.84, SIZE); g.closePath(); g.fill();
  g.fillStyle = color || '#1FA39A';
  g.font = `800 ${Math.round(SIZE * 0.14)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(initials(name || '?'), SIZE / 2, SIZE * 0.85);
}

/** Composite a speaker image on a canvas. Returns the canvas. */
export async function compose(mod, recipe, expr, name, color) {
  const lib = await loadLibrary(mod);
  const c = document.createElement('canvas'); c.width = SIZE; c.height = SIZE;
  const g = c.getContext('2d');
  drawBg(g, recipe.bg || 'studio', color);
  const src = lib ? fileFor(lib, recipe, expr || 'neutral') : null;
  if (src) {
    try {
      const img = await loadImg(mod.url(src));
      const tint = tintFor(lib, recipe);
      let maskImg = null;
      if (tint && tint.mode === 'mask' && +recipe.hue) {
        const mkey = src.replace(/^speakers\/gen\//, '').replace(/\.webp$/, '');
        const mp = lib.tintMasks && lib.tintMasks[mkey];
        if (mp) { try { maskImg = await loadImg(mod.url(mp)); } catch (e) { maskImg = null; } }
      }
      g.drawImage(keyAndTint(img, lib.chroma, recipe.hue, tint, maskImg), 0, 0); return c;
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

export async function render(app) {
  const mod = app.mod;
  const lib = await loadLibrary(mod);
  const voices = mod.tts.voices || [];
  const st = {
    face: lib && lib.faces && lib.faces[0] ? lib.faces[0].id : null,
    hair: lib && lib.hair && lib.hair[0] ? lib.hair[0].id : null,
    outfit: lib && lib.outfits && lib.outfits[0] ? lib.outfits[0].id : null,
    bg: 'cafe', hue: 0, expr: 'neutral',
    name: '', persona: '', voice: mod.tts.defaultVoice || (voices[0] && voices[0].key) || '',
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
  };
  const root = h('div.screen.creator');
  const canvasWrap = h('div.creator-preview', { 'data-test': 'creator-preview' });
  let drawSeq = 0;
  const redraw = async () => {
    const seq = ++drawSeq;
    const c = await compose(mod, st, st.expr, st.name || 'New', st.color);
    if (seq !== drawSeq) return;
    c.className = 'creator-canvas';
    swap(canvasWrap, c);
  };

  const chipRow = (items, key, label) => h('div.field', null, h('label', null, label),
    h('div.chips.scroll', null, items.map((it) => h('button.chip' + (st[key] === it.id ? '.sel' : ''), { type: 'button', 'data-test': key + '-' + it.id, onclick: (e) => {
      st[key] = it.id; [...e.currentTarget.parentNode.children].forEach((b) => b.classList.toggle('sel', b === e.currentTarget)); redraw();
      if (key === 'face') relabel();
    } }, faceLabel(key, it) || it.label || it.id))));
  // Hair and outfit names differ per face (e.g. "bob" vs "short crop"); show the selected face's own names.
  function faceLabel(key, it) {
    if (!lib || (key !== 'hair' && key !== 'outfit')) return null;
    const f = (lib.faces || []).find((x) => x.id === st.face);
    const v = f && (key === 'hair' ? f.hair : f.outfits) && (key === 'hair' ? f.hair : f.outfits)[it.id];
    return v ? v.replace(/\b\w/g, (m) => m.toUpperCase()) : null;
  }
  function relabel() {
    for (const [key, items] of [['hair', lib.hair || []], ['outfit', lib.outfits || []]]) {
      for (const it of items) { const b = document.querySelector('[data-test="' + key + '-' + it.id + '"]'); if (b) b.textContent = faceLabel(key, it) || it.label || it.id; }
    }
  }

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
    const c = await compose(mod, st, 'neutral', name, st.color);
    const sp = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name, persona: st.persona.trim(), voice: st.voice, color: st.color,
      image: toDataURL(c),
      recipe: { face: st.face, hair: st.hair, outfit: st.outfit, bg: st.bg, hue: st.hue },
      expressions: (lib && lib.expressions) || ['neutral'],
      created: store.now(),
    };
    store.getState().customSpeakers.push(sp);
    store.flush();
    toast('Saved ' + name);
    drawSaved();
  };

  put(root, 
    topbar('Create a speaker', { onBack: () => app.go('speakers') }),
    lib ? null : h('div.banner', { 'data-test': 'placeholder-banner' }, '📷 Photo library coming soon — you can still create speakers with a silhouette, colors and a voice.'),
    canvasWrap,
    lib ? chipRow(lib.faces || [], 'face', 'Face') : null,
    lib ? chipRow(lib.hair || [], 'hair', 'Hair') : null,
    lib ? chipRow(lib.outfits || [], 'outfit', 'Outfit') : null,
    lib ? chipRow((lib.expressions || ['neutral']).map((e) => ({ id: e, label: e })), 'expr', 'Preview expression') : null,
    chipRow(BACKGROUNDS, 'bg', 'Background'),
    lib ? h('div.field', null, h('label', { for: 'hue' }, 'Clothing tint (0 = original · recolors the lower part of the photo; some outfits cannot be tinted)'),
      h('input', { id: 'hue', type: 'range', min: 0, max: 359, value: 0, oninput: (e) => { st.hue = +e.target.value; redraw(); } })) : null,
    h('div.field', null, h('label', null, 'Accent color'), h('div.chips', null, COLORS.map((c) => h('button.swatch' + (st.color === c ? '.sel' : ''), { type: 'button', 'aria-label': 'Color ' + c, style: { background: c }, onclick: (e) => {
      st.color = c; [...e.currentTarget.parentNode.children].forEach((b) => b.classList.toggle('sel', b === e.currentTarget)); redraw();
    } })))),
    h('div.field', null, h('label', { for: 'cr-name' }, 'Name'), h('input#cr-name.text', { type: 'text', maxlength: 24, placeholder: 'e.g. Min-ji', 'data-test': 'creator-name', oninput: (e) => { st.name = e.target.value; if (!lib) redraw(); } })),
    h('div.field', null, h('label', { for: 'cr-persona' }, 'Persona note'), h('input#cr-persona.text', { type: 'text', maxlength: 60, placeholder: 'e.g. Friendly coworker from Busan', 'data-test': 'creator-persona', oninput: (e) => { st.persona = e.target.value; } })),
    h('div.field', null, h('label', { for: 'cr-voice' }, 'Voice'), h('select#cr-voice.text', { 'data-test': 'creator-voice', onchange: (e) => { st.voice = e.target.value; } },
      voices.map((v) => h('option', { value: v.key, selected: v.key === st.voice }, v.label + (v.gender ? ' (' + v.gender + ')' : ''))))),
    btn('Save speaker', save, 'primary big block', { 'data-test': 'creator-save' }),
    h('h2.section', null, 'Your speakers'), savedList);
  drawSaved();
  redraw();
  return root;
}
