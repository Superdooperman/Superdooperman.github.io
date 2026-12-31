// M2 stealth: watchers (watchmen and searchlights), the meter, the grace beat, search and hearing.
// Pure state on the world and level objects; the sim calls stepStealth() once per play step and
// handles a catch (feather, bark, room reset) itself. Geometry lives in los.js.
//
// One meter for the Lark (as in v1). It fills while ANY watcher sees her and is drawn over the
// watcher who sees her (w.meterSrc). Full meter = the grace beat: that watcher freezes with a "!"
// for graceTime. If it stops seeing her inside the window she gets away (meter drops to
// escapeMeter) and it searches her last-seen spot; if it still sees her when the window ends,
// she is caught.
import { TUNING, v1px, NOISE, SUSPICION as SUS } from './config.js';
import { isStandable } from './level.js';
import { wrapAngle } from './geom.js';
import { guardSees, guardSeesLit, isHidden, isLit, searchlightSees, sweepAngle, lineOfSight, inCone, guardEyeOf } from './los.js';
import { guardOut } from './setpiece.js';
import { moonSafe, stepScared } from './moonrise.js';
import { isDrone, lockTurn, stepShield, stepAttack, stepDroneBody, stepDroneLock } from './enemies.js';

export const watchersOf = (level) => [...level.guards, ...(level.searchlights || [])];
export const eyeOf = (o) => (o.kind === 'searchlight' ? { x: o.x, y: o.y } : guardEyeOf(o));

/** The watchman's touch box (stealth's "bumped into him"): within touchRange either side and
 *  her centre in the 2 rows over his floor. The validator's guardConeCells writes the same box in
 *  cells (with a margin); feel.js guardBump is the separate i-frame hit box (FEEL.contact*). */
export function inGuardTouch(o, px, py) {
  return Math.abs(px - o.x) < TUNING.touchRange && py > o.floorY - 2 && py < o.floorY;
}

/** Does this watcher see the point? Guards: their cone, or farther if she stands in lamplight. */
export function watcherSees(level, o, px, py, doorsOpen = false) {
  if (o.kind === 'searchlight') return searchlightSees(level, o, px, py, doorsOpen);
  if (guardSees(level, o, px, py, doorsOpen)) return true;
  if (inGuardTouch(o, px, py)) return true; // bumped into him
  return isLit(level, px, py, doorsOpen) && guardSeesLit(level, o, px, py, doorsOpen);
}

/** v1 patrol (walk c0..c1, turn at the ends). A guard outside his path walks back into it. */
export function patrol(g, dt) {
  const lo = g.c0 + 0.5;
  const hi = g.c1 + 0.5;
  const v = v1px(g.speed) * dt; // guard speed is in v1 px/s in every def (audit I2: v1px, not a literal / 16)
  if (g.x < lo - 1e-9) { g.dir = 1; g.x = Math.min(lo, g.x + v); return; }
  if (g.x > hi + 1e-9) { g.dir = -1; g.x = Math.max(hi, g.x - v); return; }
  g.x += g.dir * v;
  if (g.x < lo) { g.x = lo; g.dir = 1; } else if (g.x > hi) { g.x = hi; g.dir = -1; }
}

/** Walk toward tx on his own floor; never off the end of it. True once there (or blocked). */
function walkTo(level, g, tx, speed, dt) {
  const d = tx - g.x;
  if (Math.abs(d) < 1e-3) return true;
  g.dir = Math.sign(d);
  const nx = g.x + g.dir * Math.min(Math.abs(d), speed * dt);
  if (!isStandable(level, Math.floor(nx), g.floorY, false)) return true;
  g.x = nx;
  return Math.abs(tx - nx) < 1e-3;
}

function stepGuard(level, g, dt, emit) {
  const T = TUNING;
  switch (g.state) {
    case 'tied': return; // M4 Tie-Line: out for the room
    case 'down': return; // set pieces (setpiece.js): knocked out for the room
    case 'alert': return; // frozen with the "!"
    case 'stagger': { // feel pass 1: flinch and slide. Same watchman, not a new enemy.
      if (g.kbT > 0) {
        const nx = g.x + (g.kbVx || 0) * dt;
        if (isStandable(level, Math.floor(nx), g.floorY, false)) g.x = nx;
        else g.kbT = 0;
        g.kbT -= dt;
      }
      g.t -= dt;
      if (g.t <= 0) { g.state = 'patrol'; g.dazed = false; g.knocked = false; } // a set piece's stun (dazed) ends with it
      return;
    }
    case 'suspicious': stepSuspicious(level, g, dt, emit); return;
    case 'search': {
      const there = walkTo(level, g, g.searchX, v1px(g.speed) * T.searchSpeedMul, dt);
      if (!there) return;
      g.t -= dt;
      g.flipT -= dt;
      if (g.flipT <= 0) { g.dir = -g.dir; g.flipT = T.searchLookFlip; }
      if (g.t <= 0) { g.state = 'patrol'; emit('search-end', { by: 'guard' }); }
      return;
    }
    default: patrol(g, dt);
  }
}

/** nl-lark r5 (E): calm -> suspicious. Something caught his ear (or his eye) at x: he stops dead
 *  facing it. why: 'heard' | 'seen'. Already suspicious: the new spot replaces the old one and he
 *  stops again. A guard already searching (after an escape) keeps searching, toward the new spot. */
export function suspect(level, g, x, why, emit) {
  if (g.state === 'search') {
    const T = TUNING;
    g.searchX = Math.max(g.c0 + 0.5 - T.searchReach, Math.min(g.c1 + 0.5 + T.searchReach, x));
    g.t = T.searchTime;
    return false;
  }
  const fresh = g.state !== 'suspicious';
  g.state = 'suspicious';
  g.dir = Math.sign(x - g.x) || g.dir;
  g.sus = { phase: 'pause', t: SUS.pauseTime, x, why, glances: 0, flipT: 0 };
  if (fresh) emit('suspicious', { x: g.x, y: g.floorY, why, spot: x });
  return fresh;
}

/** The look-around: glances away and back every lookFlip; true once the glances are done. */
function lookAround(g, s, dt, n) {
  s.flipT -= dt;
  if (s.flipT > 0) return false;
  s.glances += 1;
  if (s.glances > n) return true;
  g.dir = -g.dir; s.flipT = SUS.lookFlip;
  return false;
}

function stepSuspicious(level, g, dt, emit) {
  const s = g.sus;
  if (!s) { g.state = 'patrol'; return; }
  switch (s.phase) {
    case 'pause': // stopped dead, facing it
      s.t -= dt;
      if (s.t <= 0) { s.phase = 'look'; s.glances = 0; s.flipT = 0; emit('look-around', { x: g.x, y: g.floorY }); }
      return;
    case 'look': // a short look around (ends facing the spot again)
      if (!lookAround(g, s, dt, SUS.lookGlances)) return;
      g.dir = Math.sign(s.x - g.x) || g.dir;
      if (Math.abs(s.x - g.x) > SUS.stopShort + 0.05) {
        const T = TUNING;
        const lo = g.c0 + 0.5 - T.searchReach; const hi = g.c1 + 0.5 + T.searchReach;
        s.tx = Math.max(lo, Math.min(hi, s.x - Math.sign(s.x - g.x) * SUS.stopShort));
        s.phase = 'walk'; s.t = SUS.walkMax;
      } else { s.phase = 'spot'; s.glances = 0; s.flipT = SUS.lookFlip; }
      return;
    case 'walk': { // goes over to have a look
      s.t -= dt;
      const there = walkTo(level, g, s.tx, v1px(g.speed) * SUS.walkMul, dt);
      if (there || s.t <= 0) { s.phase = 'spot'; s.glances = 0; s.flipT = SUS.lookFlip; }
      return;
    }
    default: // 'spot': looks around where it was, then back to his round
      if (!lookAround(g, s, dt, SUS.spotGlances)) return;
      g.state = 'patrol'; g.sus = null;
      emit('calm', { x: g.x, y: g.floorY });
  }
}

/** The guard's step on the calm -> suspicious -> alerted ladder, for render, tests and tools:
 *  'calm' | 'suspicious' | 'alerted' | 'out' (tied, knocked down, staggered, scared by Moonrise). A search after an
 *  escape counts as alerted (he is hunting her). */
export function guardAwareness(g) {
  if (g.state === 'tied' || g.state === 'down' || g.state === 'stagger' || g.state === 'scared') return 'out';
  if (g.state === 'alert' || g.state === 'search') return 'alerted';
  if (g.state === 'suspicious') return 'suspicious';
  return 'calm';
}

export function stepSearchlight(s, dt, emit, w = null) {
  const T = TUNING;
  if (isDrone(s)) stepDroneBody(w?.level, s, dt, w); // round 3: it glides on its track, falls when down
  if (s.state === 'alert' || s.state === 'down') return;
  if (s.state === 'scared') { s.fearT = (s.fearT || 0) + dt; return; } // Moonrise: the beam hangs still and flickers (render)
  if (s.state === 'lock') { s.angle = lockTurn(s, dt); return; }
  let target;
  if (s.state === 'search') {
    target = s.aim;
    s.t -= dt;
    if (s.t <= 0) { s.state = 'sweep'; emit('search-end', { by: 'searchlight' }); }
  } else {
    s.sweepT += dt;
    target = sweepAngle(s, s.sweepT);
  }
  // swing toward the target (the sweep itself is slower than this, so it tracks exactly)
  const d = wrapAngle(target - s.angle);
  const maxTurn = 3 * dt;
  s.angle += Math.abs(d) <= maxTurn ? d : Math.sign(d) * maxTurn;
}

/** How much louder than a footstep a landing from `drop` tiles is (0 under landNoiseDrop; one
 *  value from there up, see config.js NOISE). The validator (gen/validator.js) calls this with each
 *  landing's own drop, so a proof always hears what a guard hears. */
export function landNoiseMul(drop) {
  const T = TUNING;
  if (!(drop >= T.landNoiseDrop)) return 0;
  return T.landNoiseMul;
}

/** What kind of step this is: 'land' | 'run' | 'walk' | 'sneak' | null (silent). */
export function noiseKind(w, landDrop) {
  const T = TUNING;
  if (w.tl) return null; // on the taut line (reel, hang, tightrope): silent
  if (landDrop !== null && landDrop >= T.landNoiseDrop && !w.quietLand) return 'land'; // Soft Soles, Night Wing 3: silent
  if (!w.grounded || w.climb || Math.abs(w.vx) < T.hearingMinSpeed) return null;
  if (w.crouch) return 'sneak';
  return w.running ? 'run' : 'walk';
}

/** Footstep and landing noise for this step, in tiles (0 = silent): run > walk > sneak, and a
 *  landing grows with the drop. Soft Soles (hearingMul) scales them all. */
export function noiseRadius(w, landDrop) {
  const T = TUNING;
  const k = w.hearingMul ?? 1;
  const r = T.hearingRadius * k;
  switch (noiseKind(w, landDrop)) {
    case 'land': return r * landNoiseMul(landDrop);
    case 'run': return r * NOISE.runMul;
    case 'walk': return r;
    case 'sneak': return NOISE.sneakRadius * k;
    default: return 0;
  }
}

/** Can guard g hear a noise of radius r made at (x,y)? Stone between halves it. Pure.
 *  Hearing is at his head (body x, standHeight), not the flashlight tip. */
export function hears(level, g, x, y, r, doorsOpen = false) {
  if (r <= 0) return false;
  const ex = g.x;
  const ey = g.floorY - TUNING.standHeight;
  const d = Math.hypot(x - ex, y - ey);
  if (d >= r) return false;
  return d < r * TUNING.hearingWallMul || lineOfSight(level, ex, ey, x, y, doorsOpen);
}

// ---- M4 power-ups ----

/** Smoke Pellet: a sight line from the eye to her passing within a cloud's radius is blocked
 *  (that also covers her standing inside it). */
export function smokeBlocks(smokes, ex, ey, px, py) {
  for (const s of smokes || []) {
    const dx = px - ex; const dy = py - ey;
    const L2 = dx * dx + dy * dy || 1e-9;
    const t = Math.max(0, Math.min(1, ((s.x - ex) * dx + (s.y - ey) * dy) / L2));
    if (Math.hypot(ex + dx * t - s.x, ey + dy * t - s.y) < s.r) return true;
  }
  return false;
}

/** Shadow Cloak: a cloaked Lark is only seen in the inner part of a guard's cone (range and
 *  angle x cloakInner) or by touch; searchlights and lamplight work as usual. */
export function cloakAllows(level, o, px, py) {
  if (o.kind === 'searchlight') return true;
  if (inGuardTouch(o, px, py)) return true;
  const k = TUNING.cloakInner;
  const e = eyeOf(o);
  return inCone(e.x, e.y, o.dir, px, py, TUNING.coneRange * k, TUNING.coneHalfAngle * k);
}

/** Falling onto a guard's head (not tied, down or alert). Returns the guard, or null. Read-only.
 *  `only`: a Lark dive counts the tagged guard alone (no other guard under her is hit). */
export function headLanding(w, level, only = null) {
  if (w.grounded || w.vy <= 0 || w.anchor) return null;
  for (const g of level.guards) {
    if (only && g !== only) continue;
    if (g.state === 'tied' || g.state === 'down' || g.state === 'alert') continue;
    const head = g.floorY - TUNING.standHeight; // a watchman is about as tall as she is
    if (Math.abs(w.x - g.x) < TUNING.tieReachX && w.y >= head - 0.3 && w.y <= head + 0.45 && w.peakY < head - 0.3) return g;
  }
  return null;
}

/** Tie-Line: falling onto a guard's head ties him up. Returns the guard, or null.
 *  `only`: a Lark dive ties the tagged guard alone. */
export function tieCheck(w, level, only = null) {
  const g = headLanding(w, level, only);
  if (g) { g.state = 'tied'; g.sees = false; }
  return g;
}

/** One stealth step. Returns the watcher who caught her, or null. */
export function stepStealth(w, level, dt, emit, noise = 0) {
  const T = TUNING;
  const cy = w.center();
  // nl-lark r4: hanging under a taut line is a perch: no watcher sees her there
  const hidden = isHidden(level, w.x, w.y, cy, w.crouch) || w.tl?.mode === 'hang';
  if (hidden !== w.hidden) { w.hidden = hidden; emit(hidden ? 'hide' : 'unhide'); }
  w.lit = isLit(level, w.x, cy, w.doorsOpen);

  for (const g of level.guards) {
    if (g.state === 'scared') { stepScared(w, level, g, dt); continue; }
    stepShield(g, dt);
    if (w.guardMoves && stepAttack(w, level, g, dt, emit)) continue; // round 3: a lunge, a flare, a cold arc
    stepGuard(level, g, dt, emit);
  }
  for (const s of level.searchlights || []) stepSearchlight(s, dt, emit, w);

  // hearing (r5 E/F): a guard her ring reaches turns suspicious (stops, faces it, looks around,
  // goes to look). A searching guard keeps searching, toward the sound.
  // r5: inside a relit mini tower's warm pocket the Company ignores her (no hearing, no sight)
  // round 3: nor during Moonrise, its grace, or the moment after a Finisher
  const pocket = !!w.pocket || moonSafe(w);
  if (noise > 0 && !pocket) {
    for (const g of level.guards) {
      if (g.state === 'alert' || g.state === 'stagger' || guardOut(g)) continue;
      if (!hears(level, g, w.x, cy, noise, w.doorsOpen)) continue;
      const dir = Math.sign(w.x - g.x) || g.dir;
      if (g.state !== 'suspicious' || g.dir !== dir || g.sus?.phase !== 'pause') emit('heard', { noise, x: g.x, y: g.floorY });
      suspect(level, g, w.x, 'heard', emit);
    }
  }

  // sight
  let closest = null;
  let cd = Infinity;
  for (const o of watchersOf(level)) {
    o.sees = !hidden && !pocket && !guardOut(o) && watcherSees(level, o, w.x, cy, w.doorsOpen); // tied, knocked out or dazed: blind; r5: the warm pocket
    if (o.sees && w.smokes?.length) { const e = eyeOf(o); if (smokeBlocks(w.smokes, e.x, e.y, w.x, cy)) o.sees = false; }
    if (o.sees && w.cloaked && !cloakAllows(level, o, w.x, cy)) o.sees = false;
    if (!o.sees) continue;
    o.lastSeen = { x: w.x, y: cy };
    // r5 E: a glimpse makes a calm guard suspicious; while he keeps seeing her he stays stopped,
    // staring at her (the meter fills as before; full = the alert)
    if (o.kind === 'guard' && (o.state === 'patrol' || o.state === 'suspicious')) suspect(level, o, w.x, 'seen', emit);
    const e = eyeOf(o);
    const d = Math.hypot(w.x - e.x, cy - e.y);
    if (d < cd) { cd = d; closest = o; }
  }

  if (w.guardMoves) for (const s of level.searchlights || []) if (isDrone(s)) stepDroneLock(w, s, dt, emit);

  // the grace beat
  if (w.alert) {
    const a = w.alert;
    a.t -= dt;
    if (!a.src.sees) {
      w.alert = null;
      w.escapes += 1;
      w.meter = T.escapeMeter;
      startSearch(a.src);
      emit('escape', { by: a.src.kind });
      emit('search-start', { by: a.src.kind });
      return null;
    }
    if (a.t <= 0) { w.alert = null; return a.src; } // stays frozen for the bark
    return null;
  }

  const before = w.meter;
  if (closest) {
    w.meter = Math.min(1, w.meter + T.meterFill * (w.hasSpark ? T.meterSparkMul : 1) * dt);
    if (!w.meterSrc || !w.meterSrc.sees) w.meterSrc = closest;
    if (before === 0) emit('noticed', { by: closest.kind });
  } else {
    w.meter = Math.max(0, w.meter - T.meterDecay * dt);
    if (w.meter === 0 && before > 0) { w.meterSrc = null; emit('unseen'); }
  }
  if (w.meter >= 1 && w.meterSrc) {
    w.alerts += 1;
    w.alert = { src: w.meterSrc, t: T.graceTime * (w.graceMul ?? 1), time: T.graceTime * (w.graceMul ?? 1) };
    w.meterSrc.state = 'alert';
    emit('alert', { by: w.meterSrc.kind });
  }
  return null;
}

function startSearch(o) {
  const T = TUNING;
  o.state = 'search'; o.sus = null;
  o.t = T.searchTime;
  const seen = o.lastSeen;
  if (o.kind === 'searchlight') { o.aim = Math.atan2(seen.y - o.y, seen.x - o.x); return; }
  const lo = o.c0 + 0.5 - T.searchReach;
  const hi = o.c1 + 0.5 + T.searchReach;
  const tx = seen.x - Math.sign(seen.x - o.x) * T.searchStopShort;
  o.searchX = Math.max(lo, Math.min(hi, Math.abs(seen.x - o.x) < T.searchStopShort ? o.x : tx));
  o.flipT = T.searchLookFlip;
}
