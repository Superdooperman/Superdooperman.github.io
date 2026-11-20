// Keyboard + pointer + on-screen touch buttons -> abstract actions.
export const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'act', Enter: 'act', NumpadEnter: 'act', KeyX: 'x', KeyZ: 'z', KeyP: 'pause', Escape: 'pause', KeyM: 'mute',
};
const PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

export class Input {
  constructor() {
    this.keys = new Set(); this.virtual = new Set(); this.pressed = new Set();
    this.typed = ''; this.tap = null; this.pointer = { x: -1, y: -1, down: false, type: 'mouse' };
    this.onGesture = null; this.lastDevice = 'keyboard';
  }
  gesture() { if (this.onGesture) this.onGesture(); }
  attach(target, canvas, toBase) {
    target.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const a = KEYMAP[e.code];
      if (PREVENT.has(e.code)) e.preventDefault();
      this.gesture(); this.lastDevice = 'keyboard';
      if (e.key && e.key.length === 1) this.typed = (this.typed + e.key).slice(-16);
      if (!a) return;
      if (!e.repeat) this.pressed.add(a);
      this.keys.add(a);
    });
    target.addEventListener('keyup', e => { const a = KEYMAP[e.code]; if (a) this.keys.delete(a); });
    target.addEventListener('blur', () => { this.keys.clear(); this.virtual.clear(); this.pointer.down = false; });
    canvas.addEventListener('pointerdown', e => {
      e.preventDefault();
      this.gesture();
      const p = toBase(e.clientX, e.clientY);
      this.pointer = { ...p, down: true, type: e.pointerType };
      this.lastDevice = e.pointerType === 'touch' ? 'touch' : 'mouse';
      this.tap = p;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    });
    canvas.addEventListener('pointermove', e => { const p = toBase(e.clientX, e.clientY); this.pointer.x = p.x; this.pointer.y = p.y; });
    const up = () => { this.pointer.down = false; };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', e => e.preventDefault());
  }
  // Touch buttons
  vdown(a) { this.gesture(); if (!this.virtual.has(a)) this.pressed.add(a); this.virtual.add(a); this.lastDevice = 'touch'; }
  vup(a) { this.virtual.delete(a); }
  down(a) { return this.keys.has(a) || this.virtual.has(a); }
  hit(a) { return this.pressed.has(a); }
  consume(a) { this.pressed.delete(a); }
  // Synthetic press (used by the ?test=1 hook / tests)
  press(a) { this.pressed.add(a); }
  endFrame() { this.pressed.clear(); this.tap = null; }
}
