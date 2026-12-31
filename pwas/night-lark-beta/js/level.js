// Level grid: parsing and tile queries (v1 semantics, in tile units).
//
// Ledge materials (Superdooperman, Oct 28, 2026):
//   STONE (thick masonry) '#' lit, 's' in shadow (a hide spot): fully solid. The body is blocked
//     on every side and pushed back out the same frame if it ever overlaps. Blocks sight and the line.
//   WOOD (thin beams, rafters, awnings) '=' lit, '~' in shadow: ONE-WAY. She lands on it only when
//     falling onto it from above; from below or the side she passes through; DOWN + A drops her
//     through. Wood never blocks sight or the line.
//   GRATING (Superdooperman, Nov 9 2026; the climb platforms) 'g': iron grating. ONE-WAY for the body and
//     DOWN + A exactly like wood, and see-through (its gaps), so it never blocks sight or the line.
//     Stone slabs are the ground floor's and are never one-way, however thin.
//   RUBBLE 'r' (set pieces, Nov 9 2026): a fallen gargoyle's wreck, written at runtime only
//     (js/setpiece.js). Stone for every rule (body, sight, the line, standable); drawn by the set piece.
//   BOARDS 'w' (rotten boards) and SKYLIGHT GLASS 'W' (round 4): solid to the body and to sight, and she can
//     stand on them, but her line slips through the gaps (los.js lineClear) and a zip smashes them (zip.js).
//     No kit latch ever sits on one (anchors.js), and no room needs one broken to be finished.
// Other tiles: 'b' blue hiding stone (full block), 'D' door (full block until the key), 'L' lamp,
//   'a' ring, 'P' spawn, 'n' note, 'k' key, 'm' mote, '*' spark, 'E' exit, '.' empty.
import { TUNING } from './config.js';
import { archAnchors, thinLatches } from './anchors.js';

export const isStone = (ch) => ch === '#' || ch === 's' || ch === 'r';
export const isWood = (ch) => ch === '=' || ch === '~';
export const isGrating = (ch) => ch === 'g';
/** The materials the body passes from below and from the side, and can drop through. */
export const isOneWay = (ch) => isWood(ch) || isGrating(ch);
/** Only a zip breaks these (zip.js). */
export const isBoard = (ch) => ch === 'w' || ch === 'W';
export const isShadow = (ch) => ch === 's' || ch === '~';
export const isGround = (ch) => isStone(ch) || isOneWay(ch) || isBoard(ch);

export function blankRows(cols, rows) {
  return Array.from({ length: rows }, () => '.'.repeat(cols));
}
export function fillRect(rows, r0, r1, c0, c1, ch) {
  for (let r = r0; r <= r1; r++) {
    const a = rows[r].split('');
    for (let c = c0; c <= c1; c++) a[c] = ch;
    rows[r] = a.join('');
  }
}
export function putTile(rows, r, c, ch) {
  const a = rows[r].split('');
  a[c] = ch;
  rows[r] = a.join('');
}

/** Map a v1 level's ground to v2 materials. v1 had one ground type ('#', or 's' in shadow)
 *  whose sides and bottom you could pass through. Rule: a ground tile that is part of a vertical
 *  run 2+ tiles thick is masonry (stone); a run exactly 1 tile thick (a floating ledge with air
 *  under it) is a wooden beam (one-way), so v1's jump-through ledges keep their feel.
 *  Shadow is kept: 's' -> stone in shadow or '~' wood in shadow. */
export function mapV1Rows(rows) {
  const grid = rows.map((r) => r.split(''));
  const nR = grid.length;
  const ground = (r, c) => r >= 0 && r < nR && (grid[r][c] === '#' || grid[r][c] === 's');
  const out = rows.map((r) => r.split(''));
  for (let c = 0; c < grid[0].length; c++) {
    for (let r = 0; r < nR; r++) {
      if (!ground(r, c)) continue;
      let r1 = r;
      while (ground(r1 + 1, c)) r1++;
      if (r1 === r) out[r][c] = grid[r][c] === 's' ? '~' : '=';
      r = r1;
    }
  }
  return out.map((a) => a.join(''));
}

/** A spotter drone (enemies.js) is a searchlight on a track: { amp, period, phase? } tiles and s. */
const droneFields = (s) => ({ role: 'drone', half0: s.half ?? TUNING.searchlightHalf, lockT: 0, zapCd: 0, ox: 0, vy: 0,
  track: { x: s.c + 0.5, amp: s.track?.amp ?? 0, period: s.track?.period ?? 8, phase: s.track?.phase ?? 0 } });

const ITEM_TILES = new Set(['n', 'k', 'm', '*', 'E']);

/** Build a runtime level from a definition { name, rows, guards, notes, prompts, autoExit,
 *  anchors, props, covers }. def.covers: 'c:r' cells of Glimmers behind a painted banner
 *  (kit/dress.js hideGlimmers): the item gets cover: true, which only the renderer and the
 *  Glimmer Sight cue read. It is never a tile: pickup, sight and collision are unchanged. def.anchors (or opts.anchors, which wins): 'rings' (default, the old
 *  floating 'a' rings only), 'arch' (kit rooms: ledge corners/edges + prop grips, derived
 *  from the assembled map, see anchors.js) or 'mixed' (both). Every grapple point, whatever
 *  its kind, lives in level.rings so sim, targeting, render and the validator share one list. */
export function parseLevel(def, opts = {}) {
  const rows = def.rows.slice();
  const nRows = rows.length;
  const nCols = rows[0].length;
  for (const r of rows) if (r.length !== nCols) throw new Error(`${def.name}: ragged row`);
  const rings = [];
  const lamps = [];
  const items = [];
  let spawn = { x: 3.5, y: 8 - TUNING.footEps };
  let noteIdx = 0;
  for (let r = 0; r < nRows; r++) {
    for (let c = 0; c < nCols; c++) {
      const ch = rows[r][c];
      const x = c + 0.5;
      const y = r + 0.5;
      if (ch === 'a') rings.push({ x, y, id: `${c}:${r}` });
      else if (ch === 'L') lamps.push({ x, y, kind: def.lampKind || 'company', lamp: true });
      else if (ch === 'P') spawn = { x, y: r + 1 - TUNING.footEps };
      else if (ITEM_TILES.has(ch)) {
        items.push({ t: ch, x, y, id: `${def.name}:${ch}:${c}:${r}`,
          text: ch === 'n' ? (def.notes || [])[noteIdx++] : undefined });
        if (ch === 'm' && def.covers && def.covers.includes(`${c}:${r}`)) items[items.length - 1].cover = true;
      }
    }
  }
  // speed stays in v1 px/s, as every def writes it; stealth converts it with v1px() (exact, / 16)
  const guards = (def.guards || []).map((g) => ({
    kind: 'guard', x: g.c + 0.5, dir: g.dir, c0: g.c0, c1: g.c1, speed: g.speed, floorY: g.floor, sees: false, ...(g.role ? { role: g.role } : {}),
    state: 'patrol', t: 0, flipT: 0, searchX: null,
  }));
  // M2: searchlights sweep base ± amp (radians, 0 = right, +PI/2 = down) every period seconds.
  const searchlights = (def.searchlights || []).map((s) => ({
    kind: 'searchlight', x: s.c + 0.5, y: s.r + 0.5, base: s.base, amp: s.amp,
    period: s.period ?? TUNING.searchlightPeriod, phase: s.phase ?? 0,
    range: s.range ?? TUNING.searchlightRange, half: s.half ?? TUNING.searchlightHalf,
    angle: s.base, sweepT: 0, sees: false, state: 'sweep', t: 0, aim: null,
    size: s.size === 'big' ? 'big' : 'small',
    ...(s.role === 'drone' ? droneFields(s) : {}),
  }));
  const anchorMode = opts.anchors || def.anchors || 'rings';
  const level = { name: def.name, cols: nCols, rows: nRows, grid: rows, rings, lamps, items, spawn, guards, searchlights,
    prompts: (def.prompts || []).map((p) => ({ ...p, shown: false, done: false })), autoExit: !!def.autoExit,
    checkpoints: (def.checkpoints || []).map((k) => ({ ...k })),
    props: (def.props || []).map((p) => ({ ...p })), anchorMode, facade: def.facade || null, pieces: def.pieces || null,
    miniTowers: (def.miniTowers || []).map((t) => ({ ...t })),
    moonMast: def.moonMast || null, skylineRelit: def.skylineRelit ?? 0,
    offRoom: offRoomRule(def.offRoom), flow: def.flow || null, forceTower: !!def.forceTower, zone: def.zone || null, hub: !!def.hub, story: def.story || null }; // flow 'up': the vertical section (camera anchor)
  for (const r of rings) r.kind = 'ring';
  if (anchorMode === 'arch' || anchorMode === 'mixed') rings.push(...archAnchors(level, level.props));
  // nl-lark r5 B/C: a generated room's latches (config.js LATCH): no kit latches in the sky band,
  // the rest thinned to one every `gap` tiles. Template rings are never touched.
  if (def.latch && rings.length) { const kept = thinLatches(rings, def.latch); rings.length = 0; rings.push(...kept); }
  return level;
}

/** The off-room rule (feel pass 1, G; audit I9): what the rows above and below the room are,
 *  per room, { above, below } each 'air' or 'stone'. Physics (tileAt) and render (render.js,
 *  which draws through tileAt) read the same rule. Default: open air both ways, which is the
 *  physics every room has always had. */
export function offRoomRule(o) {
  const pick = (v) => (v === 'stone' ? 'stone' : 'air');
  return Object.freeze({ above: pick(o?.above), below: pick(o?.below) });
}
const OFF_AIR = offRoomRule();

/** v1 Me(): above/below the room is open air (level.offRoom can make either side stone),
 *  left/right of it is solid stone. */
export function tileAt(level, c, r) {
  if (r < 0) return (level.offRoom || OFF_AIR).above === 'stone' ? '#' : '.';
  if (r >= level.rows) return (level.offRoom || OFF_AIR).below === 'stone' ? '#' : '.';
  if (c < 0 || c >= level.cols) return '#';
  return level.grid[r][c] ?? '.';
}

/** Tiles that fully block the body: stone, blue stone and closed doors. (v1 yt blocked only
 *  'b' and doors; v1 ground was passable from the side and below, see mapV1Rows.) */
export function isBlockingTile(ch, doorsOpen) {
  return isStone(ch) || isBoard(ch) || ch === 'b' || (ch === 'D' && !doorsOpen);
}
/** Tiles that block sight and the line (v1 Ye). Wood is thin and does not. Today the same set
 *  as isBlockingTile; the name is kept apart because sight and the body may diverge later. */
export const isOpaqueTile = isBlockingTile;
/** Every tile the body must never end up inside (used by push-out). Wood is allowed. */
export const isSolidTile = isBlockingTile;

/** v1 qe(): a ground tile whose top is open (you can stand on it). */
export function isStandable(level, c, r, doorsOpen) {
  const ch = tileAt(level, c, r);
  if (!isGround(ch)) return false;
  if (r === 0) return true;
  const up = tileAt(level, c, r - 1);
  if (isOneWay(ch) && isOneWay(up)) return false; // only the top of a one-way stack
  return !isBlockingTile(up, doorsOpen);
}
