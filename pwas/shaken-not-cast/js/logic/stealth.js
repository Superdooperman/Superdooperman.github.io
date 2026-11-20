// Level 4: Lair Lagoon stealth swim. Pure. World coordinates (1000 x 180).
import { clamp } from './rng.js';

export const WORLD_W = 1000, SURFACE = 38, FLOOR = 168, EXIT_X = 955;
export const SHELL = { x: 392, y: 160 }, CARSUB = { x: 690, y: 156 };

export function newStealth({ assist = false } = {}) {
  return {
    x: 24, y: 110, speed: 58, t: 0, sus: 0, assist,
    susRate: assist ? 0.45 : 0.95, coolRate: 0.4,
    // Boats with searchlights: patrol between a..b at speed, light sweeps +-sweep rad
    lights: [
      { a: 150, b: 300, speed: 26, phase: 0, sweep: 0.5, period: 4.2, half: 0.2, len: 140 },
      { a: 380, b: 520, speed: 32, phase: 1.5, sweep: 0.55, period: 3.6, half: 0.2, len: 140 },
      { a: 600, b: 760, speed: 30, phase: 3.1, sweep: 0.6, period: 3.2, half: 0.21, len: 145 },
      { a: 800, b: 900, speed: 22, phase: 0.7, sweep: 0.45, period: 2.8, half: 0.2, len: 140 },
    ],
    // Seaweed / rocks: hide inside to be invisible
    cover: [
      { x: 110, w: 26, top: 112 }, { x: 205, w: 30, top: 104 }, { x: 300, w: 24, top: 118 },
      { x: 455, w: 30, top: 100 }, { x: 560, w: 26, top: 112 }, { x: 640, w: 22, top: 120 },
      { x: 745, w: 30, top: 104 }, { x: 850, w: 28, top: 108 },
    ],
    // Gnasher's net: drops from his boat on a cycle
    net: { x: 505, w: 34, cycle: 5.5, t: 0, y: SURFACE, hitCd: 0 },
    caught: false, escaped: false, events: [],
    found: { shell: false, carsub: false },
  };
}

export function boatX(l, t) {
  const span = l.b - l.a;
  const p = ((t * l.speed + l.phase * 40) % (span * 2) + span * 2) % (span * 2);
  return l.a + (p < span ? p : span * 2 - p);
}
export function lightAngle(l, t) { return Math.PI / 2 + Math.sin((t / l.period) * Math.PI * 2 + l.phase) * l.sweep; }
export function lightAt(l, t) { return { x: boatX(l, t), y: SURFACE - 4, angle: lightAngle(l, t), half: l.half, len: l.len }; }

export function inCone(px, py, c) {
  const dx = px - c.x, dy = py - c.y;
  const d = Math.hypot(dx, dy);
  if (d > c.len || d < 1) return false;
  let diff = Math.atan2(dy, dx) - c.angle;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  // a little extra width near the swimmer's body (radius 4)
  return Math.abs(diff) < c.half + 4 / d;
}

export function isHidden(s, x = s.x, y = s.y) {
  return s.cover.some(c => x > c.x + 2 && x < c.x + c.w - 2 && y > c.top + 4);
}

export function netState(n) {
  // 0..1.6 hanging at surface, 1.6..2.6 drop, 2.6..4 down, 4..5.5 rise
  const t = n.t % n.cycle;
  if (t < 1.6) return { phase: 'up', y: SURFACE, warn: t > 0.9 };
  if (t < 2.6) return { phase: 'drop', y: SURFACE + (t - 1.6) * 130 };
  if (t < 4.0) return { phase: 'down', y: SURFACE + 130 };
  return { phase: 'rise', y: SURFACE + 130 - (t - 4.0) / 1.5 * 130 };
}

export function stepStealth(s, dt, dx = 0, dy = 0) {
  s.events.length = 0;
  if (s.caught || s.escaped) return s;
  s.t += dt;
  const len = Math.hypot(dx, dy) || 1;
  s.x = clamp(s.x + (dx / len) * s.speed * dt * Math.min(1, Math.hypot(dx, dy)), 10, WORLD_W - 10);
  s.y = clamp(s.y + (dy / len) * s.speed * dt * Math.min(1, Math.hypot(dx, dy)), SURFACE + 8, FLOOR - 4);
  const hidden = isHidden(s);
  const seen = !hidden && s.lights.some(l => inCone(s.x, s.y, lightAt(l, s.t)));
  s.seen = seen; s.hidden = hidden;
  s.sus = clamp(s.sus + (seen ? s.susRate : -s.coolRate) * dt, 0, 1);
  // net
  const n = s.net; n.t += dt; n.hitCd = Math.max(0, n.hitCd - dt);
  const ns = netState(n); n.y = ns.y; n.phase = ns.phase;
  if (n.phase !== 'up' && n.hitCd <= 0 && s.x > n.x - 4 && s.x < n.x + n.w + 4 && s.y < n.y + 4 && s.y > SURFACE) {
    s.sus = clamp(s.sus + (s.assist ? 0.25 : 0.45), 0, 1); n.hitCd = 1.5; s.x -= 26; s.events.push('net');
  }
  if (!s.found.shell && Math.hypot(s.x - SHELL.x, s.y - SHELL.y) < 12) { s.found.shell = true; s.events.push('egg:shell'); }
  if (!s.found.carsub && Math.abs(s.x - CARSUB.x) < 20 && Math.abs(s.y - CARSUB.y) < 12) { s.found.carsub = true; s.events.push('egg:carsub'); }
  if (s.sus >= 1) { s.caught = true; s.events.push('fail'); }
  else if (s.x >= EXIT_X) { s.escaped = true; s.events.push('finish'); }
  return s;
}
