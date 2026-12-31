// Plays a generated room's validator path (def.gen.path) through the real sim, frame by frame,
// as input: the same probe scripts the validator's graph was built from (js/gen/moves.js
// probeScript), the same settle and crouch-walk-to-centre hand-off, and crouched waits padded
// to the validator's 0.1 s slots so guards and lights line up with the plan.
//
// next(w) reads the world after the previous step and returns the input for the next one, so the generator's
// last check (generator.js sound), the node tests and walkthrough 4 (real keys in the browser) share it.
// Deviations (late moves, landing on another tile, a failed script) are recorded, not hidden.
import { TUNING } from '../config.js';
import { parseLevel } from '../level.js';
import { probeScript, probeFace, FRAMES_PER_SLOT, WALK_SLOTS } from './moves.js';

const NONE = Object.freeze({});
const inp = (held = NONE, pressed = NONE, aimAt = null) => ({ held, pressed, released: NONE, aimAt });
const dirHeld = (d, extra = {}) => (d > 0 ? { right: true, ...extra } : d < 0 ? { left: true, ...extra } : { ...extra });
const CROUCH = Object.freeze({ down: true });

/** opts.fixFace (default true): turn to the facing the move's probe started with (the jump-off
 *  boost reads the facing when she is still). */
export function createPathPlayer(def, opts = {}) {
  const T = TUNING;
  const fixFace = opts.fixFace ?? true;
  const path = def.gen.path;
  const level = parseLevel(def);
  const rings = new Map(level.rings.map((r) => [r.id, r]));
  const deviations = [];
  let si = -1;
  let st = null;
  let frame = 0;
  let endF = 0;

  const ringOf = (s) => (s.script && (s.script.kind === 'reel' || s.script.kind === 'swing') ? rings.get(s.script.ring) : null);
  const faceFor = (s) => (s && s.type === 'move' ? probeFace(s.script, s.fromAt, ringOf(s)) : null);
  const begin = (i) => {
    si = i;
    const s = path[i];
    if (!s) { st = null; return; }
    const budget = (s.type === 'wait' ? s.slots : s.type === 'walk' ? WALK_SLOTS : s.slots) * FRAMES_PER_SLOT;
    st = { s, f: 0, budget, phase: s.type === 'move' ? 'move' : 'idle', air: false, mf: 0,
      script: s.type === 'move' ? probeScript(s.script, ringOf(s)) : null };
  };
  const centre = (w, c) => {
    const dx = c + 0.5 - w.x;
    return inp(Math.abs(dx) > 0.04 ? { down: true, ...dirHeld(Math.sign(dx)) } : CROUCH);
  };
  const dev = (w, kind, extra = {}) => deviations.push({ step: si, kind, x: +w.x.toFixed(2), y: +w.y.toFixed(2), frame, ...extra });

  // Before a move: the probe started standing still, unhooked, on the tile's middle, facing
  // probeFace(). Getting there from a crouched wait: let go of a line still hooked (a reel can
  // land on its ledge), let the line-jump grace run out, turn (a tap away then back, crouched,
  // so she ends where she was), let the slide die, then stand for one frame.
  function prep(w, want, c) {
    if (w.anchor && w.grounded) { st.turn = 0; return inp(CROUCH, { fire: true }); }
    if (w.lineCoyote > 0) return inp(CROUCH);
    if (want && w.face !== want) {
      st.turn = (st.turn || 0) + 1;
      return inp({ down: true, ...dirHeld(st.turn % 2 ? -want : want) });
    }
    if (Math.abs(w.vx) >= 0.01) return inp(CROUCH);
    if (Math.abs(c + 0.5 - w.x) > 0.04) return centre(w, c);
    if (!st.stood) { st.stood = true; return inp(NONE); }
    return null; // ready
  }

  function nextStep(w) {
    if (si === -1) begin(0);
    while (st) {
      const s = st.s;
      if (s.type === 'move' && st.f > 0 && st.phase !== 'pad') {
        if (!w.grounded || w.climb) st.air = true;
        const down = st.air && w.grounded && !w.climb;
        if (st.phase === 'move' && down) st.phase = 'settle';
        if (st.phase === 'settle' && down && w.roll <= 0 && Math.abs(w.vx) < 0.01) {
          st.phase = 'centre';
          const g = Math.floor(w.y + T.footEps * 2);
          if (g !== s.toAt.g || Math.abs(w.x - (s.toAt.c + 0.5)) > 1.6) dev(w, 'landed-elsewhere', { want: s.toAt, got: { c: Math.floor(w.x), g } });
        } else if (st.phase === 'centre' && Math.abs(s.toAt.c + 0.5 - w.x) <= 0.04 && Math.abs(w.vx) < 0.01) {
          st.phase = 'pad';
          if (st.f > st.budget) dev(w, 'late', { frames: st.f - st.budget });
        }
        if (st.f > st.budget + 600) { dev(w, 'stuck'); st.phase = 'pad'; }
      }
      if (s.type === 'walk' && st.phase === 'idle' && st.f > 0 && Math.abs(s.toAt.c + 0.5 - w.x) <= 0.04 && Math.abs(w.vx) < 0.01) st.phase = 'pad';
      if (st.phase === 'pad' || (s.type === 'wait' && st.phase === 'idle')) {
        const nxt = path[si + 1];
        const c = s.type === 'wait' ? s.at.c : s.toAt.c;
        if (nxt?.type === 'move') {
          const want = fixFace ? faceFor(nxt) : null;
          const est = 1 + (want && w.face !== want ? 6 : 0) + (w.anchor ? 12 : 0);
          if (st.prep || st.f >= st.budget - est) {
            st.prep = true;
            const i = prep(w, want, c);
            if (i) { st.f++; return i; }
            if (st.f < st.budget) { st.stood = false; st.prep = false; } // early: crouch on, stand again later
            else { begin(si + 1); continue; }
          }
        } else if (st.f >= st.budget) { begin(si + 1); continue; }
      }
      break;
    }
    if (!st) return null;
    const s = st.s;
    let i;
    if (s.type === 'walk' && st.phase === 'idle') i = centre(w, s.toAt.c);
    else if (st.phase === 'idle' || st.phase === 'pad') i = inp(CROUCH);
    else if (st.phase === 'move') {
      i = st.script(st.mf, w);
      st.mf++;
      if (i === null) { dev(w, 'script-failed'); st.phase = 'settle'; st.air = true; i = inp(NONE); }
    } else if (st.phase === 'settle') i = inp(NONE);
    else i = centre(w, s.toAt.c);
    st.f++;
    return i;
  }

  return {
    deviations,
    get index() { return si; },
    get done() { return si >= path.length; },
    /** The input for the next sim step (after the path: stand still for the auto exit, then walk to it). */
    next(w) {
      frame++;
      const i = nextStep(w);
      if (i) return i;
      endF++;
      const ex = level.items.find((it) => it.t === 'E');
      if (endF > 30 && ex) { const dx = ex.x - w.x; return inp(Math.abs(dx) > 0.2 ? dirHeld(Math.sign(dx)) : NONE); }
      return inp(NONE);
    },
  };
}

/** Run one room's path in a fresh sim world. Returns what happened. */
export function replayRoom(createWorld, def, worldOpts = {}, opts = {}) {
  const w = createWorld(def, worldOpts);
  const player = createPathPlayer(def, opts);
  const out = { done: false, caught: 0, alerts: 0, heard: 0, noticed: 0, maxMeter: 0, frames: 0, deviations: player.deviations, motes: 0 };
  const maxFrames = (def.gen.pathSlots + 60) * FRAMES_PER_SLOT + 600;
  for (let f = 0; f < maxFrames && !out.done; f++) {
    w.step(1 / 60, player.next(w));
    out.frames = f + 1;
    out.maxMeter = Math.max(out.maxMeter, w.meter);
    for (const e of w.events) {
      if (e.type === 'room-done') out.done = true;
      else if (e.type === 'caught') out.caught++;
      else if (e.type === 'alert') out.alerts++;
      else if (e.type === 'heard') out.heard++;
      else if (e.type === 'noticed') out.noticed++;
    }
    w.events.length = 0;
    if (w.phase === 'caught' || w.phase === 'night-over') break;
  }
  out.motes = w.motes.size;
  out.pathDone = player.done;
  out.lastStep = player.index; out.steps = def.gen.path.length;
  return out;
}
