// The Lark button's instant moves (round 3, docs/round3-design.md section 4). lark-mode.js routes a
// press here: a marked enemy = the FINISHER; none, or Up held = the LARK LAUNCH; Down held = the
// older plan-and-run Swoosh. In Moonrise both are free.
//   Finisher  a zip-strike at an enemy within FINISHER.range, with a clear path for her body, who is
//             stunned, scared or unaware of her. He is out for the room ('down', nonlethal).
//   Launch    straight up LAUNCH.height tiles from the ground, the air or the line; steer in the
//             air, one-way floors let her through, ledges catch her. Once per airtime.
import { FINISHER as F, LAUNCH, LARK, TUNING as T } from './config.js';
import { lineOfSight } from './los.js';
import { bodyBlocked } from './physics.js';
import { guardOut } from './setpiece.js';
import { isDrone } from './enemies.js';

/** The point she strikes at (her feet go here): a guard's floor, a drone's middle. */
export const finisherPoint = (o) => (o.kind === 'searchlight' ? { x: o.x, y: o.y + T.standHeight / 2 } : { x: o.x, y: o.floorY - T.footEps });

/** Why he can be finished now: 'scared' | 'stunned' | 'unaware', or null. */
export function finisherOpening(w, o) {
  if (o.kind === 'searchlight' && !isDrone(o)) return null;
  if (o.state === 'tied' || o.state === 'down' || o.state === 'alert') return null;
  if (o.state === 'scared') return 'scared';
  if (o.dazed || o.state === 'stagger' || o.openUntil > w.time) return 'stunned';
  if (o.sees || w.meterSrc === o) return null;
  return o.state === 'patrol' || o.state === 'sweep' ? 'unaware' : null;
}

/** Her body fits all the way to him (stone stops it; one-way floors do not). */
export function pathClear(w, p) {
  const h = T.crouchHeight; const y0 = w.y; const n = Math.max(2, Math.ceil(Math.hypot(p.x - w.x, p.y - y0) / 0.25));
  for (let i = 1; i < n; i++) if (bodyBlocked(w.level, w.x + ((p.x - w.x) * i) / n, y0 + ((p.y - y0) * i) / n, h, w.doorsOpen)) return false;
  return true;
}

/** Who the Finisher would take right now: { o, why, d } or null. The nearest; one she faces wins a near tie. */
export function finisherTarget(w) {
  if (w.phase !== 'play' || w.climb || w.note || w.fin) return null;
  let best = null; let bs = Infinity; const cy = w.center();
  for (const o of [...w.level.guards, ...(w.level.searchlights || [])]) {
    const why = finisherOpening(w, o); if (!why) continue;
    const p = finisherPoint(o); const oy = p.y - T.standHeight / 2;
    const d = Math.hypot(p.x - w.x, oy - cy); if (d > F.range) continue;
    if (!lineOfSight(w.level, w.x, cy, p.x, oy, w.doorsOpen) || !pathClear(w, p)) continue;
    const s = d + ((p.x - w.x) * w.face < -0.3 ? 1.5 : 0);
    if (s < bs) { bs = s; best = { o, why, d }; }
  }
  return best;
}

const free = (w) => !!w.moonrise;
const afford = (w, cost) => free(w) || w.lark.meter + 1e-9 >= cost;
const pay = (w, cost) => { if (!free(w)) w.lark.meter -= cost; };

export function startFinisher(w, target, api) {
  if (!afford(w, F.cost)) { api.emit('lark-refuse', { why: 'meter' }); return false; }
  pay(w, F.cost);
  api.clearHer('finisher');
  w.fin = { o: target.o, why: target.why, t: 0 };
  w.face = Math.sign(target.o.x - w.x) || w.face;
  api.emit('lark-finish-start', { x: w.x, y: w.center(), tx: target.o.x, ty: finisherPoint(target.o).y, why: target.why });
  return true;
}

/** One step of the zip-strike (it replaces her normal step). */
export function stepFinisher(w, dt, api) {
  const f = w.fin; f.t += dt;
  if (guardOut(f.o) && !f.o.dazed) { w.fin = null; return; }
  const p = finisherPoint(f.o); const dx = p.x - w.x; const dy = p.y - w.y; const d = Math.hypot(dx, dy) || 1e-6;
  const dir = Math.sign(dx) || w.face;
  if (d > F.reach && f.t < F.maxTime) {
    const s = Math.min(F.speed * dt, d - F.reach / 2); const nx = w.x + (dx / d) * s; const ny = w.y + (dy / d) * s;
    if (!bodyBlocked(w.level, nx, ny, T.crouchHeight, w.doorsOpen)) {
      w.x = nx; w.y = ny; w.vx = (dx / d) * F.speed; w.vy = (dy / d) * F.speed; w.grounded = false; w.face = dir; w.peakY = w.y;
      if (d - s > F.reach) return;
    }
  }
  w.fin = null;
  if (Math.hypot(p.x - w.x, p.y - w.y) > F.reach + 0.4) { // he slipped behind stone: her meter back
    w.lark.meter = Math.min(LARK.meterMax, w.lark.meter + F.cost); w.vx = 0; w.vy = 0; api.emit('lark-finish-miss', {}); return;
  }
  w.vx = -dir * F.bounceX; w.vy = F.bounceY; w.grounded = false; w.finSafe = F.safe; w.invuln = Math.max(w.invuln, F.safe);
  w.lark.meter = Math.min(LARK.meterMax, w.lark.meter + F.refund);
  w.stats.finishers = (w.stats.finishers || 0) + 1;
  api.emit('lark-finish', { x: f.o.x, y: p.y, dir, why: f.why });
  api.takedown(f.o, 'finisher', F.shards);
  api.hitStop('finisher', F.stop);
  if (w.finRadius > 0) api.shockwave(f.o, w.finRadius, 'finisher');
}

/** Upward speed that carries her `h` tiles. */
export const launchSpeed = (h) => -Math.sqrt(2 * T.gravity * h);

export function startLaunch(w, api) {
  if (w.climb || w.note) return false;
  if (w.launchUsed && !w.grounded && !w.anchor) { api.emit('lark-refuse', { why: 'air' }); return false; }
  if (!afford(w, LAUNCH.cost)) { api.emit('lark-refuse', { why: 'meter' }); return false; }
  pay(w, LAUNCH.cost);
  api.clearHer('launch');
  const h = w.launchHeight ?? LAUNCH.height;
  w.vy = launchSpeed(h); w.grounded = false; w.coyote = 0; w.jumpBuf = 0; w.peakY = w.y;
  w.launch = { t: 0, y0: w.y, h }; w.launchUsed = true; w.ledgeAssist = LAUNCH.assist;
  w.stats.launches = (w.stats.launches || 0) + 1;
  api.emit('lark-launch', { x: w.x, y: w.y, h });
  if (w.launchBurst > 0) api.shockwave({ x: w.x, floorY: w.y }, w.launchBurst, 'launch');
  return true;
}
