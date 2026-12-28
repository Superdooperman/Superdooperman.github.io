// Keyboard, mouse, gamepad and touch, folded into one steering sample per frame.
import settings from './settings.js';

const keys = new Set();
const edges = new Set();
const mouse = { x: 0, y: 0, active: false, fire: false };
const touch = { x: 0, y: 0, on: false, fire: false, boost: false };
let enabled = false;
let pad = {};
const out = { x: 0, y: 0, fire: false, boost: false, roll: 0, pause: false, source: 'keys' };

const STEER = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
const clamp1 = (v) => Math.max(-1, Math.min(1, v));
const curve = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.05) ** 1.35 * 1.07;

function init() {
  addEventListener('keydown', (e) => {
    if (e.target?.matches?.('input, select')) return;
    if (enabled && (STEER.has(e.code) || e.code === 'Tab')) e.preventDefault();
    if (!e.repeat) edges.add(e.code);
    keys.add(e.code);
    if (STEER.has(e.code) && e.code !== 'Space') mouse.active = false;
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => {
    keys.clear();
    mouse.fire = false;
    touch.fire = touch.boost = touch.on = false;
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = Math.min(innerWidth, innerHeight) * 0.42;
    mouse.x = clamp1((e.clientX - innerWidth / 2) / r);
    mouse.y = clamp1((innerHeight / 2 - e.clientY) / r);
    mouse.active = true;
  });
  const cv = document.getElementById('game');
  cv.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (e.button === 0) mouse.fire = true;
    if (e.button === 2) edges.add('MouseRight');
  });
  addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse' && e.button === 0) mouse.fire = false; });
  addEventListener('contextmenu', (e) => { if (enabled) e.preventDefault(); });
  initTouch();
}

function initTouch() {
  const zone = document.getElementById('stick');
  const knob = document.getElementById('stick-knob');
  let id = null;
  let ox = 0;
  let oy = 0;
  const R = 52;
  const place = (x, y) => { knob.style.transform = `translate(${x}px, ${y}px)`; };
  zone.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    id = e.pointerId;
    zone.setPointerCapture(id);
    const b = zone.getBoundingClientRect();
    ox = b.left + b.width / 2;
    oy = b.top + b.height / 2;
    touch.on = true;
    move(e);
  });
  const move = (e) => {
    if (e.pointerId !== id) return;
    let dx = e.clientX - ox;
    let dy = e.clientY - oy;
    const l = Math.hypot(dx, dy);
    if (l > R) {
      dx *= R / l;
      dy *= R / l;
    }
    touch.x = dx / R;
    touch.y = -dy / R;
    place(dx, dy);
  };
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null;
    touch.on = false;
    touch.x = touch.y = 0;
    place(0, 0);
  };
  zone.addEventListener('pointermove', move);
  zone.addEventListener('pointerup', end);
  zone.addEventListener('pointercancel', end);
  const hold = (el, down, up) => {
    const b = document.getElementById(el);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      b.classList.add('on');
      down();
    });
    for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => { b.classList.remove('on'); up?.(); });
  };
  hold('t-fire', () => { touch.fire = true; }, () => { touch.fire = false; });
  hold('t-boost', () => { touch.boost = true; }, () => { touch.boost = false; });
  hold('t-roll', () => edges.add('TouchRoll'));
}

function gamepad() {
  const g = navigator.getGamepads?.()[0];
  if (!g) return null;
  const b = (i) => !!g.buttons[i]?.pressed;
  const dead = (v) => (Math.abs(v) < 0.14 ? 0 : v);
  const now = { a: b(0), rb: b(5), lb: b(4), start: b(9) };
  const r = { x: dead(g.axes[0] || 0), y: -dead(g.axes[1] || 0), fire: b(7) || b(0), boost: b(6), roll: now.rb && !pad.rb ? 1 : now.lb && !pad.lb ? -1 : 0, pause: now.start && !pad.start };
  pad = now;
  return r;
}

/** One sample per frame. roll: 0 none, +/-1 forced side, 2 follow the stick. */
function sample() {
  const k = (...c) => c.some((x) => keys.has(x));
  const e = (...c) => c.some((x) => edges.has(x));
  let x = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0);
  let y = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0);
  let source = 'keys';
  const g = gamepad();
  if (touch.on) {
    x = curve(touch.x);
    y = curve(touch.y);
    source = 'touch';
  } else if (g && (g.x || g.y)) {
    x = curve(g.x);
    y = curve(g.y);
    source = 'pad';
  } else if (mouse.active && !x && !y) {
    x = curve(mouse.x);
    y = curve(mouse.y);
    source = 'mouse';
  }
  out.x = clamp1(x * settings.sensitivity);
  out.y = clamp1(y * settings.sensitivity) * (settings.invert ? -1 : 1);
  out.source = source;
  out.fire = k('Space') || mouse.fire || touch.fire || !!g?.fire;
  out.boost = k('KeyB', 'KeyF') || touch.boost || !!g?.boost;
  out.roll = e('ShiftLeft', 'ShiftRight', 'KeyE', 'MouseRight', 'TouchRoll') ? 2 : e('KeyQ') ? -1 : g?.roll || 0;
  out.pause = e('KeyP', 'Escape') || !!g?.pause;
  edges.clear();
  return out;
}

export default {
  init,
  sample,
  mouse,
  setEnabled(on) {
    enabled = on;
    mouse.fire = false;
    mouse.active = false;
    edges.clear();
  },
};
