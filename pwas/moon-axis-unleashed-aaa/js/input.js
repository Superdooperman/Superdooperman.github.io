// Keyboard, mouse, gamepad and touch, folded into one steering sample per frame.
import settings from './settings.js';

const keys = new Set();
const edges = new Set();
const mouse = { x: 0, y: 0, active: false, fire: false };
const touch = { x: 0, y: 0, on: false, fire: false, boost: false };
let enabled = false;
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
  addEventListener('gamepadconnected', scanPads);
  addEventListener('gamepaddisconnected', scanPads);
  // A finger on the glass brings the touch controls back.
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    afterTouch = true;
    setUsing(false);
  }, { capture: true });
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

// ---------------------------------------------------------------- gamepad (standard mapping)

const DEAD = 0.15;
const [A, B, X, Y, LB, RB, LT, RT, , START, , , UP, DOWN, LEFT, RIGHT] = Array.from({ length: 16 }, (_, i) => i);
const known = new Set();
let was = new Set(); // buttons down at the last poll
let mute = new Set(); // buttons held across a change of screen: ignored until let go
let padId = null;
let using = false;
let afterTouch = false;
let navDir = '';
let navAt = 0;
const pad = { on: false, x: 0, y: 0, fire: false, boost: false, roll: 0, start: false, accept: false, back: false, navX: 0, navY: 0 };

const down = (g) => {
  const s = new Set();
  // Some triggers only ever report an analogue value.
  g.buttons.forEach((b, i) => { if (b && (b.pressed || b.value > 0.4)) s.add(i); });
  return s;
};
const reach = (g) => Math.hypot(g.axes[0] || 0, g.axes[1] || 0);

function setUsing(on) {
  if (using === on) return;
  using = on;
  document.body.classList.toggle('pad', on);
}

/** Every connected pad, whatever slot the browser gave it. Announces arrivals and departures. */
function scanPads() {
  let list = [];
  try { list = [...(navigator.getGamepads?.() || [])].filter((g) => g && g.connected !== false); } catch { /* blocked by policy */ }
  const now = new Set(list.map((g) => g.index));
  for (const i of now) {
    if (known.has(i)) continue;
    known.add(i);
    api.onPad?.(true);
  }
  for (const i of [...known]) {
    if (now.has(i)) continue;
    known.delete(i);
    const mine = i === padId;
    if (mine) padId = null;
    const flying = mine && using;
    if (!now.size) setUsing(false);
    api.onPad?.(false, flying);
  }
  return list;
}

function pollPad() {
  Object.assign(pad, { on: false, x: 0, y: 0, fire: false, boost: false, roll: 0, start: false, accept: false, back: false, navX: 0, navY: 0 });
  const list = scanPads();
  if (!list.length) {
    was.clear();
    mute.clear();
    navDir = '';
    return pad;
  }
  // Stay with the pad in hand; move to another only when it is the one being used.
  const busy = (g) => down(g).size > 0 || reach(g) > 0.5;
  let g = list.find((p) => p.index === padId);
  if (!g || !busy(g)) g = list.find(busy) || g || list.find((p) => p.mapping === 'standard') || list[0];
  if (g.index !== padId) {
    padId = g.index;
    was = new Set();
    mute = new Set();
  }
  const raw = down(g);
  const fresh = (i) => raw.has(i) && !was.has(i);
  const pressed = [...raw].some((i) => !was.has(i));
  for (const i of [...mute]) if (!raw.has(i)) mute.delete(i);
  const held = (...n) => n.some((i) => raw.has(i) && !mute.has(i));

  // Radial deadzone, rescaled so the edge of it reads as zero.
  const ax = g.axes[0] || 0;
  const ay = g.axes[1] || 0;
  const m = Math.hypot(ax, ay);
  const k = m > DEAD ? Math.min(1, (m - DEAD) / (1 - DEAD)) / m : 0;
  // After a touch, stick drift alone does not take the controls back.
  if (pressed || m > (afterTouch ? 0.5 : DEAD * 1.6)) {
    afterTouch = false;
    setUsing(true);
    if (k || pressed) mouse.active = false;
  }
  if (pressed) api.onPadPress?.();

  const dx = (held(RIGHT) ? 1 : 0) - (held(LEFT) ? 1 : 0);
  const dy = (held(UP) ? 1 : 0) - (held(DOWN) ? 1 : 0);
  pad.on = true;
  pad.x = dx || curve(ax * k);
  pad.y = dy || curve(-ay * k);
  pad.fire = held(RT, A, X);
  pad.boost = held(LT, Y);
  pad.roll = fresh(RB) ? 1 : fresh(LB) ? -1 : 0;
  pad.start = fresh(START);
  pad.accept = fresh(A);
  pad.back = fresh(B);

  // Menu direction: one step on the push, then a steady repeat while held.
  const nx = dx || (Math.abs(ax) > 0.55 && Math.abs(ax) >= Math.abs(ay) ? Math.sign(ax) : 0);
  const ny = dx ? 0 : dy ? -dy : !nx && Math.abs(ay) > 0.55 ? Math.sign(ay) : 0;
  const dir = nx || ny ? `${nx},${ny}` : '';
  const t = performance.now();
  if (dir && (dir !== navDir || t >= navAt)) {
    pad.navX = nx;
    pad.navY = ny;
    navAt = t + (dir === navDir ? 130 : 400);
  }
  navDir = dir;
  was = raw;
  return pad;
}

/** One sample per frame. roll: 0 none, +/-1 forced side, 2 follow the stick. */
function sample() {
  const k = (...c) => c.some((x) => keys.has(x));
  const e = (...c) => c.some((x) => edges.has(x));
  let x = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0);
  let y = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0);
  let source = 'keys';
  const g = pollPad();
  if (touch.on) {
    x = curve(touch.x);
    y = curve(touch.y);
    source = 'touch';
  } else if (g.x || g.y) {
    x = g.x;
    y = g.y;
    source = 'pad';
  } else if (mouse.active && !x && !y) {
    x = curve(mouse.x);
    y = curve(mouse.y);
    source = 'mouse';
  }
  out.x = clamp1(x * settings.sensitivity);
  out.y = clamp1(y * settings.sensitivity) * (settings.invert ? -1 : 1);
  out.source = source;
  out.fire = k('Space') || mouse.fire || touch.fire || g.fire;
  out.boost = k('KeyB', 'KeyF') || touch.boost || g.boost;
  out.roll = e('ShiftLeft', 'ShiftRight', 'KeyE', 'MouseRight', 'TouchRoll') ? 2 : e('KeyQ') ? -1 : g.roll;
  out.pause = e('KeyP', 'Escape') || g.start;
  edges.clear();
  return out;
}

const api = {
  init,
  sample,
  mouse,
  /** The gamepad half of the last sample, menu edges included. */
  pad,
  get padInUse() { return using; },
  /** (connected, wasFlying) when a controller comes or goes. */
  onPad: null,
  onPadPress: null,
  setEnabled(on) {
    enabled = on;
    mouse.fire = false;
    mouse.active = false;
    edges.clear();
    mute = new Set(was);
  },
};

export default api;
