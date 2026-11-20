// Boot: canvas, integer-scaled letterbox layout, touch controls, scenes, service worker, test hook.
import * as C from './engine/palette.js';
import { Gfx, W, H } from './engine/gfx.js';
import { Input } from './engine/input.js';
import { Game } from './engine/game.js';
import { unlock } from '../audio/core.js';
import { createMusic } from '../audio/music.js';
import { createSfx } from '../audio/sfx.js';
import { loadSave } from './logic/save.js';
import { findAll, EGG_IDS } from './logic/eggs.js';
import { ENDING_IDS } from './logic/endings.js';
import { VERSION } from './version.js';
import { INTRO, BRIEFINGS } from './data/script.js';
import { office, lab } from './art/sets.js';
import { TitleScene } from './scenes/title.js';
import { MapScene } from './scenes/map.js';
import { StoryScene } from './scenes/story.js';
import { PauseMenu, CreditsScene } from './scenes/menus.js';
import { LevelScene } from './scenes/level.js';
import { MonteScene } from './scenes/monte.js';
import { AlpsScene } from './scenes/alps.js';
import { LondonScene } from './scenes/london.js';
import { LagoonScene } from './scenes/lagoon.js';
import { VolcanoScene } from './scenes/volcano.js';
import { AuditionScene } from './scenes/audition.js';
import { CastingScene, EndingScene } from './scenes/casting.js';
import { LEVELS } from './logic/levels.js';

const TEST = new URLSearchParams(location.search).has('test');
const canvas = document.getElementById('screen');
const ctx = canvas.getContext('2d', { alpha: false });
const g = new Gfx(ctx);
const input = new Input();
let storage = null;
try { storage = window.localStorage; storage.getItem('x'); } catch { storage = null; }
const music = createMusic(), sfx = createSfx();
const game = new Game({ g, input, storage, save: loadSave(storage), music, sfx, test: TEST });
input.onGesture = () => { unlock(); music.kick(); };

const LEVEL_CLASSES = [MonteScene, AlpsScene, LondonScene, LagoonScene, VolcanoScene];
const deps = {
  title: gm => new TitleScene(gm, deps),
  map: (gm, o) => new MapScene(gm, deps, o),
  intro: gm => new StoryScene(gm, {
    name: 'intro', set: (gg, t) => office(gg, t), lines: INTRO, music: 'lounge',
    actors: [{ id: 'n', x: 70, y: 126, pose: 'stand' }, { id: 'penny', x: 250, y: 126, pose: 'stand', flip: true }, { id: 'quentin', x: 285, y: 126, pose: 'stand', flip: true }, { id: 'rob', x: 150, y: 126, pose: 'stand' }],
    onDone: () => gm.go(() => deps.map(gm, { select: 0 }), { title: 'WORLD MAP', sub: 'Five missions. Five auditions.', field: C.TB1 }),
  }),
  briefing: (gm, i) => new StoryScene(gm, {
    name: 'briefing', set: (gg, t) => lab(gg, t), lines: BRIEFINGS[LEVELS[i].id], music: 'map',
    actors: [{ id: 'quentin', x: 200, y: 124, pose: 'stand', flip: true }, { id: 'rob', x: 120, y: 124, pose: 'stand' }, { id: 'penny', x: 260, y: 124, pose: 'stand', flip: true }],
    onDone: () => gm.go(() => deps.level(gm, i), { title: LEVELS[i].name, sub: 'GO!', field: C.FIELDS[i % 4], sil: 'rob', pose: 'walk', cardTime: 0.8 }),
  }),
  level: (gm, i) => new LEVEL_CLASSES[i](gm, deps),
  audition: (gm, i) => new AuditionScene(gm, deps, i),
  casting: gm => new CastingScene(gm, deps),
  ending: (gm, id) => new EndingScene(gm, deps, id),
  credits: gm => new CreditsScene(gm, () => deps.title(gm)),
};
game.makePause = scene => new PauseMenu(game, scene);

// ---------- layout: integer scale, letterbox, touch controls ----------
const touchEl = document.getElementById('touch');
const padEl = document.getElementById('pad'), actsEl = document.getElementById('acts'), sysEl = document.getElementById('sys');
const isTouchDevice = () => (window.matchMedia && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window || navigator.maxTouchPoints > 0;
let scale = 1, rect = { left: 0, top: 0, width: W, height: H };

function layout() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const mode = game.save.settings.touch;
  const show = mode === 'on' || (mode === 'auto' && isTouchDevice());
  game.touchVisible = show;
  touchEl.hidden = !show;
  const fit = (w, h) => Math.max(1, Math.floor(Math.min(w / W, h / H)));
  let left, top;
  if (!show) {
    scale = fit(vw, vh);
    left = Math.floor((vw - W * scale) / 2); top = Math.floor((vh - H * scale) / 2);
  } else if (vh > vw) {
    // portrait phone: game on top, controls underneath
    scale = fit(vw, vh * 0.6);
    left = Math.floor((vw - W * scale) / 2); top = 8;
    const b = Math.max(46, Math.min(72, Math.floor(vw / 6.2)));
    touchEl.style.setProperty('--b', b + 'px');
    const ctlTop = top + H * scale + 14;
    Object.assign(padEl.style, { left: '14px', top: ctlTop + 44 + 'px', right: '', bottom: '' });
    Object.assign(actsEl.style, { right: '14px', top: ctlTop + 44 + 'px', left: '', bottom: '' });
    Object.assign(sysEl.style, { right: '14px', top: ctlTop + 'px', left: '', bottom: '' });
  } else {
    // landscape: keep side gutters for the thumbs when we can
    scale = fit(vw, vh);
    if ((vw - W * scale) / 2 < 70 && scale > 1 && (vw - W * (scale - 1)) / 2 >= 70) scale -= 1;
    left = Math.floor((vw - W * scale) / 2); top = Math.floor((vh - H * scale) / 2);
    const gutter = left;
    const b = Math.max(30, Math.min(60, Math.floor(Math.min(gutter - 12, vh * 0.42) / 3)));
    touchEl.style.setProperty('--b', b + 'px');
    Object.assign(padEl.style, { left: '8px', bottom: '10px', top: '', right: '' });
    Object.assign(actsEl.style, { right: '8px', bottom: '10px', top: '', left: '' });
    Object.assign(sysEl.style, { right: '8px', top: '8px', left: '', bottom: '' });
  }
  Object.assign(canvas.style, { width: W * scale + 'px', height: H * scale + 'px', left: left + 'px', top: top + 'px' });
  rect = { left, top, width: W * scale, height: H * scale };
  applyTouchConfig(game.touchConfig());
  placeBoxArt(left, top, W * scale, H * scale);
}
game.onSettingsChanged = layout;
window.addEventListener('resize', layout);
window.addEventListener('orientationchange', () => setTimeout(layout, 50));

const btn = a => touchEl.querySelector(`[data-a="${a}"]`);
const DEFAULT_LABELS = { up: '▲', down: '▼', left: '◀', right: '▶' };
function applyTouchConfig(cfg) {
  if (!cfg) return;
  const dirs = cfg.dirs || 'none';
  const showDir = { up: /all|ud/.test(dirs), down: /all|ud/.test(dirs), left: /all|lr/.test(dirs), right: /all|lr/.test(dirs) };
  for (const d of Object.keys(showDir)) {
    const b = btn(d);
    b.classList.toggle('gone', !showDir[d]);
    b.textContent = (cfg.labels && cfg.labels[d]) ? `${DEFAULT_LABELS[d]} ${cfg.labels[d]}` : DEFAULT_LABELS[d];
  }
  padEl.classList.toggle('wide', dirs === 'ud' && !!cfg.labels);
  for (const a of ['act', 'x', 'z']) {
    const b = btn(a), label = cfg[a];
    b.classList.toggle('gone', !label);
    if (label) b.textContent = label;
  }
}
game.onTouchConfig = applyTouchConfig;

for (const b of touchEl.querySelectorAll('button')) {
  const a = b.dataset.a;
  const down = e => { e.preventDefault(); b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch { /* */ } input.vdown(a); };
  const up = e => { e.preventDefault(); b.classList.remove('on'); input.vup(a); };
  b.addEventListener('pointerdown', down);
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  b.addEventListener('contextmenu', e => e.preventDefault());
}

const toBase = (cx, cy) => ({ x: Math.floor(((cx - rect.left) / rect.width) * W), y: Math.floor(((cy - rect.top) / rect.height) * H) });
input.attach(window, canvas, toBase);
// Auto-pause when the tab is hidden mid-mission
document.addEventListener('visibilitychange', () => { if (document.hidden) game.pause(); music.setPaused('hidden', document.hidden); });


// ---------- box art: letterbox control + lightbox, never covers the canvas ----------
const boxBtn = document.getElementById('boxart-btn');
const boxDlg = document.getElementById('boxart');
function placeBoxArt(left, top, cw, ch) {
  if (!boxBtn) return;
  const vw = window.innerWidth, vh = window.innerHeight;
  const pad = 12, right = vw - (left + cw), bottom = vh - (top + ch), side = Math.max(left, right);
  let x, y, w, show = true, thumb = false, tiny = false;
  if (side >= 28) {
    thumb = true;
    w = Math.min(Math.max(24, side - pad * 2), 160);
    let th = Math.round(w * 747 / 600);
    const maxH = Math.max(40, ch - pad * 2);
    if (th > maxH) { w = Math.max(24, Math.round(maxH * 600 / 747)); th = Math.round(w * 747 / 600); }
    tiny = w < 50;
    const gutterLeft = left >= right;
    x = gutterLeft ? Math.floor((left - w) / 2) : left + cw + Math.floor((right - w) / 2);
    y = top + Math.floor((ch - th) / 2);
    boxBtn.style.width = w + 'px';
  } else if (top >= 24) {
    boxBtn.style.width = '';
    x = pad; y = Math.max(pad, Math.floor((top - 22) / 2));
  } else if (bottom >= 24 && !game.touchVisible) {
    boxBtn.style.width = '';
    x = pad; y = top + ch + Math.max(pad, Math.floor((bottom - 22) / 2));
  } else {
    show = false;
  }
  boxBtn.hidden = !show;
  boxBtn.classList.toggle('thumb', thumb);
  boxBtn.classList.toggle('tiny', tiny);
  if (show) Object.assign(boxBtn.style, { left: x + 'px', top: y + 'px' });
}
function openBoxArt() { if (boxDlg) { boxDlg.hidden = false; boxBtn && boxBtn.setAttribute('aria-expanded', 'true'); } }
function closeBoxArt() { if (boxDlg) { boxDlg.hidden = true; boxBtn && boxBtn.setAttribute('aria-expanded', 'false'); } }
if (boxBtn) boxBtn.addEventListener('click', e => { e.preventDefault(); openBoxArt(); });
if (boxDlg) boxDlg.addEventListener('click', e => { if (e.target === boxDlg || e.target.id === 'boxart-close') closeBoxArt(); });
window.addEventListener('keydown', e => { if (e.key === 'Escape' && boxDlg && !boxDlg.hidden) { e.preventDefault(); closeBoxArt(); } });

// ---------- loop ----------
let last = performance.now();
function frame(ts) {
  const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
  last = ts;
  game.update(dt);
  game.draw();
  requestAnimationFrame(frame);
}
game.setScene(deps.title(game));
layout();
requestAnimationFrame(frame);

// ---------- PWA: versioned SW + guarded one-time reload on update ----------
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return; // first install: nothing stale on screen
    const key = 'snc-sw-reloaded-' + VERSION;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    location.reload();
  });
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}

// ---------- debug hook (only with ?test=1) ----------
if (TEST) {
  window.__game = {
    version: VERSION,
    endings: ENDING_IDS, eggs: EGG_IDS,
    state() {
      const s = game.scene;
      return {
        scene: s && s.name, phase: s && s.phase, overlays: game.overlays.map(o => o.constructor.name), transition: !!game.trans,
        dialogue: !!(s && s.dlg && !s.dlg.done), card: !!(s && s.card), level: s && s.debugState ? s.debugState() : null,
        save: JSON.parse(JSON.stringify(game.save)), touchVisible: !!game.touchVisible, scale, touch: game.touchConfig(),
        toast: game.toasts[0] ? game.toasts[0].title : null, music: music.info(),
      };
    },
    jump(i) { game.trans = null; game.setScene(deps.level(game, i)); return true; },
    autoWin() {
      const s = game.scene;
      if (!(s instanceof LevelScene) || s.phase === 'won' || s.phase === 'leaving') return false;
      s.win(); return true;
    },
    pickEnding(id) { game.trans = null; game.setScene(deps.ending(game, id)); return true; },
    findAllEggs() { findAll(game.save); game.persist(); return EGG_IDS.length; },
    buttons() {
      const k = rect.width / W;
      return game.hitRegions.map(r => {
        const x0 = Math.max(0, r.x), y0 = Math.max(0, r.y), x1 = Math.min(W, r.x + r.w), y1 = Math.min(H, r.y + r.h);
        return { id: r.id, label: r.label, hidden: r.hidden, cx: rect.left + ((x0 + x1) / 2) * k, cy: rect.top + ((y0 + y1) / 2) * k, w: (x1 - x0) * k, h: (y1 - y0) * k };
      });
    },
  };
}
