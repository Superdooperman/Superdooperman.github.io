// Level 5: one-button jetpack escape. Pure. Player has fixed screen x; world scrolls.
import { randInt } from './rng.js';

export const PX = 70, CEIL = 16, FLOOR = 160, PILLAR_W = 18;
export const LASER_ROOM = { start: 1650, end: 2150, tableX: 1840, tableW: 110 };

export function newJet(rng, { assist = false } = {}) {
  const length = 3500;
  const pillars = [];
  let x = 360;
  while (x < length - 200) {
    if (x > LASER_ROOM.start - 60 && x < LASER_ROOM.end) { x = LASER_ROOM.end + 40; continue; }
    const gapH = assist ? 92 : randInt(rng, 70, 80);
    const gapY = randInt(rng, CEIL + gapH / 2 + 8, FLOOR - gapH / 2 - 6);
    pillars.push({ x, gapY, gapH });
    x += assist ? randInt(rng, 150, 180) : randInt(rng, 118, 150);
  }
  return {
    y: 90, vy: 0, dist: 0, length, speed: assist ? 56 : 70, gravity: 240, thrust: 600,
    hp: assist ? 5 : 3, maxHp: assist ? 5 : 3, invuln: 0, t: 0, pillars,
    finished: false, failed: false, events: [], tableEgg: false, fuelPuff: 0,
  };
}

export function pillarRects(p) {
  const top = p.gapY - p.gapH / 2, bot = p.gapY + p.gapH / 2;
  return [{ x: p.x, y: 0, w: PILLAR_W, h: top }, { x: p.x, y: bot, w: PILLAR_W, h: 200 - bot }];
}

export function stepJet(s, dt, thrusting = false) {
  s.events.length = 0;
  if (s.finished || s.failed) return s;
  s.t += dt;
  s.vy += (s.gravity - (thrusting ? s.thrust : 0)) * dt;
  s.vy = Math.max(-140, Math.min(160, s.vy));
  s.y += s.vy * dt;
  if (s.y < CEIL) { s.y = CEIL; s.vy = Math.max(0, s.vy); }
  if (s.y > FLOOR) { s.y = FLOOR; s.vy = Math.min(0, s.vy); }
  s.dist += s.speed * dt;
  if (s.invuln > 0) s.invuln -= dt;
  // collision: generous hitbox 8 x 10 centred on the player
  const wx = s.dist + PX;
  if (s.invuln <= 0) {
    for (const p of s.pillars) {
      if (p.x > wx + 12) break;
      if (p.x + PILLAR_W < wx - 8) continue;
      for (const r of pillarRects(p)) {
        if (wx + 4 > r.x + 2 && wx - 4 < r.x + r.w - 2 && s.y + 8 > r.y + 2 && s.y - 8 < r.y + r.h - 2) {
          s.hp--; s.invuln = 1.4; s.events.push('hit'); s.vy = r.y === 0 ? 60 : -80;
          break;
        }
      }
      if (s.invuln > 0) break;
    }
  }
  if (!s.tableEgg && wx > LASER_ROOM.tableX && wx < LASER_ROOM.tableX + LASER_ROOM.tableW && s.y > FLOOR - 26) {
    s.tableEgg = true; s.events.push('egg:lasertable');
  }
  if (s.hp <= 0) { s.failed = true; s.events.push('fail'); }
  else if (s.dist >= s.length) { s.finished = true; s.events.push('finish'); }
  return s;
}

export const inLaserRoom = s => s.dist + PX > LASER_ROOM.start && s.dist + PX < LASER_ROOM.end;
