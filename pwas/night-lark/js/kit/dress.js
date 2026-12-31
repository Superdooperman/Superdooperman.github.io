// Dress a generated tile room with the harbor kit: facade blocks behind stone, railings
// and statues as extra grapple points on uncovered ledges, hanging lanterns at L tiles.
// Does not rewrite collision tiles (the validator path stays). Anchors become 'mixed' so
// uncovered ledges are grappleable (ARCH).
import { createRng, hashSeed } from '../gen/rng.js';
import { TOWER, dressFacade } from './facade.js';
import { parseLevel, isBlockingTile, isStandable } from '../level.js';
import { lineClear } from '../los.js';
import { TUNING, LATCH } from '../config.js';

const RAIL = ['railing-a', 'railing-b'];
const DECO = ['statue', 'flagpole-short', 'banner-deco', 'gargoyle', 'small-hook'];

/** True if the tile at (c,r) is a solid with open air above (an uncovered ledge). */
function ledgeTop(rows, c, r) {
  const ch = rows[r]?.[c];
  if (!(ch === '#' || ch === 's' || ch === '=' || ch === '~')) return false;
  if (r === 0) return true;
  const up = rows[r - 1]?.[c];
  return !up || up === '.' || up === 'a' || up === 'm' || up === 'L' || up === 'E' || up === 'P';
}

export function dressGenerated(def, seed = 1, { keepAnchors = false } = {}) {
  if (!def || def.facade) return def;
  const rows = def.rows;
  const cols = rows[0].length;
  const nR = rows.length;
  const rng = createRng(hashSeed(seed, def.gen?.floor || 0, def.gen?.index || 0, 'dress'));
  // facade: cover the room in TOWER-sized blocks, art only
  const bc = Math.ceil(cols / TOWER.blockW);
  const br = Math.ceil(nR / TOWER.blockH);
  const blocks = [];
  for (let r = 0; r < br; r++) for (let c = 0; c < bc; c++) {
    const type = (c === 0 || c === bc - 1) ? 'corner' : rng.chance(0.7) ? 'plain-wall' : rng.pick(['window-narrow', 'window-large', 'broken-wall', 'banner-wall', 'recessed-wall']);
    blocks.push({ type, bc: c, br: r, c: c * TOWER.blockW, r: r * TOWER.blockH, w: TOWER.blockW, h: TOWER.blockH });
  }
  def.facade = dressFacade(blocks, hashSeed(seed, 'facade'));
  def.pieces = def.pieces || [];
  def.props = def.props ? def.props.slice() : [];
  // railings along uncovered stone ledges; statues / hooks as extra grips
  for (let r = 0; r < nR; r++) for (let c = 0; c < cols; c++) {
    if (!ledgeTop(rows, c, r)) continue;
    if (c > 1 && c < cols - 2 && rng.chance(0.45)) def.props.push({ type: rng.pick(RAIL), c, r: r - 1, deco: rng.chance(0.4) });
    if (rng.chance(0.12) && r >= 2) def.props.push({ type: rng.pick(DECO), c, r: r - 2, flip: c > cols / 2 });
  }
  if (!keepAnchors) def.anchors = def.anchors || 'mixed';
  if (def.latch) coverLatches(def);
  return def;
}

/** After the thinning (config LATCH): a standing spot that had a latch in reach at LATCH.coverGap
 *  spacing and has none now gets one back, the one that serves the most such spots first. Writes
 *  def.latch.cover (ids, read by thinLatches). Deterministic, no rng. */
export function coverLatches(def) {
  const L = parseLevel(def);
  const wide = parseLevel({ ...def, latch: { ...def.latch, gap: LATCH.coverGap } }).rings;
  const reach = (a, s) => Math.hypot(a.x - s.x, a.y - s.y) <= TUNING.lineRange && lineClear(L, s.x, s.y, a.x, a.y, false);
  let bare = [];
  for (let r = 1; r < L.rows; r++) for (let c = 0; c < L.cols; c++) {
    if (!isStandable(L, c, r, false)) continue;
    const s = { x: c + 0.5, y: r - TUNING.standHeight / 2 };
    if (!L.rings.some((a) => reach(a, s))) bare.push(s);
  }
  const kept = L.rings.slice(); const cover = [];
  while (bare.length) {
    let best = null; let bn = 0;
    for (const a of wide) {
      if (kept.some((k) => Math.hypot(k.x - a.x, k.y - a.y) < LATCH.coverGap)) continue;
      const n = bare.filter((s) => reach(a, s)).length;
      if (n > bn) { bn = n; best = a; }
    }
    if (!best) break;
    kept.push(best); cover.push(best.id); bare = bare.filter((s) => !reach(best, s));
  }
  if (cover.length) def.latch.cover = cover;
}

/** Hidden Glimmers (Glimmer Sight needs something to find): per night, HIDDEN_PER_NIGHT tower rooms
 *  hang one banner over one of their Glimmers (def.covers, level.js). Art only: no tile, item, ring
 *  or path changes, and no rng stream is drawn from. Rooms are picked by a hash of seed + room,
 *  among dressed rooms (a facade to hang it on) other than the tower's first. The Glimmer: one
 *  whose banner cells are open air with no grip in them, beside a wall if it can be, nearest the
 *  validator's path, ties by hash. */
export const HIDDEN_PER_NIGHT = 5; // of 17 rooms played: about 1 in 3.4
export function hideGlimmers(rooms, seed) {
  const picked = rooms.slice(1).filter((d) => d.facade && coverSpot(d, seed))
    .sort((a, b) => hashSeed(seed, 'cover', a.gen.floor, a.gen.index) - hashSeed(seed, 'cover', b.gen.floor, b.gen.index))
    .slice(0, HIDDEN_PER_NIGHT);
  for (const d of picked) d.covers = [coverSpot(d, seed)];
}
function coverSpot(def, seed) {
  const rows = def.rows; const at = (c, r) => (rows[r] || '')[c];
  const grips = parseLevel(def).rings; // template rings and the kit's own grips: never papered over
  const path = (def.gen.path || []).map((s) => s.toAt || s.at).filter(Boolean);
  let best = null;
  for (let r = 1; r < rows.length - 1; r++) for (let c = 0; c < rows[0].length; c++) {
    if (at(c, r) !== 'm' || at(c, r - 1) !== '.' || at(c, r + 1) !== '.') continue;
    if (grips.some((g) => Math.abs(g.x - c - 0.5) < 1 && Math.abs(g.y - r - 0.5) < 2)) continue;
    const wall = [1, 2].some((k) => [c - k, c + k].some((x) => x < 0 || x >= rows[0].length || isBlockingTile(at(x, r), false))) ? 0 : 1;
    const near = path.reduce((m, p) => Math.min(m, Math.hypot(p.c - c, p.g - 1 - r)), 99);
    const key = [wall, near, hashSeed(seed, c, r)];
    if (!best || (key[0] - best.key[0] || key[1] - best.key[1] || key[2] - best.key[2]) < 0) best = { key, id: `${c}:${r}` };
  }
  return best && best.id;
}

/** Place a few mini-towers on uncovered ledges of a room (seeded). */
export function placeMiniTowers(def, rng, n = 1) {
  const rows = def.rows;
  const cols = rows[0].length;
  const spots = [];
  for (let r = 4; r < rows.length - 2; r++) for (let c = 3; c < cols - 4; c++) {
    if ([0, 1, 2].every((k) => ledgeTop(rows, c + k, r) && rows[r - 1][c + k] === '.')) spots.push({ c, r }); // all three tiles of its foot
  }
  const shuffled = rng.shuffle(spots);
  def.miniTowers = def.miniTowers || [];
  for (let i = 0; i < n && shuffled.length; i++) {
    const s = shuffled.pop();
    def.miniTowers.push({ id: `mt-${def.gen?.floor || 0}-${def.gen?.index || 0}-${i}`, c: s.c, r: s.r - 1, stack: rng.chance(0.5) ? 'tall' : 'low', relit: false }); // r is the row she stands in (mini-tower.js: the foot is at r + 1), the ledge is the row under it
  }
  return def;
}
