import { swipeDodge } from './feel.js';
import { SETTINGS } from './config.js';

// Input abstraction: keyboard, touch buttons and gamepads all feed one set of actions.
// The sim reads a snapshot { held, pressed } taken once per fixed step, so edges
// ("pressed this step") match v1, which compared each step's keys with the previous step's.
//
// Actions follow the v2 pad (BRIEF: D-pad, A jump, B line, Start, Select), plus two
// v1-compat actions the ported engine still uses until M1's controls replace them:
// 'use' (v1 E / Enter) and 'crouch' (v1 C; in v2 DOWN crouches, and C is the PULL key now).
// H controls (feel pass 1): 'fire' is the SWING grapple button (B), 'pull' the PULL grapple button
// (the earned warp-pull; until it is had PULL fires a swing too). 'pullToggle' switches what B fires
// (one-button accessibility option), and that choice carries from room to room.
export const ACTIONS = ['left', 'right', 'up', 'down', 'jump', 'fire', 'start', 'select', 'use', 'crouch', 'yank', 'dodge', 'attack', 'pullToggle', 'snap', 'pull', 'item', 'lark'];

/** Control layouts (nl-lark, Nov 11 2026). 'compact' (the beta default): four buttons, Jump /
 *  Grapple / Dash / Item (hold Grapple on the line to zip), plus Lark Mode and Start. 'classic' (?controls=classic): the ten
 *  button map from feel pass 1, exactly as it was. SETTINGS.controlsLayout picks one. */
export const LAYOUTS = Object.freeze(['compact', 'classic']);
export const layoutOf = (l) => (l === 'classic' ? 'classic' : 'compact');
export const currentLayout = () => layoutOf(SETTINGS.controlsLayout);

/** Classic keyboard per BRIEF (arrows/WASD, Z/Space = A, X/J = B, Enter = Start, Shift = Select),
 *  plus v1's E (use), and C / L = PULL (C was v1's crouch; DOWN crouches). (M0 also mapped Enter to use like v1; in M1 Enter is
 *  Start only, which pauses. The v1-controls parity replay uses E.) */
export const CLASSIC_KEY_MAP = Object.freeze({
  ArrowLeft: ['left'], KeyA: ['left'],
  ArrowRight: ['right'], KeyD: ['right'],
  ArrowUp: ['up'], KeyW: ['up'],
  ArrowDown: ['down'], KeyS: ['down'],
  Space: ['jump'], KeyZ: ['jump'],
  KeyJ: ['fire'], KeyX: ['fire'],
  Enter: ['start'], Escape: ['start'],
  ShiftLeft: ['select'], ShiftRight: ['select'],
  KeyE: ['use'],
  KeyC: ['pull'], KeyL: ['pull'], // PULL grapple: Z jump / X swing / C pull / V zip, or J swing / K zip / L pull
  KeyK: ['yank'], KeyV: ['yank'], // swing-feel: the separate zip key (always mapped; holding SWING on the line zips too)
  KeyQ: ['dodge'], // feel pass 1: the dash. Touch uses a swipe (feel.js), not a button.
  KeyF: ['attack'],
  KeyG: ['pullToggle'], // what B fires, swing / pull (also pad Y). Accessibility; PULL has its own buttons.
});

/** Compact keyboard: a left-hand Z/X/C cluster and a right-hand J/K/L cluster. Round 4: zip is
 *  Grapple held on the line, so C and K are free and do nothing. Dash (dodge) took the strike, Item (E / I) is the smoke pellet, Lark Mode is
 *  Shift or F. Use is UP in range of a note / tower (the sim decides). No select key: the pause
 *  menu has a TITLE row. No pull-toggle key: it is a title setting. */
export const COMPACT_KEY_MAP = Object.freeze({
  ArrowLeft: ['left'], KeyA: ['left'],
  ArrowRight: ['right'], KeyD: ['right'],
  ArrowUp: ['up'], KeyW: ['up'],
  ArrowDown: ['down'], KeyS: ['down'],
  Space: ['jump'], KeyZ: ['jump'],
  KeyX: ['fire'], KeyJ: ['fire'],
  KeyQ: ['dodge'], KeyL: ['dodge'],
  KeyE: ['item'], KeyI: ['item'],
  ShiftLeft: ['lark'], ShiftRight: ['lark'], KeyF: ['lark'],
  Enter: ['start'], Escape: ['start'],
});

/** Classic Gamepad API "standard" mapping (feel-fix-3).
 *  0 A jump, 1 B swing (fire), 2 X pull, 3 Y pull-toggle (what B fires), 4 LB dodge, 5 RB yank,
 *  6 LT attack, 7 RT analog snap-reel, 8 select, 9 Start pause,
 *  12-15 D-pad. Left stick moves. Right stick aims (see PAD_AIM_DEADZONE). */
export const CLASSIC_PAD_BUTTONS = Object.freeze({ 0: 'jump', 1: 'fire', 2: 'pull', 3: 'pullToggle', 4: 'dodge', 5: 'yank', 6: 'attack', 8: 'select', 9: 'start', 12: 'up', 13: 'down', 14: 'left', 15: 'right' });
/** Compact pad: 0 A jump, 1 B grapple (held on the line: zip), 4 LB dash, 5 RB item, 6 LT Lark Mode, 7 RT analog
 *  snap-reel (unchanged), 8 select (pause menu only), 9 Start. X (2) and Y (3) are free. */
export const COMPACT_PAD_BUTTONS = Object.freeze({ 0: 'jump', 1: 'fire', 4: 'dodge', 5: 'item', 6: 'lark', 8: 'select', 9: 'start', 12: 'up', 13: 'down', 14: 'left', 15: 'right' });

/** The default (compact) maps. keyMapFor / padButtonsFor give either layout. */
export const KEY_MAP = COMPACT_KEY_MAP;
export const PAD_BUTTONS = COMPACT_PAD_BUTTONS;
export const keyMapFor = (layout = currentLayout()) => (layoutOf(layout) === 'classic' ? CLASSIC_KEY_MAP : COMPACT_KEY_MAP);
export const padButtonsFor = (layout = currentLayout()) => (layoutOf(layout) === 'classic' ? CLASSIC_PAD_BUTTONS : COMPACT_PAD_BUTTONS);
export const PAD_DEADZONE = 0.3; // left stick: a push shorter than this (either way) is nothing
export const PAD_VERTICAL = 0.5; // ...and up / down need this much, so a walk with a sloppy thumb is not a crouch
export const PAD_AIM_DEADZONE = 0.25;
export const PAD_SNAP_THRESHOLD = 0.6; // RT analog (button 7)
export const PAD_AFTER_TOUCH = 0.6; // after a finger, only a push this big (or a button) takes the controls back: drift does not

export function actionsFromKeys(codes, layout) {
  const map = keyMapFor(layout);
  const out = new Set();
  for (const c of codes) for (const a of map[c] || []) out.add(a);
  return out;
}

const num = (v) => (Number.isFinite(v) ? v : 0);
/** Is there a pad in this slot? Slots can be null, and some browsers leave `connected` out, so only
 *  an explicit false means gone. */
const livePad = (p) => !!p && p.connected !== false;
const downAt = (b, at = 0.5) => (typeof b === 'number' ? b > at : !!b && (!!b.pressed || num(b.value) > at));

/** Where a pad keeps things. Standard mapping: buttons 0-17 and four axes. Without it (mapping ''),
 *  triggers and the D-pad are often axes: a trigger rests at -1, a stick at 0, and a hat is one axis
 *  of eight steps (axis 9) or a pair (6, 7 of 8). Raw Xbox-style pads (11 buttons, triggers on axes)
 *  also number Select / Start 6 / 7. Returns { look, trig, hat, hatPair, remap }. */
export function padLayout(p) {
  const ax = (p && p.axes) || []; const n = (p && p.buttons && p.buttons.length) || 0;
  const lay = { look: [2, 3], trig: [], hat: -1, hatPair: -1, remap: null };
  if (!p || p.mapping === 'standard' || ax.length < 6) return lay;
  for (const [l, r] of [[2, 5], [3, 4], [4, 5]]) {
    if (num(ax[l]) < -0.98 && num(ax[r]) < -0.98) { lay.trig = [l, r]; lay.look = [2, 3, 4, 5].filter((i) => i !== l && i !== r); break; }
  }
  if (ax.length > 9) lay.hat = 9; else if (ax.length === 8) lay.hatPair = 6;
  if (lay.trig.length && n <= 11) lay.remap = { 6: 8, 7: 9, 8: 16, 9: 10, 10: 11 };
  return lay;
}

/** One pad in standard terms, whatever it leaves out: { b: Set of standard button numbers held,
 *  move: [x, y], look: [x, y] }. Never throws on a missing button or axis. */
export function readPad(p, lay = padLayout(p)) {
  const ax = (i) => num(p.axes && p.axes[i]);
  const b = new Set();
  const n = (p.buttons && p.buttons.length) || 0;
  for (let i = 0; i < n; i++) {
    const to = lay.remap ? lay.remap[i] ?? i : i;
    if (downAt(p.buttons[i], to === 7 ? PAD_SNAP_THRESHOLD : 0.5)) b.add(to);
  }
  lay.trig.forEach((i, k) => { if (ax(i) > (k ? 2 * PAD_SNAP_THRESHOLD - 1 : 0)) b.add(6 + k); });
  if (lay.hat >= 0) { // clockwise from up in eight steps, -1 to 1; centred reads outside that (or 0 before its first report)
    const v = ax(lay.hat);
    if (v !== 0 && Math.abs(v) <= 1.01) {
      const k = Math.round((v + 1) * 3.5);
      if (k === 7 || k <= 1) b.add(12);
      if (k >= 1 && k <= 3) b.add(15);
      if (k >= 3 && k <= 5) b.add(13);
      if (k >= 5 && k <= 7) b.add(14);
    }
  }
  if (lay.hatPair >= 0) {
    const hx = ax(lay.hatPair); const hy = ax(lay.hatPair + 1);
    if (hx < -0.5) b.add(14); if (hx > 0.5) b.add(15); if (hy < -0.5) b.add(12); if (hy > 0.5) b.add(13);
  }
  return { b, move: [ax(0), ax(1)], look: [ax(lay.look[0]), ax(lay.look[1])] };
}

/** Left stick as directions: a round dead zone, then eight ways. */
function stickDirs([x, y]) {
  const out = []; const m = Math.hypot(x, y);
  if (m < PAD_DEADZONE) return out;
  if (Math.abs(x) > 0.38 * m) out.push(x < 0 ? 'left' : 'right');
  if (Math.abs(y) > 0.38 * m && Math.abs(y) > PAD_VERTICAL) out.push(y < 0 ? 'up' : 'down');
  return out;
}

function addPadActions(out, st, buttons) {
  for (const i of st.b) { if (buttons[i]) out.add(buttons[i]); if (i === 7) out.add('snap'); }
  for (const d of stickDirs(st.move)) out.add(d);
}

/** Actions held on any pad in any slot. */
export function actionsFromPads(pads, layout) {
  const buttons = padButtonsFor(layout);
  const out = new Set();
  for (const p of pads || []) if (livePad(p)) addPadActions(out, readPad(p), buttons);
  return out;
}

const stickAim = ([x, y]) => (Math.hypot(x, y) >= PAD_AIM_DEADZONE ? { x, y } : null);
/** Right-stick aim vector in [-1,1], or null when under the deadzone / no pad. */
export function aimStickFromPads(pads) {
  for (const p of pads || []) {
    const a = livePad(p) ? stickAim(readPad(p).look) : null;
    if (a) return a;
  }
  return null;
}

/** The browser's pad list (Gamepad API), or [] when there is none. */
export function navigatorPads() {
  const nav = globalThis.navigator;
  if (!nav || typeof nav.getGamepads !== 'function') return [];
  try { return Array.from(nav.getGamepads() || []); } catch { return []; }
}

const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** layout: 'compact' | 'classic', or omitted to follow SETTINGS.controlsLayout at each read. */
export function createInput({ getGamepads = navigatorPads, layout } = {}) {
  const lay = () => layoutOf(layout ?? SETTINGS.controlsLayout);
  const keys = new Set();
  const touch = new Set();
  const touchTapped = new Set(); // nl-lark r3: the presses that came from the on-screen pad (pause quit confirm)
  const tapped = new Set(); // actions pressed since the last sample (a tap shorter than a step still counts,
  // and a release and press again between two samples is a fresh press, not a held key)
  let prev = new Set();
  let point = null;
  // Pads are found by looking, every sample, in every slot. The gamepadconnected event is only a
  // hint: it never fires again for a page that loads (or reloads) with the pad already on.
  const seen = new Map(); // slot -> { id, lay } of the pads the last look found
  let padWas = new Set(); // buttons down at the last sample, any pad ('slot:button')
  let afterTouch = false;
  const announce = (on, id) => { try { if (input.onPad) input.onPad(on, id); } catch { /* a notice must never cost the controls */ } };
  /** Look at every slot. Returns the pads found, read in standard terms. */
  function scanPads() {
    let list = [];
    try { list = Array.from((getGamepads && getGamepads()) || []); } catch { /* blocked by policy */ }
    const out = []; const now = new Set();
    list.forEach((p, i) => {
      if (!livePad(p)) return;
      const slot = Number.isInteger(p.index) ? p.index : i; const id = String(p.id ?? '');
      now.add(slot);
      let k = seen.get(slot);
      // raw pads show where their triggers are only once they have been moved, so keep looking
      if (!k || k.id !== id || (p.mapping !== 'standard' && !k.lay.trig.length)) { k = { id, lay: padLayout(p) }; seen.set(slot, k); }
      if (!input.pads.has(slot)) { input.pads.set(slot, id); announce(true, id); }
      out.push({ slot, ...readPad(p, k.lay) });
    });
    for (const [slot, k] of [...seen]) if (!now.has(slot)) { seen.delete(slot); if (input.pads.delete(slot)) announce(false, k.id); }
    return out;
  }
  const input = {
    /** 'key' | 'touch' | 'pad': whichever was used last (prompts show matching button names). */
    device: 'key',
    /** True only for the sample that just read a pad button or a pushed stick. */
    padUsed: false,
    /** Gamepads known (slot -> id): found by looking each sample, or announced by the browser. */
    pads: new Map(),
    /** onPad(connected, id): a pad came or went. onPadPress(): a pad button just went down. */
    onPad: null,
    onPadPress: null,
    get layout() { return lay(); },
    keyDown(code) { const map = keyMapFor(lay()); keys.add(code); for (const a of map[code] || []) tapped.add(a); if (map[code]) input.device = 'key'; },
    keyUp(code) { keys.delete(code); },
    setKeys(codes) { keys.clear(); for (const c of codes) keys.add(c); },
    touchSet(action, on) { if (on) { if (!touch.has(action)) { tapped.add(action); touchTapped.add(action); } touch.add(action); input.device = 'touch'; afterTouch = true; } else touch.delete(action); },
    /** A tap/click on the game screen at world tile coords (fires the line at a point there). */
    pointAt(x, y, device) { point = { x, y }; if (device) input.device = device; if (device === 'touch') afterTouch = true; },
    /** Touch gesture in CSS pixels. A swipe dodges and is not also a line tap. A tap commits
     *  on release, which is the same step as the press when both land before the next sample. */
    beginTouch(x, y, wx, wy) { afterTouch = true; input._gesture = { x, y, wx, wy, t: nowMs(), swiped: false }; },
    moveTouch(x, y) {
      const g = input._gesture;
      if (!g || g.swiped) return false;
      if (!input.noteSwipe(x - g.x, y - g.y, nowMs() - g.t)) return false;
      g.swiped = true;
      return true;
    },
    endTouch() {
      const g = input._gesture;
      input._gesture = null;
      if (!g || g.swiped) return false;
      input.pointAt(g.wx, g.wy, 'touch');
      return true;
    },
    cancelTouch() { input._gesture = null; },
    /** Record a finished swipe. True when it counts as a dodge. */
    noteSwipe(dx, dy, dtMs) {
      const dir = swipeDodge(dx, dy, dtMs);
      if (!dir) return false;
      input._dodgeDir = dir;
      tapped.add('dodge');
      input.device = 'touch';
      return true;
    },
    clear() { keys.clear(); touch.clear(); tapped.clear(); touchTapped.clear(); point = null; },
    padConnected(pad) { if (!pad) return; const had = input.pads.has(pad.index); input.pads.set(pad.index, pad.id); if (!had) announce(true, pad.id); },
    padDisconnected(pad) { if (!pad) return; seen.delete(pad.index); if (input.pads.delete(pad.index)) announce(false, pad.id); },
    /** Take one snapshot per fixed step: { held, pressed, released, aimAt }. */
    sample() {
      const now = actionsFromKeys(keys, lay());
      for (const a of touch) now.add(a);
      for (const a of tapped) now.add(a);
      const fresh = new Set(tapped);
      tapped.clear();
      const touchPressed = {};
      for (const a of touchTapped) touchPressed[a] = true;
      touchTapped.clear();
      let aimStick = null;
      input.padUsed = false;
      if (getGamepads) {
        const buttons = padButtonsFor(lay());
        const down = new Set(); let push = 0;
        for (const st of scanPads()) {
          for (const i of st.b) down.add(`${st.slot}:${i}`);
          push = Math.max(push, Math.hypot(...st.move), Math.hypot(...st.look));
          addPadActions(now, st, buttons);
          aimStick = aimStick || stickAim(st.look);
        }
        const pressed = [...down].some((k) => !padWas.has(k));
        padWas = down;
        if (down.size || push >= (afterTouch ? PAD_AFTER_TOUCH : PAD_DEADZONE)) { input.device = 'pad'; input.padUsed = true; afterTouch = false; }
        if (pressed && input.onPadPress) try { input.onPadPress(); } catch { /* sound trouble must not cost the controls */ }
      }
      const held = {};
      const pressed = {};
      const released = {};
      for (const a of ACTIONS) {
        held[a] = now.has(a);
        pressed[a] = now.has(a) && (!prev.has(a) || fresh.has(a));
        released[a] = !now.has(a) && prev.has(a);
      }
      prev = now;
      const aimAt = point;
      point = null;
      const dodgeDir = input._dodgeDir || 0;
      input._dodgeDir = 0;
      return { held, pressed, released, aimAt, dodgeDir, aimStick, touchPressed };
    },
  };
  return input;
}

/** Wire gamepadconnected / gamepaddisconnected (browser only). On disconnect the pad's
 *  buttons stop counting at once (the next sample no longer sees it), so nothing sticks held. */
export function bindGamepads(input, target = window) {
  const on = (e) => input.padConnected(e.gamepad);
  const off = (e) => input.padDisconnected(e.gamepad);
  target.addEventListener('gamepadconnected', on);
  target.addEventListener('gamepaddisconnected', off);
  return () => {
    target.removeEventListener('gamepadconnected', on);
    target.removeEventListener('gamepaddisconnected', off);
  };
}

/** Wire DOM events to an input (browser only). Returns an unbind function. */
export function bindKeyboard(input, target = window) {
  const PREVENT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  const down = (e) => { if (PREVENT.has(e.code)) e.preventDefault(); if (!e.repeat) input.keyDown(e.code); };
  const up = (e) => input.keyUp(e.code);
  const blur = () => input.clear();
  target.addEventListener('keydown', down);
  target.addEventListener('keyup', up);
  target.addEventListener('blur', blur);
  return () => {
    target.removeEventListener('keydown', down);
    target.removeEventListener('keyup', up);
    target.removeEventListener('blur', blur);
  };
}
