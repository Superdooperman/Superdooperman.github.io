// Level 2: three-lane ski chase. Pure.
import { randInt, pick } from './rng.js';

export const LANES = 3;
export const HAZARDS = ['tree', 'rock', 'hat', 'snowman'];
export const PICKUPS = ['martini', 'bowler', 'cello'];
export const HIT_BEHIND = -6, HIT_AHEAD = 7; // generous hit window (world px)

export function generateCourse(rng, length, assist = false) {
  const objs = [];
  let y = 200;
  let bowlerAt = Math.floor(length * 0.38), celloAt = Math.floor(length * 0.66);
  while (y < length - 160) {
    const free = randInt(rng, 0, 2);
    const progress = y / length;
    const two = !assist && progress > 0.35 && rng() < 0.35;
    const blocked = [0, 1, 2].filter(l => l !== free);
    const hazLanes = two ? blocked : [pick(rng, blocked)];
    for (const lane of hazLanes) objs.push({ type: rng() < 0.15 ? 'snowman' : rng() < 0.5 ? 'tree' : 'rock', lane, y });
    if (bowlerAt && y >= bowlerAt) { objs.push({ type: 'bowler', lane: free, y }); bowlerAt = 0; }
    else if (celloAt && y >= celloAt) { objs.push({ type: 'cello', lane: free, y }); celloAt = 0; }
    else if (rng() < 0.75) objs.push({ type: 'martini', lane: free, y });
    // Martinis between rows too
    if (rng() < 0.4) objs.push({ type: 'martini', lane: randInt(rng, 0, 2), y: y + 30, between: true });
    y += assist ? randInt(rng, 85, 115) : randInt(rng, 62, 90);
    // Brim's boomerang bowler hat: sweeps across lanes
    if (progress > 0.2 && rng() < 0.18) {
      objs.push({ type: 'hat', lane: 0, lanef: rng() < 0.5 ? 0 : 2, vx: 0, y: y, sweep: true });
      y += assist ? 110 : 80;
    }
  }
  // Remove "between" martinis that overlap hazards
  return objs.filter(o => !(o.between && objs.some(h => isHazard(h) && h.lane === o.lane && Math.abs(h.y - o.y) < 22)));
}

export const isHazard = o => HAZARDS.includes(o.type);

export function newSki(rng, { assist = false } = {}) {
  const length = 3400;
  return {
    lane: 1, dist: 0, length, speed: assist ? 52 : 66, maxSpeed: assist ? 62 : 78,
    hp: assist ? 5 : 3, maxHp: assist ? 5 : 3, invuln: 0, martinis: 0,
    objs: generateCourse(rng, length, assist), t: 0, finished: false, failed: false, events: [],
  };
}

// The hat sweeps across lanes as it approaches: lane depends on remaining distance.
export function hatLane(o, dist) {
  const rel = o.y - dist;
  const phase = Math.max(0, Math.min(1, (130 - rel) / 130));
  const f = o.lanef === 0 ? phase * 2 : 2 - phase * 2;
  return Math.round(f);
}

export function laneOf(o, dist) { return o.type === 'hat' ? hatLane(o, dist) : o.lane; }

export function stepSki(s, dt, move = 0) {
  s.events.length = 0;
  if (s.finished || s.failed) return s;
  s.t += dt;
  if (move) { const nl = Math.max(0, Math.min(LANES - 1, s.lane + move)); if (nl !== s.lane) { s.lane = nl; s.events.push('swish'); } }
  s.speed = Math.min(s.maxSpeed, s.speed + dt * 0.5);
  s.dist += s.speed * dt;
  if (s.invuln > 0) s.invuln -= dt;
  for (const o of s.objs) {
    if (o.gone) continue;
    const rel = o.y - s.dist;
    if (rel < HIT_BEHIND - 4) continue;
    if (rel > HIT_AHEAD) break;
    if (rel >= HIT_BEHIND && rel <= HIT_AHEAD && laneOf(o, s.dist) === s.lane) {
      if (isHazard(o)) {
        if (s.invuln <= 0) { s.hp--; s.invuln = 1.3; s.events.push('crash:' + o.type); o.gone = true; }
      } else {
        o.gone = true;
        if (o.type === 'martini') s.martinis++;
        s.events.push('get:' + o.type);
      }
    }
  }
  if (s.hp <= 0) { s.failed = true; s.events.push('fail'); }
  else if (s.dist >= s.length) { s.finished = true; s.events.push('finish'); }
  return s;
}
