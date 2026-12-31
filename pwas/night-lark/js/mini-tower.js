// Mini moon towers: local checkpoints. Relighting one (UP in range; classic Select / E) sets the
// checkpoint, opens a warm safe pocket and reveals that area's map. Values live in MINI_TOWER
// (config.js) so they stay easy to tune.
//
// nl-lark r5: the pocket is wired. While Wren is inside a relit tower's pocket (a dome of
// poolRadius over the floor at its foot):
//   - watchers ignore her: no guard or searchlight sees her and no guard hears her (stealth.js);
//   - Rekindle: one feather back every rekindleTime s, up to her max;
//   - Glimmer Sight: Glimmers and yankable set pieces out of her line of sight are cued through
//     walls (nearest glimmerMax = 8);
//   - Orbs (no Orb enemy exists yet) bounce off its edge: pocketBounce is the rule.
// A relit tower stays relit (and stays her checkpoint) through a room reset after a catch.
// Round 3: relighting also starts Moonrise (moonrise.js), her timed offensive mode. The pocket is
// what stays behind when it ends.
import { MINI_TOWER as MT, TILE_PX, TUNING, SHARDS } from './config.js';
import { sightCues, SIGHT } from './setpiece.js';
import { lineOfSight } from './los.js';

export const miniTowerFoot = (t) => ({ x: t.c + 1.5, y: t.r + 1 }); // tiles, bottom-centre of the 48 px stack
export const miniTowerPool = (t) => {
  const f = miniTowerFoot(t);
  return { x: f.x, y: f.y, r: MT.poolRadius / TILE_PX };
};

/** Is the point (x, cy) inside this relit tower's warm pocket (a dome over its floor)? */
export function inPocket(t, x, cy) {
  if (!t.relit) return false;
  const p = miniTowerPool(t);
  return cy <= p.y + 0.25 && Math.hypot(x - p.x, cy - p.y) < p.r;
}
/** The relit tower whose pocket holds (x, cy), or null. */
export function pocketAt(level, x, cy) {
  for (const t of level.miniTowers || []) if (inPocket(t, x, cy)) return t;
  return null;
}

export function stepMiniTowers(w, input, dt = 0) {
  const list = w.level.miniTowers;
  const P = input.pressed || {};
  for (const t of list || []) {
    if (t.relit) continue;
    const f = miniTowerFoot(t);
    const d = Math.hypot(w.x - f.x, w.y - f.y);
    t.inRange = d < MT.useRange;
    if ((P.use || P.select) && t.inRange) relight(w, t);
  }
  // the warm pocket
  const cy = w.center ? w.center() : w.y - 0.5;
  const was = w.pocket || null;
  w.pocket = list && list.length ? pocketAt(w.level, w.x, cy) : null;
  if (w.pocket !== was) w.events.push({ type: w.pocket ? 'pocket-enter' : 'pocket-leave', id: (w.pocket || was).id });
  // Rekindle: a feather back every rekindleTime s inside, up to her max
  if (w.pocket && w.phase === 'play' && w.feathers < w.maxFeathers) {
    w.rekindleT = (w.rekindleT || 0) + dt;
    if (w.rekindleT >= MT.rekindleTime - 1e-9) {
      w.rekindleT = 0; w.feathers += 1;
      w.events.push({ type: 'rekindle', feathers: w.feathers, id: w.pocket.id });
    }
  } else w.rekindleT = 0;
}

function relight(w, t, quiet = false) {
  t.relit = true;
  t.relitAt = quiet ? -Infinity : w.time; // render: the crumble / flicker / pool reveal runs from here
  const f = miniTowerFoot(t);
  // checkpoint at the spawn anchor (to the right of the foot)
  w.level.spawn = { x: f.x + 36 / TILE_PX, y: f.y - TUNING.footEps };
  w.level.checkpoints = w.level.checkpoints || [];
  if (!w.level.checkpoints.some((k) => k.mini === t.id)) w.level.checkpoints.push({ x: w.level.spawn.x, y: w.level.spawn.y, mini: t.id });
  // warm pool: a lamp (the 54 px hide rule counts it; inside the pocket watchers ignore her anyway)
  if (!w.level.lamps.some((l) => l.mini === t.id)) w.level.lamps.push({ x: f.x, y: f.y - 0.2, kind: 'warm', mini: t.id });
  t.reveal = { x: f.x * TILE_PX, y: f.y * TILE_PX, r: MT.revealRadius };
  w.relitTowers = w.relitTowers || [];
  if (!w.relitTowers.includes(t.id)) w.relitTowers.push(t.id);
  if (quiet) return;
  w.events.push({ type: 'mini-relight', id: t.id, reveal: t.reveal });
  if (w.earn) w.earn(SHARDS.tower, 'tower', f.x, f.y - 2);
  if (w.startMoonrise) w.startMoonrise(t.id); // round 3: she takes the night back (moonrise.js)
}

/** After a room reset (the level rebuilt from its def): towers she relit stay relit, quietly
 *  (no animation), and the last one is still her checkpoint. */
export function keepRelit(w) {
  for (const id of w.relitTowers || []) {
    const t = (w.level.miniTowers || []).find((m) => m.id === id);
    if (t && !t.relit) relight(w, t, true);
  }
}

/** Glimmer Glimmers (motes, 'm') out of her line of sight within SIGHT.range: { id, kind, box, pip, d }. */
export function glimmerCues(level, x, cy, doorsOpen = false) {
  const out = [];
  for (const it of level.items || []) {
    if (it.t !== 'm') continue;
    const d = Math.hypot(it.x - x, it.y - cy);
    if (d > SIGHT.range || (!it.cover && lineOfSight(level, x, cy, it.x, it.y, doorsOpen))) continue; // behind a banner (level.js): hidden whatever the line of sight
    out.push({ id: it.id, kind: 'glimmer', cover: !!it.cover, box: { x: it.x - 0.5, y: it.y - 0.5, w: 1, h: 1 }, pip: { x: it.x, y: it.y }, d });
  }
  return out;
}

/** Warm-light buff (STYLE-GUIDE v3.3: Rekindle + Glimmer Sight). On in a relit tower's pocket
 *  (w.pocket) or when forced (?warm=1: w.warmForced). Glimmer Sight: w.glimmerAll lists every
 *  out-of-sight Glimmer and yankable set piece in range, nearest first (ties by id); the renderer
 *  draws the first MINI_TOWER.glimmerMax (8) of them that are hidden on screen (kit/draw.js). The
 *  camera never reaches the sim. w.glimmer is its nearest 8 (probe, tests); off: both null.
 *  Rekindle runs in stepMiniTowers. */
export function warmLightBuff(w) {
  w.warmBuff = !!(w.pocket || w.warmForced);
  if (!w.warmBuff) { w.glimmer = null; w.glimmerAll = null; return; }
  const cy = w.center ? w.center() : w.y - 0.5;
  const all = [...sightCues(w.level, w.x, cy, w.doorsOpen, Infinity).map((c) => ({ kind: 'yank', ...c })), ...glimmerCues(w.level, w.x, cy, w.doorsOpen)];
  all.sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1));
  w.glimmerAll = all;
  w.glimmer = all.slice(0, MT.glimmerMax);
}

/** Orbs bounce off a relit pocket's edge: a body { x, y, vx, vy, r? } inside any pocket is put back
 *  on the edge and its velocity reflected about the edge normal. Returns true if it bounced. */
export function pocketBounce(orb, towers) {
  for (const t of towers || []) {
    if (!t.relit) continue;
    const p = miniTowerPool(t);
    const R = p.r + (orb.r || 0);
    const dx = orb.x - p.x; const dy = orb.y - p.y; const d = Math.hypot(dx, dy);
    if (d >= R || orb.y > p.y + 0.25) continue;
    const nx = d > 1e-9 ? dx / d : 0; const ny = d > 1e-9 ? dy / d : -1;
    orb.x = p.x + nx * R; orb.y = p.y + ny * R;
    const vn = orb.vx * nx + orb.vy * ny;
    if (vn < 0) { orb.vx -= 2 * vn * nx; orb.vy -= 2 * vn * ny; }
    return true;
  }
  return false;
}
