// Enemies (round 3, docs/round3-design.md section 5): attack moves for the watchman, and two new
// types that ride on the watchers stealth already has, so the unseen-path proof still covers them:
//   LAMP-WARDEN    a guard with role 'warden': same patrol and cone; a tower shield in front bounces
//                  strikes (from behind, above, a pull-down, a Finisher or Moonrise beats it).
//   SPOTTER DRONE  a searchlight with role 'drone' and a track: it glides along it, sweeping a short
//                  beam, locks on when it sees her, and after ENEMY.drone.lock s zaps her off the line.
// Attacks: windup (the tell: he stands still, lit cold) -> strike -> recover (open to a hit). A
// guard attacks only when he truly sees her (meter past ENEMY.attackMeter) or while he searches, and
// only in worlds made with opts.guardMoves (the game's rooms). A hit never costs a feather.
import { ENEMY as E, TUNING as T } from './config.js';
import { tileAt, isStandable, isGround, isBlockingTile } from './level.js';
import { guardOut } from './setpiece.js';
import { wrapAngle } from './geom.js';

export const isWarden = (g) => g?.role === 'warden';
export const isDrone = (s) => s?.role === 'drone';
export const ENEMY_NAMES = Object.freeze({ watchman: 'WATCHMAN', warden: 'LAMP-WARDEN', drone: 'SPOTTER DRONE' });

/** Does his shield stop a hit coming from x? Never when stunned, scared, or open after a swing. */
export function shieldBlocks(g, fromX) {
  if (!isWarden(g) || g.dazed || g.state === 'stagger' || g.state === 'scared' || g.atk?.phase === 'recover') return false;
  const side = g.shieldDir ?? g.dir;
  return (Math.sign(fromX - g.x) || side) === side;
}
/** The shield is heavy: when he turns, it comes round ENEMY.warden.turn s after him. That is the
 *  opening for a dash he has heard coming from behind. */
export function stepShield(g, dt) {
  if (!isWarden(g)) return;
  if (g.shieldDir === undefined || g.shieldDir === g.dir) { g.shieldDir = g.dir; g.turnT = 0; return; }
  g.turnT = (g.turnT || 0) + dt; if (g.turnT >= E.warden.turn) { g.shieldDir = g.dir; g.turnT = 0; }
}

/** Which attack fits right now, or null. */
export function pickAttack(w, g) {
  const dx = Math.abs(w.x - g.x); const cy = w.center();
  if (isWarden(g)) return dx <= E.arc.max && w.y > g.floorY - E.arc.vert - 1 && w.y < g.floorY + 1 ? 'arc' : null;
  if (Math.abs(w.y - g.floorY) < 1.3 && dx >= E.lunge.min && dx <= E.lunge.max) return 'lunge';
  const d = Math.hypot(w.x - g.x, cy - (g.floorY - 1));
  if (!(g.flareCd > 0) && d >= E.flare.min && d <= E.flare.max) return 'flare';
  return null;
}

/** One step of a guard's attack. True when the attack owns his step (stealth skips his walk). */
export function stepAttack(w, level, g, dt, emit) {
  g.atkCd = Math.max(0, (g.atkCd || 0) - dt); g.flareCd = Math.max(0, (g.flareCd || 0) - dt);
  if (g.state !== 'suspicious' && g.state !== 'search') { g.atk = null; return false; }
  if (!g.atk) {
    if (g.atkCd > 0 || !g.sees || (g.state !== 'search' && w.meter < E.attackMeter) || w.invuln > 0) return false;
    const kind = pickAttack(w, g); if (!kind) return false;
    g.dir = Math.sign(w.x - g.x) || g.dir;
    g.atk = { kind, phase: 'windup', t: 0, dir: g.dir, tx: w.x, ty: w.center(), hit: false };
    emit('guard-windup', { kind, x: g.x, y: g.floorY, dir: g.dir });
  }
  const a = g.atk; const K = E[a.kind];
  a.t += dt; g.dir = a.dir;
  if (a.phase === 'windup') {
    if (a.t < K.windup) return true;
    a.phase = 'strike'; a.t = 0;
    emit('guard-attack', { kind: a.kind, x: g.x, y: g.floorY, dir: a.dir });
    if (a.kind === 'flare') throwFlare(level, g, a);
    return true;
  }
  if (a.phase === 'strike') {
    if (a.kind === 'lunge') {
      const nx = g.x + a.dir * (K.dist / K.strike) * dt;
      if (isStandable(level, Math.floor(nx), g.floorY, w.doorsOpen)) g.x = nx;
      if (!a.hit && Math.abs(w.x - g.x) < K.reach && Math.abs(w.y - g.floorY) < 1.5) a.hit = w.hitWren(a.dir, 'lunge');
    } else if (a.kind === 'arc') {
      const f = (w.x - g.x) * a.dir;
      if (!a.hit && f > -0.3 && f < K.reach && w.y > g.floorY - K.vert && w.y < g.floorY + 1) a.hit = w.hitWren(a.dir, 'arc');
    }
    if (a.t >= K.strike) { a.phase = 'recover'; a.t = 0; }
    return true;
  }
  if (a.t >= K.recover) { g.atk = null; g.atkCd = E.cooldown; if (a.kind === 'flare') g.flareCd = E.flare.cooldown; }
  return true;
}

/** The flare flies a fixed arc to where she stood when he raised his arm: move and it misses. */
function throwFlare(level, g, a) {
  const F = E.flare; const x = g.x + a.dir * 0.5; const y = g.floorY - 1.8;
  level.flares = level.flares || [];
  level.flares.push({ x, y, vx: (a.tx - x) / F.flight, vy: (a.ty - y) / F.flight - (F.g * F.flight) / 2, t: 0 });
}
/** Flares in the air and the cold pools they leave (a lamp like any other: it lights her up, the
 *  54 px hide rule counts it, the Lamp Snuffer can put it out). */
export function stepFlares(w, level, dt, emit) {
  const F = E.flare;
  if (level.flares?.length) {
    level.flares = level.flares.filter((f) => {
      f.t += dt; f.vy += F.g * dt;
      const px = f.x; const py = f.y; f.x += f.vx * dt; f.y += f.vy * dt;
      if (Math.hypot(w.x - f.x, w.center() - f.y) < F.touch) w.hitWren(Math.sign(f.vx) || 1, 'flare');
      const ch = tileAt(level, Math.floor(f.x), Math.floor(f.y));
      if (!(isBlockingTile(ch, w.doorsOpen) || (f.vy > 0 && isGround(ch))) && f.t < 2) return true;
      level.lamps.push({ x: px, y: Math.min(py, f.y), kind: 'company', lamp: true, flare: F.burn });
      emit('flare-land', { x: px, y: py });
      return false;
    });
  }
  if (level.lamps.some((l) => l.flare !== undefined)) {
    for (const l of level.lamps) if (l.flare !== undefined) l.flare -= dt;
    level.lamps = level.lamps.filter((l) => l.flare === undefined || l.flare > 0);
  }
}

/** Where a drone is on its track at sweep time t (the validator steps the same function). */
export const trackX = (s, t) => s.track.x + s.track.amp * Math.sin((2 * Math.PI * t) / s.track.period + s.track.phase);

/** A drone's body: glide, drop when it is down, shy away when scared. Before its beam turns. */
export function stepDroneBody(level, s, dt, w = null) {
  if (s.state === 'down') {
    if (s.landed) return;
    s.vy = Math.min(24, (s.vy || 0) + E.drone.g * dt); s.y += s.vy * dt;
    if (level && isGround(tileAt(level, Math.floor(s.x), Math.floor(s.y + 0.4)))) { s.y = Math.floor(s.y + 0.4) - 0.4; s.landed = true; }
    if (level && s.y > level.rows + 2) s.landed = true;
    return;
  }
  const ox = s.ox || 0;
  if (s.state === 'scared' && w) s.ox = Math.max(-1.5, Math.min(1.5, ox + (Math.sign(s.x - w.x) || 1) * 3 * dt));
  else if (ox) s.ox = Math.sign(ox) * Math.max(0, Math.abs(ox) - 2 * dt);
  s.x = trackX(s, s.sweepT) + (s.ox || 0);
}

/** Lock-on: the beam follows her and narrows; held for ENEMY.drone.lock s it zaps. */
export function stepDroneLock(w, s, dt, emit) {
  const D = E.drone;
  s.zapCd = Math.max(0, (s.zapCd || 0) - dt);
  if (s.state !== 'sweep' && s.state !== 'lock') { s.lockT = 0; s.half = s.half0; return; }
  if (s.sees && !(s.zapCd > 0)) {
    if (!(s.lockT > 0)) emit('drone-lock', { x: s.x, y: s.y });
    s.lockT = (s.lockT || 0) + dt; s.state = 'lock';
    s.aim = Math.atan2(w.center() - s.y, w.x - s.x);
    if (s.lockT >= D.lock) { s.lockT = 0; s.zapCd = D.cooldown; emit('drone-zap', { x: s.x, y: s.y, tx: w.x, ty: w.center() }); w.hitWren(Math.sign(w.x - s.x) || 1, 'zap'); }
  } else if (s.lockT > 0) s.lockT = Math.max(0, s.lockT - 2 * dt);
  if (!(s.lockT > 0) && s.state === 'lock') s.state = 'sweep';
  s.half = s.half0 * (1 - (1 - D.lockHalf) * Math.min(1, (s.lockT || 0) / D.lock));
}
/** The angle a locked beam turns to this step. */
export const lockTurn = (s, dt) => { const d = wrapAngle(s.aim - s.angle); const m = E.drone.lockTurn * dt; return s.angle + (Math.abs(d) <= m ? d : Math.sign(d) * m); };

/** Can a strike (a dash, a launch) reach this drone from her? */
export const droneInReach = (w, s) => isDrone(s) && !guardOut(s) && Math.hypot(w.x - s.x, w.center() - s.y) < E.drone.touch;

/** Generator: open air for a drone's track round a searchlight socket: tiles free each side (0 = none). */
export function droneSpan(rows, c, r) {
  const open = (cc) => [r - 1, r, r + 1].every((rr) => !'#s=~vhb'.includes(rows[rr]?.[cc] ?? '.')) && cc >= 0 && cc < rows[0].length;
  let n = 0; while (n < E.drone.span && open(c - n - 1) && open(c + n + 1)) n++;
  return open(c) && n >= E.drone.minSpan ? n : 0;
}
