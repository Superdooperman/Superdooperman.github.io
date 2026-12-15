// Small DOM + UI helpers shared by all screens. © 2026 Superdooperman
import * as nav from './nav.js';

// The language being learned (set when a module loads). Screens tag target-language text with lang: tl().
let target = { code: 'ko', bcp47: 'ko-KR', name: 'Korean' };
export function setTarget(mod) {
  const l = (mod && mod.meta && mod.meta.lang) || {};
  target = { code: mod.code, bcp47: l.bcp47 || mod.code, name: l.name || (mod.entry && mod.entry.name) || mod.code };
  document.documentElement.dataset.target = mod.code;
}
export const tl = () => target.bcp47;
export const langName = () => target.name;

export function h(tag, attrs, ...kids) {
  const [tid, ...cls] = tag.split('.');
  const [t, id] = tid.split('#');
  const el = document.createElement(t || 'div');
  if (id) el.id = id;
  if (cls.length) el.className = cls.join(' ');
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className += (el.className ? ' ' : '') + v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'html') el.innerHTML = v;
      else if (k in el && typeof v !== 'string' && k !== 'list') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  append(el, kids);
  return el;
}

function append(el, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue;
    if (Array.isArray(k)) append(el, k);
    else el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

/** Null-safe Element.append / replaceChildren (DOM versions would render "null"). */
const clean = (kids) => kids.flat(Infinity).filter((k) => k != null && k !== false);
export function put(el, ...kids) { el.append(...clean(kids)); return el; }
export function swap(el, ...kids) { el.replaceChildren(...clean(kids)); return el; }

export const $ = (sel, root) => (root || document).querySelector(sel);
export const $$ = (sel, root) => [...(root || document).querySelectorAll(sel)];

export function btn(label, onClick, cls, attrs) {
  return h('button.btn' + (cls ? '.' + cls.split(' ').join('.') : ''), Object.assign({ type: 'button', onclick: onClick }, attrs || {}), label);
}

let toastTimer;
export function toast(msg, ms) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms || 2200);
}

/**
 * Header used by every non-root screen: a large back/close button (top-left) + title + optional right element.
 * Back = previous in-app history entry when there is one, else the logical parent route (opts.parent, or the
 * route's default parent). Mid-activity screens get a "Leave?" sheet via the shell's leave guard.
 * opts: {close, parent, closeLabel, onBack, right}
 */
export function topbar(title, opts = {}) {
  const label = opts.closeLabel || (opts.close ? 'Close' : 'Back');
  return h('header.topbar', null,
    h('button.icon-btn.back-btn', { type: 'button', 'aria-label': label, title: label, 'data-test': 'back', onclick: opts.onBack || (() => nav.back(opts.parent || defaultParent())) }, opts.close ? '✕' : '‹'),
    h('h1.topbar-title', null, title),
    opts.right || h('span.topbar-spacer'));
}

function defaultParent() {
  const raw = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
  const parts = raw.split('/').filter(Boolean).map(decodeURIComponent);
  return nav.parentOf(parts[0] || 'today', parts.slice(1));
}

/** Bottom sheet. Returns {el, close}. opts: {title, test, onClose} ; content: nodes. */
export function sheet(opts, ...content) {
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    document.removeEventListener('keydown', onKey);
    wrap.classList.add('closing');
    setTimeout(() => wrap.remove(), 160);
    if (opts.onClose) opts.onClose();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const panel = h('div.sheet', { role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title || 'Dialog', 'data-test': opts.test || 'sheet' },
    h('div.sheet-grip', { 'aria-hidden': 'true' }),
    opts.title ? h('div.sheet-head', null, h('h2', null, opts.title), opts.noClose ? null : h('button.icon-btn.sheet-x', { type: 'button', 'aria-label': 'Close', 'data-test': 'sheet-close', onclick: close }, '✕')) : null,
    h('div.sheet-body', null, content));
  const wrap = h('div.sheet-wrap', { onclick: (e) => { if (e.target === wrap) close(); } }, panel);
  document.addEventListener('keydown', onKey);
  document.body.appendChild(wrap);
  const first = panel.querySelector('button');
  if (first) setTimeout(() => { try { first.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 30);
  return { el: panel, close };
}

/** "Leave? Progress so far is saved" (Leave / Keep going). Resolves true to leave. */
export function confirmLeave() {
  return new Promise((resolve) => {
    let v = false;
    const s = sheet({ title: 'Leave?', test: 'leave-sheet', noClose: true, onClose: () => resolve(v) },
      h('p.muted', null, 'Progress so far is saved.'),
      h('div.sheet-actions', null,
        btn('Keep going', () => { v = false; s.close(); }, 'ghost big', { 'data-test': 'leave-cancel' }),
        btn('Leave', () => { v = true; s.close(); }, 'primary big', { 'data-test': 'leave-ok' })));
  });
}

export function confirmDialog(message, okLabel = 'OK', cancelLabel = 'Cancel') {
  return new Promise((resolve) => {
    const close = (v) => { wrap.remove(); resolve(v); };
    const wrap = h('div.modal-wrap', { role: 'dialog', 'aria-modal': 'true' },
      h('div.modal', null,
        h('p', null, message),
        h('div.row.end', null,
          btn(cancelLabel, () => close(false), 'ghost', { 'data-test': 'modal-cancel' }),
          btn(okLabel, () => close(true), 'primary', { 'data-test': 'modal-ok' }))));
    document.body.appendChild(wrap);
  });
}

export function ring(pct, size = 44, stroke = 5, label) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, pct || 0));
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`); svg.setAttribute('width', size); svg.setAttribute('height', size);
  svg.setAttribute('class', 'ring');
  svg.innerHTML = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-bg" stroke-width="${stroke}" fill="none"/>` +
    `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-fg" stroke-width="${stroke}" fill="none" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>` +
    (label != null ? `<text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" class="ring-label">${label}</text>` : '');
  return svg;
}

/** Countdown ring for timed recall. Returns {el, start(), stop(), expired} */
export function countdown(seconds, onExpire) {
  const size = 56, stroke = 5, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const el = h('div.countdown', { 'data-test': 'countdown' });
  el.innerHTML = `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><circle cx="28" cy="28" r="${r}" class="ring-bg" stroke-width="${stroke}" fill="none"/><circle cx="28" cy="28" r="${r}" class="cd-fg" stroke-width="${stroke}" fill="none" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="0" transform="rotate(-90 28 28)"/></svg><span class="cd-num">${seconds}</span>`;
  const fg = el.querySelector('.cd-fg'), num = el.querySelector('.cd-num');
  let raf = 0, t0 = 0;
  const api = {
    el, expired: false, elapsed: 0,
    start() {
      t0 = performance.now(); api.expired = false;
      const tick = (t) => {
        const e = (t - t0) / 1000; api.elapsed = e;
        const left = Math.max(0, seconds - e);
        fg.setAttribute('stroke-dashoffset', String(c * (1 - left / seconds)));
        num.textContent = Math.ceil(left);
        el.classList.toggle('low', left < seconds * 0.3);
        if (left <= 0) { api.expired = true; el.classList.add('done'); onExpire && onExpire(); return; }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    },
    stop() { cancelAnimationFrame(raf); api.elapsed = (performance.now() - t0) / 1000; },
  };
  return api;
}

// ---------- avatars ----------
const NS = 'http://www.w3.org/2000/svg';
export function initials(name) {
  const parts = String(name || '?').trim().split(/[\s-]+/).filter(Boolean);
  return ((parts[0] || '?')[0] + (parts[1] ? parts[1][0] : '')).toUpperCase();
}
export function placeholderSVG(name, color, opts = {}) {
  const col = color || '#1FA39A';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', 'avatar-ph');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', name || 'Speaker');
  const expr = opts.expression || 'neutral';
  const mouth = { smile: 'M41 49 Q50 56 59 49', surprised: '', thinking: 'M43 51 L57 49', encourage: 'M42 49 Q50 54 58 49', neutral: 'M43 50 L57 50' }[expr] || 'M43 50 L57 50';
  svg.innerHTML = `<rect width="100" height="100" fill="${col}"/>` +
    `<rect width="100" height="50" y="50" fill="rgba(0,0,0,.08)"/>` +
    `<circle cx="50" cy="40" r="19" fill="rgba(255,255,255,.88)"/>` +
    `<path d="M14 100 C16 74 32 64 50 64 C68 64 84 74 86 100 Z" fill="rgba(255,255,255,.88)"/>` +
    (mouth ? `<path d="${mouth}" stroke="${col}" stroke-width="2.4" fill="none" stroke-linecap="round"/>` : `<circle cx="50" cy="50" r="3" fill="${col}"/>`) +
    `<circle cx="43" cy="38" r="2" fill="${col}"/><circle cx="57" cy="38" r="2" fill="${col}"/>` +
    (opts.showInitials !== false ? `<text x="50" y="88" text-anchor="middle" font-size="15" font-weight="800" fill="${col}" font-family="system-ui,sans-serif">${initials(name).replace(/[<&>]/g, '')}</text>` : '');
  return svg;
}

/**
 * Avatar for a speaker (built-in or custom). Falls back to an SVG silhouette on missing/broken image.
 * speaker: {name, color, images?{expr:{512,192}}, image?(dataURL)} ; size: '192'|'512'
 */
export function avatar(speaker, opts = {}) {
  const expr = opts.expression || 'neutral';
  const size = opts.size || '192';
  const wrap = h('div.avatar' + (opts.cls ? '.' + opts.cls : ''), { 'data-expression': expr, 'data-speaker': speaker ? speaker.id : '' });
  setAvatar(wrap, speaker, expr, size, opts.url);
  return wrap;
}

export function avatarSrc(speaker, expr, size, url) {
  if (!speaker) return null;
  if (speaker.custom) return (speaker.exprImages && speaker.exprImages[expr]) || speaker.image || null;
  const imgs = speaker.images || {};
  const set = imgs[expr] || imgs.neutral || Object.values(imgs)[0];
  if (!set) return null;
  const p = set[size] || set['512'] || set['192'] || Object.values(set)[0];
  return p && url ? url(p) : p;
}

export function setAvatar(wrap, speaker, expr, size, url) {
  wrap.dataset.expression = expr;
  wrap.dataset.speaker = speaker ? speaker.id : '';
  const src = avatarSrc(speaker, expr, size || '192', url);
  const name = speaker ? speaker.name : '?';
  const color = speaker && speaker.color;
  const existing = wrap.querySelector('img');
  if (src) {
    if (existing && existing.dataset.src === src) return;
    const img = new Image();
    img.alt = name + (expr !== 'neutral' ? ' (' + expr + ')' : '');
    img.decoding = 'async';
    img.dataset.src = src;
    img.onerror = () => { wrap.replaceChildren(placeholderSVG(name, color, { expression: expr })); wrap.classList.add('ph'); };
    img.src = src;
    wrap.classList.remove('ph');
    wrap.replaceChildren(img);
  } else {
    wrap.classList.add('ph');
    wrap.replaceChildren(placeholderSVG(name, color, { expression: expr }));
  }
  if (speaker && speaker.custom && expr !== 'neutral' && !(speaker.exprImages && speaker.exprImages[expr])) {
    const badge = { smile: '😊', surprised: '😮', thinking: '🤔', encourage: '👍' }[expr];
    if (badge) wrap.appendChild(h('span.expr-badge', { 'aria-hidden': 'true' }, badge));
  }
}

// ---------- text matching ----------
export function normalize(s) {
  return String(s || '').toLowerCase().normalize('NFC').replace(/[\s.,!?~…·"'“”‘’()\-:;]/g, '');
}
export function similarity(a, b) {
  a = normalize(a); b = normalize(b);
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  const m = a.length, n = b.length;
  let prev = new Array(n + 1).fill(0).map((_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[n] / Math.max(m, n);
}

// ---------- speech recognition (optional) ----------
export function asrAvailable() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }
export function listen(lang) {
  return new Promise((resolve) => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return resolve(null);
    let rec;
    try { rec = new SR(); } catch (e) { return resolve(null); }
    rec.lang = lang || target.bcp47;
    rec.interimResults = false;
    rec.maxAlternatives = 3;
    let done = false;
    const fin = (v) => { if (!done) { done = true; resolve(v); } };
    rec.onresult = (e) => {
      const alts = [];
      for (const r of e.results) for (const a of r) alts.push(a.transcript);
      fin(alts);
    };
    rec.onerror = () => fin(null);
    rec.onend = () => fin(null);
    try { rec.start(); } catch (e) { fin(null); }
    setTimeout(() => { try { rec.stop(); } catch (e) { /* ignore */ } }, 7000);
  });
}

export function shuffle(a) {
  const x = a.slice();
  for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
  return x;
}

export function fmtMin(ms) { const m = Math.round(ms / 60000); return m < 60 ? m + ' min' : (m / 60).toFixed(1).replace(/\.0$/, '') + ' h'; }

export function registerBadge(reg) {
  if (!reg) return null;
  const label = { haeyo: '해요 polite', hapsyo: '합니다 formal', banmal: '반말 · recognize only' }[reg] || reg;
  return h('span.badge.reg-' + reg, { title: 'Speech level' }, label);
}

export function debugMode() { return /[?&]debug=1(&|#|$)/.test(location.search); }

/** Target-language text with furigana when the item carries ruby segments ([base, reading] or plain strings; ja). */
export function jt(o) {
  if (!o || !Array.isArray(o.ruby) || !o.ruby.length) return o ? o.text : '';
  return o.ruby.map((seg) => (Array.isArray(seg) ? h('ruby', null, seg[0], h('rt', null, seg[1])) : seg));
}
