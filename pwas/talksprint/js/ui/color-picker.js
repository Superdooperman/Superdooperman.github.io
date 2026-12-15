// Reusable, dependency-free HSL colour picker: preset swatches, recent colours (localStorage),
// hue / saturation / lightness sliders with live gradient tracks, and a Reset button. © 2026 Superdooperman
//
// const p = createColorPicker({ id, label, value, presets, recentKey, resetLabel, onChange });
// p.el (DOM), p.get() -> {h,s,l}|null, p.set(v, silent), p.open(bool)
// Colours are {h: 0..360, s: 0..1, l: 0..1}; null means "original colour".

export const hslCss = (c, a) => (c ? `hsl(${Math.round(c.h)} ${Math.round(c.s * 100)}% ${Math.round(c.l * 100)}%${a != null ? ' / ' + a : ''})` : 'transparent');

export function hexToHsl(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return null;
  const n = parseInt(m[1], 16);
  let r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  let h = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60;
  }
  return { h: Math.round(h), s: +s.toFixed(3), l: +l.toFixed(3) };
}

const norm = (c) => (c && typeof c === 'object' && isFinite(c.h) && isFinite(c.s) && isFinite(c.l)
  ? { h: Math.round(((+c.h % 360) + 360) % 360), s: Math.min(1, Math.max(0, +(+c.s).toFixed(3))), l: Math.min(1, Math.max(0, +(+c.l).toFixed(3))) } : null);
const same = (a, b) => !!a && !!b && a.h === b.h && Math.abs(a.s - b.s) < 0.006 && Math.abs(a.l - b.l) < 0.006;

function loadRecent(key) {
  if (!key) return [];
  try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v.map(norm).filter(Boolean).slice(0, 6) : []; } catch (e) { return []; }
}
function saveRecent(key, list) { if (key) try { localStorage.setItem(key, JSON.stringify(list.slice(0, 6))); } catch (e) { /* private mode */ } }

function el(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
  return e;
}

/**
 * @param {object} o
 * @param {string} o.id           data-test prefix (e.g. "outer")
 * @param {string} [o.label]
 * @param {{h,s,l}|null} [o.value]
 * @param {Array<{label:string, color:{h,s,l}|string}>} [o.presets]  (string = hex)
 * @param {string} [o.recentKey]  localStorage key for the last 6 used colours
 * @param {string|false} [o.resetLabel]  false hides Reset
 * @param {(v:{h,s,l}|null)=>void} [o.onChange]
 */
export function createColorPicker(o = {}) {
  const id = o.id || 'color';
  let value = norm(o.value);
  let work = value || { h: 20, s: 0.6, l: 0.5 }; // slider position even while "original"
  let recent = loadRecent(o.recentKey);
  const presets = (o.presets || []).map((p) => ({ label: p.label, color: typeof p.color === 'string' ? hexToHsl(p.color) : norm(p.color) })).filter((p) => p.color);

  const root = el('div', { class: 'cpk', 'data-test': 'cpk-' + id });
  const current = el('span', { class: 'cpk-current', 'aria-hidden': 'true' });
  const currentLabel = el('span', { class: 'cpk-current-label' });
  const toggle = el('button', { type: 'button', class: 'cpk-toggle', 'aria-expanded': 'false', 'data-test': 'cpk-' + id + '-toggle', onclick: () => open(root.classList.contains('open') ? false : true) },
    current, currentLabel, el('span', { class: 'cpk-caret', 'aria-hidden': 'true' }, '▾'));
  const presetRow = el('div', { class: 'cpk-swatches', role: 'group', 'aria-label': (o.label || 'Colour') + ' presets' });
  const recentWrap = el('div', { class: 'cpk-recent-wrap' });
  const panel = el('div', { class: 'cpk-panel' });

  const slider = (key, label, max) => {
    const input = el('input', { type: 'range', min: 0, max, step: 1, class: 'cpk-range cpk-' + key, 'aria-label': label, 'data-test': 'cpk-' + id + '-' + key });
    input.addEventListener('input', () => {
      work = Object.assign({}, work, { [key]: key === 'h' ? +input.value : +input.value / 100 });
      apply(norm(work), false);
    });
    input.addEventListener('change', () => remember(value));
    return { input, row: el('label', { class: 'cpk-row' }, el('span', { class: 'cpk-row-label' }, label), input) };
  };
  const sH = slider('h', 'Hue', 359), sS = slider('s', 'Saturation', 100), sL = slider('l', 'Lightness', 100);
  const resetBtn = o.resetLabel === false ? null : el('button', { type: 'button', class: 'btn small ghost cpk-reset', 'data-test': 'cpk-' + id + '-reset', onclick: () => apply(null, true) }, o.resetLabel || 'Reset');
  panel.append(sH.row, sS.row, sL.row);

  const swatchBtn = (c, label, kind) => el('button', {
    type: 'button', class: 'cpk-swatch' + (kind ? ' ' + kind : ''), 'aria-label': label, title: label, style: `background:${hslCss(c)}`,
    'data-test': 'cpk-' + id + '-' + (kind === 'recent' ? 'recent' : 'preset'), onclick: () => { apply(c, true); },
  });

  function drawSwatches() {
    presetRow.replaceChildren(...presets.map((p) => swatchBtn(p.color, p.label)), ...(resetBtn ? [resetBtn] : []));
    recentWrap.replaceChildren(...(recent.length ? [el('span', { class: 'cpk-mini-label' }, 'Recent'), el('div', { class: 'cpk-swatches recent' }, recent.map((c) => swatchBtn(c, 'Recent colour', 'recent')))] : []));
  }

  function paintTracks() {
    const w = work;
    const hues = [0, 60, 120, 180, 240, 300, 360].map((x) => `hsl(${x} ${Math.round(w.s * 100)}% ${Math.round(Math.min(0.85, Math.max(0.25, w.l)) * 100)}%)`).join(',');
    sH.input.style.background = `linear-gradient(90deg,${hues})`;
    sS.input.style.background = `linear-gradient(90deg,hsl(${w.h} 0% ${Math.round(w.l * 100)}%),hsl(${w.h} 100% ${Math.round(w.l * 100)}%))`;
    sL.input.style.background = `linear-gradient(90deg,#000,hsl(${w.h} ${Math.round(w.s * 100)}% 50%),#fff)`;
    sH.input.value = Math.round(w.h); sS.input.value = Math.round(w.s * 100); sL.input.value = Math.round(w.l * 100);
    current.style.background = value ? hslCss(value) : 'repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 0 0/10px 10px';
    currentLabel.textContent = value ? (presets.find((p) => same(p.color, value))?.label || 'Custom colour') : (o.originalLabel || 'Original colour');
    root.dataset.value = value ? JSON.stringify(value) : '';
    for (const b of presetRow.querySelectorAll('.cpk-swatch')) {
      const p = presets.find((x) => x.label === b.getAttribute('aria-label'));
      b.classList.toggle('sel', !!(p && value && same(p.color, value)));
    }
  }

  function remember(c) {
    if (!c) return;
    recent = [c, ...recent.filter((r) => !same(r, c))].slice(0, 6);
    saveRecent(o.recentKey, recent);
    drawSwatches(); paintTracks();
  }

  function apply(c, commit, silent) {
    value = norm(c);
    if (value) work = value;
    paintTracks();
    if (commit) remember(value);
    if (!silent && o.onChange) o.onChange(value ? Object.assign({}, value) : null);
  }

  function open(on) {
    root.classList.toggle('open', !!on);
    toggle.setAttribute('aria-expanded', on ? 'true' : 'false');
  }

  root.append(
    o.label ? el('div', { class: 'cpk-head' }, el('span', { class: 'cpk-label' }, o.label), toggle) : toggle,
    presetRow, recentWrap, panel);
  drawSwatches();
  paintTracks();
  if (o.open) open(true);

  return {
    el: root,
    get: () => (value ? Object.assign({}, value) : null),
    /** Set the value (no onChange when silent). */
    set: (c, silent = true) => apply(c, false, silent),
    open,
  };
}
