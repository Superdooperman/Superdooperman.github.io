// Moonrise (round 3, docs/round3-design.md section 3). Relighting a moon tower does not chase the
// dark away: it takes the night back from the Company's floodlights. For MOONRISE.time seconds the
// moonlight is hers. Nobody sees, hears or hits her, she is faster, and every watcher is scared:
// a touch, a dash or a Finisher takes him down (nonlethal: 'down', out for the room).
//
// World state: w.moonrise = { t, max, age, chain, takedowns, shards, id } or null, w.moonGrace.
// Pure state, stepped by the sim on physics time. Render, fx and audio only read it.
import { MOONRISE as M, TILE_PX } from './config.js';
import { isStandable } from './level.js';
import { guardOut } from './setpiece.js';

export const moonOn = (w) => !!w?.moonrise;
/** Nothing notices her: Moonrise, the grace after it, or the moment after a Finisher. */
export const moonSafe = (w) => !!w.moonrise || w.moonGrace > 0 || w.finSafe > 0 || !!w.fin;
/** 0..1 of the bar, and is it in its last seconds? */
export const moonView = (w) => (w?.moonrise ? { k: Math.max(0, Math.min(1, w.moonrise.t / w.moonrise.max)), left: w.moonrise.t, chain: w.moonrise.chain, ending: w.moonrise.t <= M.warn } : null);

const scareable = (o) => !guardOut(o) && o.state !== 'scared';
function scare(o) {
  o.state = 'scared'; o.sees = false; o.sus = null; o.atk = null; o.cower = false;
  if (o.lockT) o.lockT = 0;
}

export function startMoonrise(w, emit, id = null) {
  const max = M.time + (w.moonBonusTime || 0);
  w.moonrise = { t: max, max, age: 0, chain: 0, takedowns: 0, shards: 0, id };
  w.meter = 0; w.alert = null; w.meterSrc = null; w.moonGrace = 0;
  for (const o of [...w.level.guards, ...(w.level.searchlights || [])]) if (scareable(o)) scare(o);
  w.stats.moonrises = (w.stats.moonrises || 0) + 1;
  emit('moonrise-start', { id, time: max, x: w.x, y: w.center() });
}

/** Back to stealth: watchers calm down and walk back to their rounds, with a short grace for her.
 *  quiet: thrown away by a room reset (no event, no grace). */
export function endMoonrise(w, emit, quiet = false) {
  const m = w.moonrise; if (!m) return;
  w.moonrise = null;
  for (const o of [...w.level.guards, ...(w.level.searchlights || [])]) {
    if (o.state !== 'scared') continue;
    o.state = o.kind === 'searchlight' ? 'sweep' : 'patrol'; o.cower = false;
  }
  if (quiet) return;
  w.moonGrace = M.grace;
  emit('moonrise-end', { id: m.id, takedowns: m.takedowns, shards: m.shards });
}

export function stepMoonrise(w, dt, emit) {
  w.moonGrace = Math.max(0, (w.moonGrace || 0) - dt);
  const m = w.moonrise; if (!m) return;
  const was = m.t;
  m.age += dt; m.t -= dt;
  if (was > M.warn && m.t <= M.warn) emit('moonrise-warn', { left: m.t });
  if (m.t <= 0) { endMoonrise(w, emit); return; }
  for (const o of [...w.level.guards, ...(w.level.searchlights || [])]) if (scareable(o)) scare(o); // a stagger that ran out, a guard who came round
}

/** A takedown during Moonrise: the chain grows, the bar gets some back, the shards go up. */
export function moonTakedown(w) {
  const m = w.moonrise; if (!m) return 0;
  const n = Math.min(M.shardMax, M.shardBase + m.chain);
  m.chain += 1; m.takedowns += 1; m.shards += n;
  m.t = Math.min(m.max, m.t + (w.moonChain ?? M.chainBonus));
  return n;
}

/** A scared guard's step: run from her on his own floor; at its end, or with her far off, cower. */
export function stepScared(w, level, g, dt) {
  const dx = g.x - w.x; const away = Math.sign(dx) || 1;
  g.fearT = (g.fearT || 0) + dt;
  if (Math.abs(dx) < M.fleeRange) {
    const nx = g.x + away * M.fleeSpeed * dt;
    if (nx > 0.5 && nx < level.cols - 0.5 && isStandable(level, Math.floor(nx + away * 0.4), g.floorY, w.doorsOpen)) { g.x = nx; g.dir = away; g.cower = false; return; }
  }
  g.dir = -away; g.cower = true; // cornered: hands up, facing her
}

/** Does she touch this watcher hard enough to take him down in Moonrise? */
export function moonTouches(w, o) {
  const drone = o.kind === 'searchlight';
  if (drone && o.role !== 'drone') return false; // a bolted-down searchlight only goes blind
  const r = w.dodge || w.launch ? M.dashTouch : M.touch;
  return Math.abs(w.x - o.x) < r && Math.abs(drone ? w.center() - o.y : w.y - o.floorY) < M.touchVert;
}

/** The dark crown of a tower, tiles (its art is 112 px tall, 144 for a tall one). */
export const towerCrown = (t) => ({ x: t.c + 1.5, y: t.r + 1 - (t.stack === 'tall' ? 144 : 112) / TILE_PX });
/** Unlit towers of a parsed level or a room def, nearest first when a point is given. */
export function unlitTowers(level, x = null, y = null) {
  const out = (level.miniTowers || []).filter((t) => !t.relit).map((t) => ({ t, x: t.c + 1.5, y: t.r + 1, d: x === null ? 0 : Math.hypot(t.c + 1.5 - x, t.r + 1 - y) }));
  return out.sort((a, b) => a.d - b.d);
}
/** The HUD arrow: the nearest unlit tower within MOONRISE.clueRange, or null. */
export function towerClue(w) {
  const n = unlitTowers(w.level, w.x, w.y)[0];
  return n && n.d <= M.clueRange ? { id: n.t.id, ...towerCrown(n.t), d: n.d } : null;
}
/** Pass 2 hook: where tonight's moon towers are, for an NPC's line: [{ room, index, floor, id }]. */
export function towerClues(rooms) {
  return rooms.flatMap((d, index) => (d.miniTowers || []).map((t) => ({ room: d.name, index, floor: d.gen?.floor ?? null, id: t.id })));
}
