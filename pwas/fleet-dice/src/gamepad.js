// Controller and arrow-key navigation. Every slot is read on every frame, because
// Safari exposes a pad only after its first button press and may use any slot.
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select, summary, [tabindex="0"]';
const FIRST_REPEAT = 380, REPEAT = 130;

/** Reads a pad, standard or not, as { dir, a, b, lb, rb, any }. */
export function readPad(pad) {
  const down = (i) => { const b = pad.buttons[i]; return !!b && (typeof b === 'object' ? b.pressed || b.value > 0.5 : b > 0.5); };
  const ax = (i) => pad.axes[i] || 0;
  let dir = null;
  if (down(12)) dir = 'up'; else if (down(13)) dir = 'down'; else if (down(14)) dir = 'left'; else if (down(15)) dir = 'right';
  const stick = (x, y) => (Math.max(Math.abs(x), Math.abs(y)) < 0.55 ? null : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up'));
  if (!dir) dir = stick(ax(0), ax(1));
  if (!dir && pad.mapping !== 'standard') {
    // Common Bluetooth layouts: d-pad as axes 6/7, or as one 8-way "hat" on axis 9 (idle sits outside -1..1).
    if (pad.axes.length >= 8 && pad.axes.length < 10) dir = stick(ax(6), ax(7));
    if (!dir && pad.axes.length >= 10 && Math.abs(ax(9)) <= 1.05 && hatMoved(pad)) {
      dir = ['up', 'right', 'right', 'right', 'down', 'left', 'left', 'left'][Math.round((ax(9) + 1) * 3.5)] || null;
    }
  }
  return { dir, a: down(0), b: down(1), lb: down(4), rb: down(5), any: pad.buttons.some((_, i) => down(i)) };
}
// Some pads report 0 on the hat axis until it is first used; 0 is not a real hat position.
const hatMoved = (pad) => Math.abs(pad.axes[9]) > 0.05;

const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
const scope = () => [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;

export function move(dir) {
  const list = [...scope().querySelectorAll(FOCUSABLE)].filter(visible);
  if (!list.length) return;
  const from = list.includes(document.activeElement) ? document.activeElement : null;
  let best = null;
  if (!from) best = list.find((el) => el.matches('.primary, .legal, .die')) || list[0];
  else {
    const [dx, dy] = DIRS[dir], a = from.getBoundingClientRect();
    let low = Infinity;
    for (const el of list) {
      if (el === from) continue;
      const b = el.getBoundingClientRect();
      const ahead = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : (dy > 0 ? b.top - a.bottom : a.top - b.bottom);
      const centre = dx ? dx * (b.left + b.right - a.left - a.right) : dy * (b.top + b.bottom - a.top - a.bottom);
      if (centre <= 0 || ahead < -8) continue;
      // Sideways miss: zero when the two overlap along the other axis.
      const miss = dx ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right);
      const drift = dx ? Math.abs(b.top + b.bottom - a.top - a.bottom) : Math.abs(b.left + b.right - a.left - a.right);
      const cost = Math.max(0, ahead) + miss * 3 + drift * 0.15;
      if (cost < low) { low = cost; best = el; }
    }
  }
  if (!best) return;
  best.focus({ preventScroll: true });
  best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

export function startGamepad({ onBack, onTab, onConnect }) {
  const held = new Map(); // slot -> previous reading
  const showFocus = () => document.documentElement.classList.add('pad');
  const confirm = () => { const el = document.activeElement; if (el && el !== document.body && visible(el)) el.click(); else move('down'); };

  function frame(now) {
    let pads = [];
    try { pads = navigator.getGamepads ? [...navigator.getGamepads()] : []; } catch { /* blocked by permissions policy */ }
    pads.forEach((pad, slot) => {
      if (!pad || !pad.connected) { held.delete(slot); return; }
      const cur = readPad(pad), old = held.get(slot);
      if (!old) {
        // The first press wakes the pad and shows where focus is; it does not also act.
        if (!cur.any && !cur.dir) return;
        held.set(slot, { ...cur, next: now + FIRST_REPEAT });
        showFocus(); onConnect(pad.id);
        if (!scope().contains(document.activeElement) || document.activeElement === document.body) move('down');
        return;
      }
      if (cur.any || cur.dir) showFocus();
      let next = old.next;
      if (cur.dir && (cur.dir !== old.dir || now >= old.next)) { move(cur.dir); next = now + (cur.dir !== old.dir ? FIRST_REPEAT : REPEAT); }
      if (cur.a && !old.a) confirm();
      if (cur.b && !old.b) onBack();
      if (cur.lb && !old.lb) onTab(-1);
      if (cur.rb && !old.rb) onTab(1);
      held.set(slot, { ...cur, next });
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  addEventListener('keydown', (e) => {
    const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
    if (!dir || (e.target.matches('input, select') && (dir === 'left' || dir === 'right'))) return;
    e.preventDefault(); showFocus(); move(dir);
  });
  addEventListener('pointerdown', () => document.documentElement.classList.remove('pad'));
}
