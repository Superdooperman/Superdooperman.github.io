// Round 3: the per-room grapple lane metric. "Can she actually use the line here?" as a number.
//
// A LANE from a standing spot is a grapple point she can fire at from there AND hang from:
//   reach   within the line's range, further than ARCH.minDist, at least LANE.rise above her centre,
//           or (from a high ledge) no lower than LANE.outDrop with LANE.outAir tiles of open air
//           under it: a swing OUT. The top ledges have no points overhead on purpose (r5 B);
//   line    a clear line for the rope (los.js lineClear: thin mid-floors never block it);
//   swing   under the point, her body fits at LANE.hang tiles of rope straight down and
//           LANE.sway tiles to at least one side (stone blocks it; wood and grating are one-way).
// roomLanes(level) walks every standable spot with head room:
//   coverage   share of spots with at least one lane
//   strong     share with a lane that lifts her LANE.strongRise tiles or more
//   blocked    of the points in reach by distance and height, the share stone hides from her
//   hall       coverage of the floors under the top band (rows past LANE.skyRows): the tight part.
//              Entry and exit ledges sit in the band, where hooks are left out on purpose.
//   floors     { row: { spots, coverage } } the same per walking row (so one bad hall cannot hide)
// Pure geometry: no sim, no rng. test/lanes.test.mjs holds every room of the game to LANE.min.
import { TUNING as T, ARCH } from './config.js';
import { isStandable, isGround, tileAt } from './level.js';
import { bodyBlocked } from './physics.js';
import { lineClear } from './los.js';

export const LANE = Object.freeze({
  rise: 1, strongRise: 3, hang: 2.25, sway: 1.5, outDrop: 1.5, outAir: 4, skyRows: 4,
  minFloor: 4, // a walking row narrower than this many spots is a step, not a floor
  min: Object.freeze({ hall: 0.8, strong: 0.4, floor: 0.6 }), // every room of the game holds these
});

/** Can she hang and sway under this point? Stone only: one-way floors never stop a swing. */
export function swingClear(level, a) {
  const feet = a.y + LANE.hang + T.standHeight / 2;
  const fits = (x) => !bodyBlocked(level, x, feet, T.standHeight, false);
  if (!fits(a.x)) return false;
  return [-1, 1].some((d) => [0.5, 1].every((k) => fits(a.x + d * LANE.sway * k)));
}

/** Open air under a point: no ground of any kind within LANE.outAir tiles. */
function overAir(level, a) {
  const c = Math.floor(a.x);
  for (let r = Math.floor(a.y) + 1; r <= Math.floor(a.y) + LANE.outAir; r++) if (r >= level.rows || isGround(tileAt(level, c, r))) return false;
  return true;
}
const height = (level, a, cy) => a.y <= cy - LANE.rise || (a.y <= cy + LANE.outDrop && overAir(level, a));

/** Every lane from (x, cy): the grapple points she can fire at and swing from. */
export function lanesFrom(level, x, cy, points = null) {
  const pts = points || level.rings.filter((a) => swingClear(level, a));
  return pts.filter((a) => {
    const d = Math.hypot(a.x - x, a.y - cy);
    return d <= T.lineRange && d >= ARCH.minDist && height(level, a, cy) && lineClear(level, x, cy, a.x, a.y, false);
  });
}

/** The metric for one parsed level (level.js parseLevel). */
export function roomLanes(level) {
  const points = level.rings.filter((a) => swingClear(level, a));
  const floors = {};
  let spots = 0; let covered = 0; let strong = 0; let near = 0; let hidden = 0;
  for (let r = 1; r < level.rows; r++) for (let c = 0; c < level.cols; c++) {
    if (!isStandable(level, c, r, false)) continue;
    const x = c + 0.5; const feet = r - T.footEps;
    if (bodyBlocked(level, x, feet, T.standHeight, false)) continue;
    const cy = feet - T.standHeight / 2;
    for (const a of level.rings) {
      if (Math.hypot(a.x - x, a.y - cy) > T.lineRange || !height(level, a, cy)) continue;
      near++; if (!lineClear(level, x, cy, a.x, a.y, false)) hidden++;
    }
    const L = lanesFrom(level, x, cy, points);
    const f = floors[r] || (floors[r] = { spots: 0, covered: 0 });
    spots++; f.spots++;
    if (L.length) { covered++; f.covered++; }
    if (L.some((a) => a.y <= cy - LANE.strongRise)) strong++;
  }
  let hs = 0; let hc = 0;
  for (const [r, f] of Object.entries(floors)) { f.coverage = f.covered / f.spots; if (+r > LANE.skyRows) { hs += f.spots; hc += f.covered; } }
  return { spots, points: points.length, coverage: spots ? covered / spots : 1, hall: hs ? hc / hs : 1, strong: spots ? strong / spots : 1, blocked: near ? hidden / near : 0, floors };
}

/** The worst real floor of a metric (LANE.minFloor spots or more, under the top band, and never the
 *  room's highest floor: a roof deck or a tower top has nothing above it to hook): { row, spots, coverage } or null. */
export function worstFloor(m) {
  const top = Math.min(...Object.keys(m.floors).map(Number));
  const list = Object.entries(m.floors).filter(([r, f]) => +r > LANE.skyRows && +r !== top && f.spots >= LANE.minFloor).map(([row, f]) => ({ row: +row, spots: f.spots, coverage: f.coverage }));
  return list.sort((a, b) => a.coverage - b.coverage || b.spots - a.spots)[0] || null;
}
