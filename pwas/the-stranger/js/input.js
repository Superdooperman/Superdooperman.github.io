// One set of intentions from three kinds of hands: keyboard and mouse, a touch screen, any gamepad in any slot.
import settings, { isMobile } from './settings.js';

const BUTTONS = ['fire', 'aim', 'reload', 'roll', 'use', 'pause', 'up', 'down', 'left', 'right', 'ok', 'back'];
const KEYS = { KeyR: 'reload', Space: 'roll', KeyE: 'use', KeyF: 'use', Escape: 'pause', KeyP: 'pause', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'ok', Backspace: 'back' };
// standard mapping: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 back, 9 start, 12-15 d-pad
const PAD = { 0: ['use', 'ok'], 1: ['roll', 'back'], 2: ['reload'], 6: ['aim'], 7: ['fire'], 9: ['pause'], 12: ['up'], 13: ['down'], 14: ['left'], 15: ['right'] };

export function createInput(canvas, touchRoot) {
  const down = new Set(); // physical sources, "k:KeyW", "t:fire", "p:7"
  const brief = new Set(); // pressed since the last poll, so a tap between two slow frames still counts
  const held = {};
  const was = {};
  const hit = {};
  const inject = new Set();
  for (const b of BUTTONS) held[b] = was[b] = hit[b] = false;
  const mouse = { dx: 0, dy: 0 };
  const touch = { mx: 0, my: 0, dx: 0, dy: 0, rx: 0, ry: 0 };
  const pad = { mx: 0, my: 0, rx: 0, ry: 0, on: false, id: null, start: false };
  const fake = { mx: 0, my: 0, lx: 0, ly: 0 };
  let locked = false;
  let wantLock = false;

  const inp = {
    device: isMobile ? 'touch' : 'kbm', move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, held, hit, walk: false,
    onDevice: null, onLockLost: null, gesture: null, pad, playing: false, aimToggle: false,
    get locked() { return locked; },
  };
  let afterTouch = false; // stick drift alone does not take the controls back from a finger
  const setDevice = (d) => { if (inp.device !== d) { inp.device = d; inp.onDevice?.(d); } };

  // ---------------------------------------------------------------- keyboard and mouse
  addEventListener('keydown', (e) => {
    if (e.target?.closest?.('input,select') && e.code !== 'Escape') return;
    if (KEYS[e.code] || /^Key[WASD]$/.test(e.code)) e.preventDefault();
    if (e.repeat) return;
    down.add(`k:${e.code}`);
    brief.add(`k:${e.code}`);
    setDevice('kbm');
    inp.gesture?.();
  });
  addEventListener('keyup', (e) => down.delete(`k:${e.code}`));
  addEventListener('blur', () => { down.clear(); brief.clear(); resetTouch(); });
  // a tap on the bare canvas also arrives as a mouse click; it is still a finger, and must not put the touch controls away
  let finger = false;
  addEventListener('pointerdown', (e) => { finger = e.pointerType === 'touch'; if (finger) { afterTouch = true; if (inp.device === 'pad') setDevice('touch'); } }, { capture: true });
  canvas.addEventListener('mousedown', (e) => {
    setDevice(finger ? 'touch' : 'kbm');
    inp.gesture?.();
    if (inp.playing && !locked && canvas.requestPointerLock && !isMobile) { inp.lock(); if (e.button === 0) return; }
    down.add(`m:${e.button}`);
    brief.add(`m:${e.button}`);
  });
  addEventListener('mouseup', (e) => down.delete(`m:${e.button}`));
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('mousemove', (e) => { if (locked) { mouse.dx += e.movementX; mouse.dy += e.movementY; } });
  document.addEventListener('pointerlockchange', () => {
    const now = document.pointerLockElement === canvas;
    if (locked && !now && wantLock) { wantLock = false; inp.onLockLost?.(); }
    locked = now;
  });
  inp.lock = () => { wantLock = true; try { canvas.requestPointerLock()?.catch?.(() => { wantLock = false; }); } catch { wantLock = false; } };
  inp.unlock = () => { wantLock = false; if (document.pointerLockElement) document.exitPointerLock(); };

  // ---------------------------------------------------------------- touch: two floating sticks and a cluster of buttons
  const L = { id: null, x: 0, y: 0, el: touchRoot.querySelector('.stick.l') };
  const Rr = { id: null, x: 0, y: 0, px: 0, py: 0, el: touchRoot.querySelector('.stick.r') };
  const btn = new Map(); // pointerId -> { name, el }
  const REACH = 52;
  const knob = (s, x, y) => { s.el.firstElementChild.style.transform = `translate(${x}px, ${y}px)`; };
  const show = (s, x, y) => { s.el.style.left = `${x}px`; s.el.style.top = `${y}px`; s.el.classList.add('on'); knob(s, 0, 0); };
  function resetTouch() {
    L.id = Rr.id = null;
    btn.clear();
    Object.assign(touch, { mx: 0, my: 0, dx: 0, dy: 0, rx: 0, ry: 0 });
    for (const s of [L, Rr]) { s.el.classList.remove('on'); s.el.style.left = s.el.style.top = ''; knob(s, 0, 0); }
    for (const k of [...down]) if (k[0] === 't') down.delete(k);
    touchRoot.querySelectorAll('.tb.down').forEach((b) => b.classList.remove('down'));
  }
  inp.resetTouch = () => { resetTouch(); inp.aimToggle = false; };
  touchRoot.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    setDevice('touch');
    inp.gesture?.();
    const b = e.target.closest('[data-b]');
    if (b) {
      const name = b.dataset.b;
      btn.set(e.pointerId, { name, el: b });
      b.classList.add('down');
      if (name === 'aim') inp.aimToggle = !inp.aimToggle;
      else { down.add(`t:${name}`); brief.add(`t:${name}`); }
      if (name !== 'fire') return;
      // the trigger thumb can also steer
      if (Rr.id === null) { Rr.id = e.pointerId; Rr.x = Rr.px = e.clientX; Rr.y = Rr.py = e.clientY; Rr.quiet = true; }
      return;
    }
    if (e.clientX < innerWidth * 0.45) {
      if (L.id !== null) return;
      L.id = e.pointerId;
      L.x = Math.max(70, e.clientX);
      L.y = Math.min(innerHeight - 70, Math.max(70, e.clientY));
      show(L, L.x, L.y);
    } else if (Rr.id === null) {
      Rr.id = e.pointerId;
      Rr.x = Rr.px = e.clientX;
      Rr.y = Rr.py = e.clientY;
      Rr.quiet = false;
      show(Rr, Rr.x, Rr.y);
    }
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerId === L.id) {
      let x = e.clientX - L.x;
      let y = e.clientY - L.y;
      const d = Math.hypot(x, y);
      if (d > REACH) { x *= REACH / d; y *= REACH / d; }
      touch.mx = x / REACH;
      touch.my = y / REACH;
      knob(L, x, y);
    } else if (e.pointerId === Rr.id) {
      touch.dx += e.clientX - Rr.px;
      touch.dy += e.clientY - Rr.py;
      Rr.px = e.clientX;
      Rr.py = e.clientY;
      let x = e.clientX - Rr.x;
      let y = e.clientY - Rr.y;
      const d = Math.hypot(x, y);
      if (d > REACH) { x *= REACH / d; y *= REACH / d; }
      // past the rim the stick keeps turning you
      const k = Math.max(0, d / REACH - 0.75);
      touch.rx = d ? (x / REACH) * Math.min(1, k * 1.6) : 0;
      touch.ry = d ? (y / REACH) * Math.min(1, k * 1.6) : 0;
      if (!Rr.quiet) knob(Rr, x, y);
    }
  }, { passive: true });
  const lift = (e) => {
    const b = btn.get(e.pointerId);
    if (b) { b.el.classList.remove('down'); btn.delete(e.pointerId); if (b.name !== 'aim') down.delete(`t:${b.name}`); }
    if (e.pointerId === L.id) { L.id = null; touch.mx = touch.my = 0; L.el.classList.remove('on'); L.el.style.left = L.el.style.top = ''; knob(L, 0, 0); }
    if (e.pointerId === Rr.id) { Rr.id = null; touch.rx = touch.ry = 0; Rr.el.classList.remove('on'); Rr.el.style.left = Rr.el.style.top = ''; knob(Rr, 0, 0); }
  };
  addEventListener('pointerup', lift);
  addEventListener('pointercancel', lift);

  // ---------------------------------------------------------------- gamepad: whichever slot is awake
  const dead = (v, z = 0.16) => (Math.abs(v) < z ? 0 : (v - Math.sign(v) * z) / (1 - z));
  const known = new Map(); // index -> how to read that pad
  /** Which axes are the right stick, the triggers and the d-pad. Pads without the standard mapping keep triggers and hat on axes. */
  function layout(g) {
    const ax = g.axes || [];
    const std = { id: g.id, look: [2, 3], trig: [], hat: -1 };
    if (g.mapping === 'standard' || ax.length < 6) return std;
    const trig = [2, 3, 4, 5].filter((i) => ax[i] < -0.9); // an untouched trigger rests at -1, an untouched stick at 0
    if (trig.length !== 2) return { ...std, hat: ax.length > 9 ? 9 : -1 };
    return { id: g.id, look: [2, 3, 4, 5].filter((i) => !trig.includes(i)), trig, hat: ax.length > 9 ? 9 : -1 };
  }
  /** One pad as buttons held and two sticks, whatever it leaves out. */
  function read(g) {
    const ax = (i) => { const v = g.axes?.[i]; return Number.isFinite(v) ? v : 0; };
    const lay = known.get(g.index);
    const b = new Set();
    // some triggers only ever report an analogue value
    for (let i = 0; i < (g.buttons?.length || 0); i++) { const v = g.buttons[i]; if (v && (v.pressed || v.value > 0.35)) b.add(i); }
    lay.trig.forEach((i, k) => { if (ax(i) > -0.3) b.add(6 + k); });
    if (lay.hat >= 0 && Math.abs(ax(lay.hat)) <= 1.01) { // eight steps clockwise from up; centred sits outside -1..1, or at 0 before its first report
      const v = ax(lay.hat);
      if (v !== 0) { const k = Math.round((v + 1) * 3.5); if ([7, 0, 1].includes(k)) b.add(12); if ([1, 2, 3].includes(k)) b.add(15); if ([3, 4, 5].includes(k)) b.add(13); if ([5, 6, 7].includes(k)) b.add(14); }
    }
    return { g, b, s: [ax(0), ax(1), ax(lay.look[0]), ax(lay.look[1])] };
  }
  /** Every slot, every frame, whether or not the browser announced the pad. Says so when one comes or goes. */
  function scanPads() {
    let list = [];
    try { list = [...(navigator.getGamepads?.() || [])].filter((g) => g && g.connected !== false); } catch { /* blocked by policy */ }
    for (const g of list) { const k = known.get(g.index); if (k?.id !== g.id) { known.set(g.index, layout(g)); if (!k) inp.onPad?.(true); } }
    for (const i of [...known.keys()]) if (!list.some((g) => g.index === i)) { known.delete(i); inp.onPad?.(false); }
    return list.map(read);
  }
  let padWas = new Set();
  function pollPad() {
    const live = scanPads();
    for (const k of [...down]) if (k[0] === 'p') down.delete(k);
    pad.on = !!live.length;
    pad.start = false;
    if (!live.length) { pad.mx = pad.my = pad.rx = pad.ry = 0; pad.id = null; padWas = new Set(); if (inp.device === 'pad') setDevice(isMobile ? 'touch' : 'kbm'); return; }
    // stay with the pad in hand; move to another only when that one is touched and this one is not
    const pushed = (p, z) => p.s.some((v) => Math.abs(v) > z);
    const busy = (p) => p.b.size > 0 || pushed(p, 0.35);
    let p = live.find((x) => x.g.index === pad.id);
    if (!p || !busy(p)) p = live.find(busy) || p || live.find((x) => x.g.mapping === 'standard') || live[0];
    if (p.g.index !== pad.id) { pad.id = p.g.index; padWas = new Set(); }
    [pad.mx, pad.my, pad.rx, pad.ry] = p.s.map((v) => dead(v));
    for (const i of p.b) if (PAD[i]) down.add(`p:${i}`);
    pad.start = p.b.has(9) && !padWas.has(9);
    const pressed = [...p.b].some((i) => !padWas.has(i));
    padWas = p.b;
    if (pressed || pushed(p, afterTouch ? 0.6 : 0.35)) {
      afterTouch = false;
      setDevice('pad');
      try { inp.gesture?.(); } catch (e) { console.warn(e.message); } // sound trouble must not cost him the controls
    }
  }
  // listening at all is what makes some browsers report pads; the polling does the rest
  for (const t of ['gamepadconnected', 'gamepaddisconnected']) addEventListener(t, scanPads);
  inp.vibrate = (ms, k) => {
    if (!settings.haptics || inp.device !== 'pad') return;
    try { navigator.getGamepads()[pad.id]?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k * 0.7 })?.catch?.(() => {}); } catch { /* unsupported */ }
  };

  // ---------------------------------------------------------------- once a frame
  inp.poll = (dt) => {
    pollPad();
    const now = Object.fromEntries(BUTTONS.map((b) => [b, inject.has(b)]));
    for (const k of new Set([...down, ...brief])) {
      const [src, id] = [k[0], k.slice(2)];
      if (src === 'k' && KEYS[id]) now[KEYS[id]] = true;
      else if (src === 'm') { if (id === '0') now.fire = true; if (id === '2') now.aim = true; } else if (src === 't') now[id] = true;
      else if (src === 'p') for (const b of PAD[id]) now[b] = true;
    }
    brief.clear();
    if (inp.device === 'touch' && inp.aimToggle) now.aim = true;
    for (const b of BUTTONS) { hit[b] = now[b] && !was[b]; held[b] = now[b]; was[b] = now[b]; }
    const k = (c) => (down.has(`k:${c}`) ? 1 : 0);
    let x = k('KeyD') - k('KeyA') + touch.mx + pad.mx + fake.mx;
    let y = k('KeyS') - k('KeyW') + touch.my + pad.my + fake.my;
    if (inp.device === 'pad' && !inp.menu) { const h = (i) => (down.has(`p:${i}`) ? 1 : 0); x += h(15) - h(14); y += h(13) - h(12); }
    if (inp.device === 'kbm' && !inp.menu) { x += k('ArrowRight') - k('ArrowLeft'); y += k('ArrowDown') - k('ArrowUp'); }
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    inp.move.x = x;
    inp.move.y = y;
    inp.walk = !!(k('ShiftLeft') || k('ShiftRight'));
    // look, in radians; y positive looks up
    const s = settings.sensitivity;
    const curve = (v) => Math.sign(v) * Math.abs(v) ** 1.7;
    const slow = held.aim ? 0.55 : 1;
    let lx = mouse.dx * 0.0022 * (held.aim ? 0.7 : 1) + touch.dx * 0.0062 * (held.aim ? 0.72 : 1);
    let ly = mouse.dy * 0.0022 * (held.aim ? 0.7 : 1) + touch.dy * 0.0050 * (held.aim ? 0.72 : 1);
    lx += (curve(pad.rx) * 3.1 + touch.rx * 2.2) * slow * dt;
    ly += (curve(pad.ry) * 2.1 + touch.ry * 1.3) * slow * dt;
    inp.look.x = lx * s + fake.lx * dt;
    inp.look.y = (ly * s * (settings.invert ? -1 : 1) + fake.ly * dt) * -1;
    mouse.dx = mouse.dy = touch.dx = touch.dy = 0;
  };
  inp.flush = () => { for (const b of BUTTONS) { hit[b] = false; was[b] = true; } };
  // for the test hook
  inp.inject = (b, on = true) => (on ? inject.add(b) : inject.delete(b));
  inp.stick = (mx, my, lx = 0, ly = 0) => Object.assign(fake, { mx, my, lx, ly });
  return inp;
}
