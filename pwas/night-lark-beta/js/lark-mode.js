// Lark Mode (nl-lark, Nov 11 2026): a nearly frozen planning mode, then an auto-chained run.
//
//   Round 3 (Dec 31 2026): this mode is DOWN + Lark (the Swoosh). A plain tap is the Finisher or the
//            Lark Launch (lark-moves.js); stepLarkMode routes the press.
//
//   Lark is a TAP TOGGLE (Superdooperman, Nov 11 2026): Down + Lark enters, a fresh tap runs. Letting
//            go of the button does nothing, so touch works one-thumbed (tap LARK, lift, tap
//            points, tap LARK again).
//   enter    hold Down, tap Lark (Shift / F, pad LT, touch LARK) with at least LARK.enterCost in the
//            meter. Time drops to LARK.timeScale (physics dt = 0.1 x realDt). The meter reserves
//            enterCost; a 3rd tag reserves thirdTagCost more.
//   tag      aim (D-pad / keys / right stick; a tap on touch) and press Grapple. Legal points:
//            rings and grips (level.rings, set-piece grips included) in line range with a clear
//            line from the previous point, and a guard who is not tied, down or alert, within
//            LARK.guardRange. A guard ends the chain. Max LARK.maxTags; a 4th press is ignored.
//   run      tap Lark again (a new press, not the one that entered) with 1-3 tags. A tap with
//            no tags is refused and planning stays open; Jump does not run. Time eases back to
//            1x and Wren plays the chain through the sim's own solvers: attach (the rope), a line jump-off,
//            tearOff (the set-piece yank), and the dive onto the TAGGED guard only (no other
//            guard under her is hit): with Tie-Line owned the Tie-Line rule (stealth.js tieCheck)
//            ties him and a blast staggers the other guards within LARK.blastRadius of him (sim.js
//            larkBlast, 'lark-blast' FX ring); without it the landing on his head is the
//            dash-strike's stagger (sim.js strikeGuard), never a tie, and nobody else is hit. Nothing is teleported: the autopilot only presses what a player
//            could (jump), calls the same attach / yank the buttons call, and steers her velocity
//            for the dive the way the warp-pull spring does; collision is the normal move.
//   cancel   Dash while planning (the press is not also a dash): LARK.cancelRefund of the
//            reserve comes back, tags clear, time is 1x again.
//   abort    a Lark tap mid-run (the player's abort), or a run whose next point is gone or out of reach (ring gone, set piece down, guard
//            tied / down / alert, no line of sight, a blocked dive, a climb, a catch) stops at
//            once and hands control back where she is: in open air, on the line she holds (B
//            lets go as usual), never inside stone (the move and afterMove's push-out run as
//            always) and never with time still slowed.
//
// Clocks (see sim.js stepLark): the meter refill and the planning input are wall time (realDt);
// the run's leg timers are physics time (dt), they are part of the motion.
import { LARK, TUNING } from './config.js';
import { lineOfSight, lineClear } from './los.js';
import { isYankable, setpieceOf } from './setpiece.js';

export function createLark() {
  return { state: 'idle', meter: LARK.meterMax, reserved: 0, tags: [], reticle: null, aimDir: null,
    run: null, last: null, why: null, cancels: 0, aborts: 0, runs: 0, ties: 0, staggers: 0, blasts: 0, ease: 1 };
}

export const larkActive = (w) => !!w.lark && w.lark.state !== 'idle';
export const larkPlanning = (w) => !!w.lark && w.lark.state === 'plan';
export const larkRunning = (w) => !!w.lark && w.lark.state === 'run';

const head = (g) => g.floorY - TUNING.standHeight;
const guardLegal = (g) => !!g && g.kind === 'guard' && g.state !== 'tied' && g.state !== 'down' && g.state !== 'alert';
/** A tag's point in tiles (a guard: just over his head). */
export function tagPoint(t) {
  if (t.kind === 'guard') return { x: t.ref.x, y: head(t.ref) - 0.4 };
  return { x: t.ref.x, y: t.ref.y };
}
/** Where the chain carries on from after tag i (her centre for i < 0). */
function originOf(w, api, i) {
  if (i < 0) return { x: w.x, y: api.center() };
  return tagPoint(w.lark.tags[i]);
}
/** Is the anchor still a point of this room (a dropped set piece's grip is gone)? */
const anchorLive = (w, a) => w.level.rings.includes(a);

/** Every legal tag from a point: { kind: 'anchor' | 'guard', ref }. */
export function larkCandidates(w, api, from, skip = []) {
  const out = [];
  const range = api.lineRange() + TUNING.targetSlack;
  for (const r of w.level.rings) {
    if (skip.includes(r) || r === w.anchor && skip.length === 0) continue;
    if (Math.hypot(r.x - from.x, r.y - from.y) > range) continue;
    if (!lineClear(w.level, from.x, from.y, r.x, r.y, w.doorsOpen)) continue;
    out.push({ kind: 'anchor', ref: r });
  }
  for (const g of w.level.guards) {
    if (!guardLegal(g) || skip.includes(g)) continue;
    const p = { x: g.x, y: head(g) - 0.4 };
    if (Math.hypot(p.x - from.x, p.y - from.y) > LARK.guardRange) continue;
    if (!lineOfSight(w.level, from.x, from.y, p.x, p.y, w.doorsOpen)) continue;
    out.push({ kind: 'guard', ref: g });
  }
  return out;
}

/** Aim pick from `from` along unit dir: the smallest angle inside the cone (ties to the nearer),
 *  else the nearest at any angle. */
export function larkPick(cands, from, dir) {
  if (!cands.length) return null;
  let best = null; let bs = Infinity;
  for (const c of cands) {
    const p = tagPoint(c);
    const dx = p.x - from.x; const dy = p.y - from.y; const d = Math.hypot(dx, dy) || 1e-6;
    const a = Math.acos(Math.max(-1, Math.min(1, (dx * dir.x + dy * dir.y) / d)));
    const s = a <= LARK.coneHalf ? a * 10 + d * 0.01 : 100 + a * 10 + d * 0.1;
    if (s < bs) { bs = s; best = c; }
  }
  return best;
}

function aimDirOf(w, input) {
  const s = input.aimStick;
  if (s && Math.hypot(s.x, s.y) >= 0.25) { const l = Math.hypot(s.x, s.y); return { x: s.x / l, y: s.y / l }; }
  const H = input.held || {};
  let x = (H.right ? 1 : 0) - (H.left ? 1 : 0); let y = (H.down ? 1 : 0) - (H.up ? 1 : 0);
  if (!x && !y) { x = w.face || 1; y = -0.45; }
  const l = Math.hypot(x, y); return { x: x / l, y: y / l };
}

/** Can she enter now? Returns null or the reason. */
export function enterBlock(w) {
  const L = w.lark;
  if (L.state !== 'idle') return 'busy';
  if (w.phase !== 'play') return 'phase';
  if (w.climb || w.note) return 'busy';
  if (L.meter + 1e-9 < LARK.enterCost) return 'meter';
  return null;
}

function enter(w, api) {
  const L = w.lark;
  const why = enterBlock(w);
  if (why) { api.emit('lark-refuse', { why }); return false; }
  L.state = 'plan'; L.meter -= LARK.enterCost; L.reserved = LARK.enterCost; L.tags = []; L.reticle = null;
  L.last = null; L.why = null; L.run = null;
  api.clearAim();
  api.emit('lark-enter', { meter: L.meter });
  return true;
}

function finish(w, api, how, why = null) {
  const L = w.lark;
  if (how === 'cancelled') {
    const back = L.reserved * LARK.cancelRefund;
    L.meter = Math.min(LARK.meterMax, L.meter + back);
    L.cancels += 1;
    api.emit('lark-cancel', { refund: back, why });
  } else if (how === 'aborted') {
    L.aborts += 1;
    api.emit('lark-abort', { why, leg: L.run ? L.run.i : -1 });
  } else api.emit('lark-done', { tags: L.tags.length });
  L.state = 'idle'; L.reserved = 0; L.reticle = null; L.run = null; L.ease = 1;
  L.last = how; L.why = why;
  L.tags = [];
  w.larkDive = null;
}

/** Throw away a run or a plan without refund (a catch, a room reset). */
export function larkReset(w, why = 'reset') {
  const L = w.lark; if (!L || L.state === 'idle') return;
  if (L.state === 'run') L.aborts += 1;
  L.state = 'idle'; L.reserved = 0; L.reticle = null; L.run = null; L.tags = []; L.ease = 1; L.last = 'aborted'; L.why = why;
  w.larkDive = null;
}

function addTag(w, api, c) {
  const L = w.lark;
  if (!c) { api.emit('lark-refuse', { why: 'none' }); return false; }
  if (L.tags.length && L.tags[L.tags.length - 1].kind === 'guard') { api.emit('lark-full', { why: 'guard-last' }); return false; }
  if (L.tags.length >= LARK.maxTags) { api.emit('lark-full', { why: 'max' }); return false; } // a 4th press is ignored
  if (L.tags.some((t) => t.ref === c.ref)) { api.emit('lark-refuse', { why: 'again' }); return false; }
  if (L.tags.length === 2) {
    if (L.meter + 1e-9 < LARK.thirdTagCost) { api.emit('lark-refuse', { why: 'meter' }); return false; }
    L.meter -= LARK.thirdTagCost; L.reserved += LARK.thirdTagCost;
  }
  const kind = c.kind === 'guard' ? 'guard' : isYankable(c.ref) ? 'yank' : 'anchor';
  L.tags.push({ kind, ref: c.ref, n: L.tags.length + 1 });
  api.emit('lark-tag', { n: L.tags.length, kind, x: c.ref.x, y: c.kind === 'guard' ? head(c.ref) : c.ref.y });
  return true;
}

function startRun(w, api) {
  const L = w.lark;
  L.state = 'run'; L.reserved = 0; L.runs += 1; L.ease = 0;
  L.run = { i: 0, phase: 'start', t: 0, total: 0, best: Infinity, stuck: 0, tiedAt: -1 };
  api.emit('lark-run', { tags: L.tags.length });
}

/** One planning step (wall time). Returns nothing; the sim freezes her input meanwhile. */
function stepPlan(w, input, realDt, api) {
  const L = w.lark;
  const P = input.pressed || {};
  if (P.dodge) { finish(w, api, 'cancelled', 'dash'); return; }
  const from = originOf(w, api, L.tags.length - 1);
  const skip = L.tags.map((t) => t.ref);
  const cands = (L.tags.length && L.tags[L.tags.length - 1].kind === 'guard') ? [] : larkCandidates(w, api, from, skip);
  L.aimDir = aimDirOf(w, input);
  L.reticle = larkPick(cands, from, L.aimDir);
  const full = L.tags.length >= LARK.maxTags || (L.tags.length && L.tags[L.tags.length - 1].kind === 'guard');
  if (full && (input.aimAt || P.fire)) api.emit('lark-full', { why: L.tags.length >= LARK.maxTags ? 'max' : 'guard-last' }); // a 4th tap is ignored
  else if (input.aimAt) { // a tap / click on a point
    let best = null; let bd = LARK.tapRadius;
    for (const c of cands) { const p = tagPoint(c); const d = Math.hypot(p.x - input.aimAt.x, p.y - input.aimAt.y); if (d <= bd) { bd = d; best = c; } }
    if (best) addTag(w, api, best); else api.emit('lark-refuse', { why: 'tap' });
  } else if (P.fire) addTag(w, api, L.reticle);
  // tap toggle: only a fresh Lark press runs (the entering press returned before this). Letting
  // go of Lark and Jump do nothing here. A tap with no tags keeps planning; Dash is the cancel.
  if (P.lark) {
    if (L.tags.length) startRun(w, api);
    else api.emit('lark-refuse', { why: 'empty' });
  }
}

/** Is tag t still a legal next point for her right now (from where she is)? */
function legNow(w, api, t) {
  if (t.kind === 'guard') return guardLegal(t.ref) ? 'ok' : 'guard';
  if (!anchorLive(w, t.ref)) return 'gone';
  if (t.kind === 'yank' && !isYankable(t.ref)) return 'gone';
  const cy = api.center();
  const d = Math.hypot(t.ref.x - w.x, t.ref.y - cy);
  if (d > api.lineRange() + TUNING.attachSlack) return 'far';
  if (!lineClear(w.level, w.x, cy, t.ref.x, t.ref.y, w.doorsOpen)) return 'sight';
  return 'ok';
}

/** One run step, before the physics. Returns { jump } (presses the autopilot makes this step). */
function stepRun(w, dt, api) {
  const L = w.lark; const R = L.run;
  const press = { jump: false, up: false, down: false, dir: 0 };
  R.total += dt;
  if (R.total > LARK.runMax) { finish(w, api, 'aborted', 'time'); return press; }
  if (w.climb) return press; // a ledge climb (the parkour assist) finishes; the chain carries on from the top
  const t = L.tags[R.i];
  if (!t) { finish(w, api, 'done'); return press; }
  R.t += dt;
  const next = L.tags[R.i + 1] || null;
  const advance = () => { R.i += 1; R.phase = 'start'; R.t = 0; R.best = Infinity; R.stuck = 0; R.launched = false; };

  if (t.kind === 'guard') return stepDive(w, dt, api, t, press);

  if (R.phase === 'start') {
    // grounded with an anchor to reach: leave the ground first (a real jump), then hook in the air
    if (!w.anchor && api.onGround()) {
      if (!R.launched) { R.launched = true; press.jump = true; return press; }
      if (R.t < 0.25) return press; // the jump is on its way (a buffered press lands next step)
    } else if (R.launched && !w.anchor && w.vy < -4 && R.t < 0.3) return press; // hook near the top of the launch
    if (!R.launched) R.launched = true;
    const ok = legNow(w, api, t);
    if (ok === 'gone') { finish(w, api, 'aborted', 'gone'); return press; }
    if (ok !== 'ok') {
      // still on the swing before this one: give her the rest of it to come into reach
      if (R.t < LARK.swingMax && (w.anchor || !w.grounded)) return press;
      finish(w, api, 'aborted', ok); return press;
    }
    if (w.anchor && w.anchor !== t.ref) api.release('lark');
    if (w.anchor !== t.ref && !api.attach(t.ref, !w.grounded, 'lark', 'swing')) { finish(w, api, 'aborted', 'attach'); return press; }
    api.emit('lark-leg', { i: R.i, kind: t.kind });
    R.phase = t.kind === 'yank' ? 'yank' : 'swing'; R.t = 0;
    return press;
  }
  if (w.anchor !== t.ref) { // off the line some other way (a hard landing, a ledge climb, a cut)
    if (t.kind === 'yank' && setpieceOf(t.ref)?.state !== 'intact') { advance(); return press; }
    // a tagged swing that put her down on a floor: the chain carries on from there (or ends)
    if (t.kind === 'anchor' && !w.anchor) { if (next) advance(); else finish(w, api, 'done'); return press; }
    // a set piece still up, the line lost to a climb or a landing: hook it again once
    if (t.kind === 'yank' && !w.anchor && !R.retried) { R.retried = true; R.phase = 'start'; R.t = 0; R.launched = false; return press; }
    finish(w, api, 'aborted', 'line'); return press;
  }
  // a long line from low down would drag her along the floor: reel in (UP, the player's own reel)
  if (w.ropeLen > LARK.reelTo) press.up = true;
  if (R.phase === 'yank') {
    if (R.t < 0.1) return press; // a beat on the grip so the tug reads
    const sp = setpieceOf(t.ref);
    if (!sp || sp.state !== 'intact') { advance(); return press; }
    api.yank();
    if (setpieceOf(t.ref)?.state !== 'intact') { api.emit('lark-yank', { id: sp.id }); advance(); return press; }
    if (R.t > 0.6) finish(w, api, 'aborted', 'yank');
    return press;
  }
  // swing on a tagged ring: pump toward the next point (the held direction, as a player pumps)
  if (next) press.dir = Math.sign(tagPoint(next).x - w.x);
  if (!next) { if (R.t >= LARK.swingMin) finish(w, api, 'done'); return press; }
  if (R.t < LARK.swingMin) return press;
  if (next.kind === 'guard') {
    // jump off toward him once she swings his way (or the swing is up)
    const toward = Math.sign(next.ref.x - w.x) || 1;
    if (Math.sign(w.vx) === toward || R.t >= LARK.swingMax) { press.jump = true; advance(); }
    return press;
  }
  const ok = legNow(w, api, next);
  if (ok === 'gone') { finish(w, api, 'aborted', 'gone'); return press; }
  const toward = (next.ref.x - w.x) * w.vx + (next.ref.y - api.center()) * w.vy > 0;
  if (ok === 'ok' && (toward || R.t >= LARK.swingMax)) { advance(); return stepRun(w, 0, api); }
  if (R.t >= LARK.swingMax) finish(w, api, 'aborted', ok);
  return press;
}

/** The dive at a tagged guard: up over his head, then straight down onto it. Only he counts.
 *  With Tie-Line owned the Tie-Line rule (sim.js tieCheck(.., only him) while w.larkDive is set)
 *  ties him and the blast staggers guards near him; without it the landing on his head staggers
 *  him alone (larkStaggered). A landing beside him is a dash-strike on him (not on anyone else). */
function stepDive(w, dt, api, t, press) {
  const L = w.lark; const R = L.run; const g = t.ref;
  if (R.phase === 'start') {
    if (w.anchor) { press.jump = true; R.phase = 'off'; return press; } // a real jump off the line
    R.phase = 'rise'; R.t = 0;
    api.emit('lark-leg', { i: R.i, kind: 'guard' });
  }
  if (R.phase === 'off') { if (w.anchor) api.release('lark'); R.phase = 'rise'; R.t = 0; api.emit('lark-leg', { i: R.i, kind: 'guard' }); }
  if (g.state === 'tied' && R.tiedAt >= 0) { finish(w, api, 'done'); return press; }
  if (!guardLegal(g)) { finish(w, api, 'aborted', 'guard'); return press; }
  if (R.t > LARK.diveMax) { finish(w, api, 'aborted', 'dive-time'); return press; }
  const hy = head(g);
  w.larkDive = { guard: g };
  if (R.phase === 'rise') {
    const tx = g.x; const ty = hy - 1.3; // her feet just over his head
    const dx = tx - w.x; const dy = ty - w.y; const d = Math.hypot(dx, dy);
    if (d < 0.35 || (Math.abs(dx) < 0.3 && w.y < hy - 0.6)) { R.phase = 'drop'; R.best = Infinity; R.stuck = 0; }
    else {
      if (d < R.best - 0.04) { R.best = d; R.stuck = 0; } else if (++R.stuck > LARK.stuckSteps) { finish(w, api, 'aborted', 'blocked'); return press; }
      const sp = Math.min(LARK.diveSpeed, d * 9 + 2);
      w.vx = (dx / d) * sp; w.vy = (dy / d) * sp - TUNING.gravity * dt; // gravity is added back by the move
      w.face = dx < 0 ? -1 : 1;
      if (w.grounded && dy < 0) press.jump = true; // off the floor with a real jump
      else if (w.grounded && dy > 0 && api.oneWayUnder()) { press.down = true; press.jump = true; } // DOWN + A: through the wood
      return press;
    }
  }
  // drop: straight down on his head, following him if he walks
  w.vx = Math.max(-4, Math.min(4, (g.x - w.x) * 12));
  w.vy = Math.max(w.vy, LARK.diveDrop);
  if (w.grounded && w.y < g.floorY - 0.5 && api.oneWayUnder()) { press.down = true; press.jump = true; return press; } // on wood over him: drop through
  if (w.grounded) {
    // missed his head (he moved, or the room said no): the Dash strike, if he is right there
    if (Math.abs(g.x - w.x) < 1.6 && Math.abs(w.y - g.floorY) < 1.2) api.dashStrike(Math.sign(g.x - w.x) || w.face, g); // him, never another guard
    finish(w, api, 'aborted', 'missed');
  }
  return press;
}

/** Called by the sim at the top of each play step. Returns
 *  { input, scale, run } where input is what stepLark should see this step and scale multiplies
 *  the physics dt. */
export function stepLarkMode(w, input, realDt, api) {
  const L = w.lark;
  const P = input.pressed || {};
  if (L.state === 'idle') {
    L.meter = Math.min(LARK.meterMax, L.meter + LARK.refillPerSec * realDt);
    if (!P.lark || w.fin) return { input, scale: 1 };
    // round 3 (lark-moves.js): Down + Lark plans the Swoosh; a marked enemy is finished; Up + Lark, or
    // Lark with nobody marked, launches her.
    const H = input.held || {};
    if (w.phase !== 'play' || w.climb || w.note) return { input, scale: 1 };
    if (H.down && !H.up) { if (enter(w, api)) return { input: api.frozen(input), scale: LARK.timeScale }; }
    else if (H.up || !api.finisher()) api.launch();
    return { input, scale: 1 };
  }
  if (w.phase !== 'play') { larkReset(w, 'phase'); return { input, scale: 1 }; }
  if (L.state === 'plan') {
    stepPlan(w, input, realDt, api);
    if (L.state === 'plan') return { input: api.frozen(input), scale: LARK.timeScale };
    if (L.state === 'idle') return { input: api.frozen(input), scale: 1 };
  }
  if (L.state === 'run') {
    L.ease = Math.min(1, L.ease + realDt / LARK.easeIn);
    const scale = LARK.timeScale + (1 - LARK.timeScale) * L.ease;
    if (P.lark && L.run.total > 0.05) { finish(w, api, 'aborted', 'player'); return { input: api.frozen(input), scale: 1 }; }
    const press = stepRun(w, realDt * scale, api);
    const auto = api.frozen(input);
    if (press.jump) { auto.held.jump = true; auto.pressed.jump = true; }
    if (press.up) auto.held.up = true;
    if (press.down) auto.held.down = true;
    if (press.dir) auto.held[press.dir < 0 ? 'left' : 'right'] = true;
    return { input: auto, scale: L.state === 'run' ? scale : 1 };
  }
  return { input, scale: 1 };
}

/** Called after the move when the Tie-Line rule tied a guard on a run's dive. */
export function larkTied(w, g, api) {
  const L = w.lark;
  if (!L.run) return;
  L.ties += 1; L.run.tiedAt = L.run.total;
  L.meter = Math.min(LARK.meterMax, L.meter + LARK.tieRefund);
  api.emit('lark-tie', { x: g.x, refund: LARK.tieRefund });
  finish(w, api, 'done');
}

/** Called after the move when a run's dive landed on a guard's head without Tie-Line: the sim
 *  already struck him (strikeGuard, a stagger). No tie, no tie refund; the run is done. */
export function larkStaggered(w, g, api) {
  const L = w.lark;
  if (!L.run) return;
  L.staggers += 1;
  api.emit('lark-stagger', { x: g.x });
  finish(w, api, 'done', 'stagger');
}

/** A read-only view for the probe and the HUD. */
export function larkView(w) {
  const L = w.lark;
  if (!L) return null;
  return {
    active: L.state !== 'idle', state: L.state, planning: L.state === 'plan', executing: L.state === 'run',
    meter: Math.round(L.meter * 1000) / 1000, reserved: L.reserved,
    tags: L.tags.map((t) => ({ n: t.n, kind: t.kind, x: t.ref.x, y: t.kind === 'guard' ? head(t.ref) : t.ref.y, id: t.ref.id ?? null })),
    leg: L.run ? L.run.i : null, last: L.last, why: L.why,
    reticle: L.reticle ? { kind: L.reticle.kind, id: L.reticle.ref.id ?? null, ...tagPoint(L.reticle) } : null,
    cancelled: L.last === 'cancelled', aborted: L.last === 'aborted',
    cancels: L.cancels, aborts: L.aborts, runs: L.runs, ties: L.ties, staggers: L.staggers, blasts: L.blasts,
  };
}
