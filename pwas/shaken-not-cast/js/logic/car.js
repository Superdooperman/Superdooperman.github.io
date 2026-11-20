// Level 3: top-down London car chase with silly gadgets. Pure. Screen-space coordinates.
import { randInt, clamp } from './rng.js';

export const ROAD_L = 64, ROAD_R = 256, LANE_W = 48;
export const PLAYER_Y = 122;
export const GADGETS = {
  oil: { cd: 1.8, label: 'OIL' },
  smoke: { cd: 5.0, label: 'SMOKE' },
  eject: { cd: 2.6, label: 'EJECT' },
};
export const laneX = l => ROAD_L + LANE_W / 2 + l * LANE_W;

export function newChase(rng, { assist = false } = {}) {
  return {
    x: laneX(1), vx: 0, hp: assist ? 5 : 3, maxHp: assist ? 5 : 3, invuln: 0,
    goal: assist ? 4 : 6, shaken: 0, t: 0, scroll: 0, assist,
    cd: { oil: 0, smoke: 0, eject: 0 }, uses: { oil: 0, smoke: 0, eject: 0 },
    traffic: [], pursuers: [], drops: [], spawnTraffic: 1.5, spawnPursuer: 1.0,
    maxPursuers: assist ? 1 : 2, pursuerSpeed: assist ? 38 : 58,
    finished: false, failed: false, events: [], rng,
  };
}

export function canUse(s, kind) { return !!GADGETS[kind] && s.cd[kind] <= 0 && !s.finished && !s.failed; }

export function useGadget(s, kind) {
  if (!canUse(s, kind)) return false;
  s.cd[kind] = GADGETS[kind].cd;
  s.uses[kind]++;
  if (kind === 'oil') s.drops.push({ kind, x: s.x, y: PLAYER_Y + 16, r: 12, life: 6 });
  if (kind === 'smoke') s.drops.push({ kind, x: s.x, y: PLAYER_Y + 26, r: 40, life: 2.6 });
  if (kind === 'eject') s.drops.push({ kind, x: s.x, y: PLAYER_Y + 8, r: 10, life: 6, fly: 0.35 });
  s.events.push('gadget:' + kind);
  return true;
}

const overlap = (a, b, w, h) => Math.abs(a.x - b.x) < w && Math.abs(a.y - b.y) < h;

export function stepChase(s, dt, steer = 0) {
  s.events.length = 0;
  if (s.finished || s.failed) return s;
  const rng = s.rng;
  s.t += dt; s.scroll += 140 * dt;
  for (const k in s.cd) s.cd[k] = Math.max(0, s.cd[k] - dt);
  if (s.invuln > 0) s.invuln -= dt;
  // steering
  s.vx = steer * 115;
  s.x = clamp(s.x + s.vx * dt, ROAD_L + 9, ROAD_R - 9);
  // traffic (slower cars ahead drift down the screen)
  s.spawnTraffic -= dt;
  if (s.spawnTraffic <= 0) {
    const lane = randInt(rng, 0, 3);
    s.traffic.push({ x: laneX(lane), y: -24, vy: s.assist ? 52 : 70, kind: randInt(rng, 0, 2) });
    s.spawnTraffic = s.assist ? 2.6 : randInt(rng, 13, 20) / 10;
  }
  for (const c of s.traffic) c.y += c.vy * dt;
  s.traffic = s.traffic.filter(c => c.y < 220 && !c.gone);
  // pursuers
  s.spawnPursuer -= dt;
  const active = s.pursuers.filter(p => p.state === 'chase' || p.state === 'ram').length;
  if (s.spawnPursuer <= 0 && active < s.maxPursuers && s.shaken + active < s.goal) {
    s.pursuers.push({ x: laneX(randInt(rng, 0, 3)), y: 200, state: 'chase', t: 0, ramIn: 2.5 + rng() * 1.5, spin: 0 });
    s.spawnPursuer = 2.2;
    s.events.push('siren');
  }
  for (const p of s.pursuers) {
    p.t += dt;
    if (p.state === 'chase') {
      const ty = PLAYER_Y + 42;
      p.y += clamp(ty - p.y, -60 * dt, 60 * dt);
      p.x += clamp(s.x - p.x, -s.pursuerSpeed * dt, s.pursuerSpeed * dt);
      p.ramIn -= dt;
      if (p.ramIn <= 0 && Math.abs(p.x - s.x) < 16 && p.y < ty + 6) { p.state = 'ram'; p.t = 0; s.events.push('ram'); }
    } else if (p.state === 'ram') {
      p.y += (p.t < 0.45 ? -95 : 80) * dt;
      if (p.t > 0.9) { p.state = 'chase'; p.ramIn = 2.6 + rng() * 1.6; }
    } else if (p.state === 'spin') {
      p.spin += dt * 14; p.y += 90 * dt;
      if (p.y > 200) { p.state = 'out'; }
    } else if (p.state === 'lost') {
      p.y += 75 * dt; p.x += Math.sin(p.t * 5) * 30 * dt;
      if (p.y > 200) { p.state = 'out'; }
    }
    if ((p.state === 'chase' || p.state === 'ram') && s.invuln <= 0 && overlap(p, { x: s.x, y: PLAYER_Y }, 13, 20)) hit(s, 'ram');
  }
  // drops move down with the road
  for (const d of s.drops) {
    d.life -= dt;
    if (d.fly > 0) { d.fly -= dt; d.y += 40 * dt; } else d.y += (d.kind === 'smoke' ? 45 : 140) * dt;
    for (const p of s.pursuers) {
      if (p.state !== 'chase' && p.state !== 'ram') continue;
      if (d.kind === 'smoke') {
        if (Math.hypot(p.x - d.x, p.y - d.y) < d.r) { shake(s, p, 'lost'); }
      } else if (!d.fly || d.fly <= 0) {
        if (overlap(p, d, 14, 14)) { shake(s, p, 'spin'); if (d.kind === 'eject') d.life = 0; }
      }
    }
  }
  s.drops = s.drops.filter(d => d.life > 0 && d.y < 220);
  // pursuers crashing into traffic also count
  for (const p of s.pursuers) {
    if (p.state !== 'chase' && p.state !== 'ram') continue;
    for (const c of s.traffic) if (overlap(p, c, 13, 22)) { shake(s, p, 'spin'); c.gone = true; }
  }
  s.pursuers = s.pursuers.filter(p => p.state !== 'out');
  // traffic vs player
  if (s.invuln <= 0) for (const c of s.traffic) if (overlap(c, { x: s.x, y: PLAYER_Y }, 12, 21)) { hit(s, 'traffic'); c.gone = true; break; }
  if (s.hp <= 0) { s.failed = true; s.events.push('fail'); }
  else if (s.shaken >= s.goal) { s.finished = true; s.events.push('finish'); }
  return s;
}

function hit(s, why) { s.hp--; s.invuln = 1.5; s.events.push('hit:' + why); }
function shake(s, p, state) { p.state = state; p.t = 0; s.shaken++; s.events.push('shaken:' + state); }
