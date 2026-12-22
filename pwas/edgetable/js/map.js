/* EdgeTable shared map model: tile maps, editor, presets, range ruler, fog, tokens, image chunks.
 * © 2026 Superdooperman. Pure functions only (no DOM), shared by the app, the tests and (in spirit)
 * the relay, which keeps its own copy of the permission / visibility rules.
 *
 * Tile map JSON (schemaVersion 1):
 *   { schemaVersion: 1, kind: 'edgetable-map', id, name, cols, rows, tiles, updatedAt }
 *   tiles = string of cols*rows single-character codes, row-major (row 0 first). See TILES. */

export const MAP_SCHEMA_VERSION = 1;
export const MAP_KIND = 'edgetable-map';
export const METERS_PER_SQUARE = 2;
export const GRID_SIZES = [[16, 12], [20, 14], [24, 16]];
export const MAX_COLS = 40;
export const MAX_ROWS = 40;
export const MAX_TOKENS = 80;
export const IMAGE_CHUNK_CHARS = 48 * 1024; // keeps every chunk message well under the relay's 64 KB cap

/** Tile palette. `code` is the single character stored in the tiles string. */
export const TILES = [
  { code: '.', id: 'floor', label: 'Floor' },
  { code: 's', id: 'street', label: 'Street / Asphalt' },
  { code: '#', id: 'wall', label: 'Wall (Full Cover)', cover: 'full' },
  { code: 'b', id: 'barricade', label: 'Barricade (Half Cover)', cover: 'half' },
  { code: 'd', id: 'door', label: 'Door / Airlock' },
  { code: '~', id: 'hazard', label: 'Hazard / Water' },
  { code: 'c', id: 'crate', label: 'Terminal / Crate', cover: 'half' },
  { code: 'n', id: 'neon', label: 'Neon Accent' },
];
export const EMPTY_TILE = '-';
export const ERASE = { code: EMPTY_TILE, id: 'erase', label: 'Erase' };
export const TILE_CODES = new Set([EMPTY_TILE, ...TILES.map((t) => t.code)]);
export const tileByCode = (code) => TILES.find((t) => t.code === code) || null;

/** Range bands. Names are generic; the distances are EdgeTable's own simple defaults (editable by the GM). */
export const BAND_NAMES = ['Point Blank', 'Close', 'Medium', 'Long', 'Extreme'];
export const DEFAULT_BANDS = [2, 10, 30, 60, 120]; // upper limit in meters for each band

export const TOKEN_KINDS = ['pc', 'npc', 'enemy', 'mook', 'prop'];
export const ROLE_ICONS = ['solo', 'netrunner', 'techie', 'medtech', 'fixer', 'nomad', 'rocker', 'corp', 'mook', 'drone'];
export const RING_COLORS = ['#18f0ff', '#ff2bd6', '#ffe14d', '#3dffa8', '#ff9a3d', '#ff4d6d', '#9d7bff', '#e8edff'];

const int = (v, d = 0) => { const x = Number(v); return Number.isFinite(x) ? Math.trunc(x) : d; };
const fnum = (v, d = 0) => { const x = Number(v); return Number.isFinite(x) ? x : d; };
const str = (v, max = 200) => String(v ?? '').slice(0, max);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
let idSeq = 0;
export const mapUid = (p = 'map') => `${p}-${Date.now().toString(36)}${(idSeq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/* ------------------------------------------------------------------ tile maps */

export function emptyMap(cols = 20, rows = 14, name = 'Untitled map', fill = '.') {
  const c = clamp(int(cols, 20), 1, MAX_COLS);
  const r = clamp(int(rows, 14), 1, MAX_ROWS);
  return { schemaVersion: MAP_SCHEMA_VERSION, kind: MAP_KIND, id: mapUid(), name: str(name, 80) || 'Untitled map', cols: c, rows: r, tiles: (TILE_CODES.has(fill) ? fill : '.').repeat(c * r), updatedAt: 0 };
}

/** Strict validation for imports. Returns { ok, errors, map } (map normalized when ok). */
export function validateMap(m) {
  const errors = [];
  if (!m || typeof m !== 'object' || Array.isArray(m)) return { ok: false, errors: ['Map must be a JSON object'], map: null };
  const v = Number(m.schemaVersion);
  if (!v) errors.push('missing schemaVersion');
  else if (v > MAP_SCHEMA_VERSION) errors.push(`schemaVersion ${v} is newer than this app supports`);
  if (m.kind != null && m.kind !== MAP_KIND) errors.push(`kind must be "${MAP_KIND}"`);
  const cols = Number(m.cols);
  const rows = Number(m.rows);
  if (!Number.isInteger(cols) || cols < 1 || cols > MAX_COLS) errors.push(`cols must be an integer 1-${MAX_COLS}`);
  if (!Number.isInteger(rows) || rows < 1 || rows > MAX_ROWS) errors.push(`rows must be an integer 1-${MAX_ROWS}`);
  let tiles = m.tiles;
  if (Array.isArray(tiles)) tiles = tiles.map((t) => (Array.isArray(t) ? t.join('') : String(t))).join('');
  if (typeof tiles !== 'string') errors.push('tiles must be a string (or array of row strings)');
  else {
    if (!errors.length && tiles.length !== cols * rows) errors.push(`tiles has ${tiles.length} cells, expected ${cols * rows}`);
    const bad = [...new Set([...tiles].filter((ch) => !TILE_CODES.has(ch)))];
    if (bad.length) errors.push(`unknown tile codes: ${bad.slice(0, 5).map((b) => JSON.stringify(b)).join(', ')}`);
  }
  if (errors.length) return { ok: false, errors, map: null };
  return { ok: true, errors, map: { schemaVersion: MAP_SCHEMA_VERSION, kind: MAP_KIND, id: str(m.id, 80) || mapUid(), name: str(m.name, 80) || 'Untitled map', cols, rows, tiles, updatedAt: int(m.updatedAt) } };
}

/** Lenient normalization for wire data: repairs what it can, returns null for hopeless input. */
export function normalizeMap(m) {
  if (!m || typeof m !== 'object') return null;
  const cols = clamp(int(m.cols, 0), 0, MAX_COLS);
  const rows = clamp(int(m.rows, 0), 0, MAX_ROWS);
  if (!cols || !rows) return null;
  let tiles = Array.isArray(m.tiles) ? m.tiles.map((t) => (Array.isArray(t) ? t.join('') : String(t))).join('') : String(m.tiles ?? '');
  tiles = [...tiles.slice(0, cols * rows)].map((ch) => (TILE_CODES.has(ch) ? ch : EMPTY_TILE)).join('').padEnd(cols * rows, EMPTY_TILE);
  return { schemaVersion: MAP_SCHEMA_VERSION, kind: MAP_KIND, id: str(m.id, 80) || mapUid(), name: str(m.name, 80) || 'Untitled map', cols, rows, tiles, updatedAt: int(m.updatedAt) };
}

export function exportMapJSON(map) {
  const m = normalizeMap(map);
  if (!m) throw new Error('Nothing to export');
  const rowsArr = [];
  for (let r = 0; r < m.rows; r++) rowsArr.push(m.tiles.slice(r * m.cols, (r + 1) * m.cols));
  return JSON.stringify({ ...m, exportedAt: new Date().toISOString(), tiles: m.tiles, legend: Object.fromEntries([...TILES, ERASE].map((t) => [t.code, t.label])), preview: rowsArr }, null, 2);
}

export function parseMapJSON(text) {
  let d;
  try { d = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { throw new Error('Map file is not valid JSON'); }
  const v = validateMap(d);
  if (!v.ok) throw new Error(`Invalid map: ${v.errors.join('; ')}`);
  return v.map;
}

export const cellIndex = (map, x, y) => y * map.cols + x;
export function inBounds(map, x, y) { return !!map && x >= 0 && y >= 0 && x < map.cols && y < map.rows && Number.isInteger(x) && Number.isInteger(y); }
export function getTile(map, x, y) { return inBounds(map, x, y) ? map.tiles[cellIndex(map, x, y)] : null; }
export function setTile(map, x, y, code) {
  if (!inBounds(map, x, y) || !TILE_CODES.has(code)) return false;
  const i = cellIndex(map, x, y);
  if (map.tiles[i] === code) return false;
  map.tiles = map.tiles.slice(0, i) + code + map.tiles.slice(i + 1);
  return true;
}
/** Apply a compact diff [[index, code], ...]. Returns number of changed cells. */
export function applyTileDiff(map, diff) {
  if (!map || !Array.isArray(diff)) return 0;
  const arr = [...map.tiles];
  let n = 0;
  for (const p of diff.slice(0, map.cols * map.rows)) {
    if (!Array.isArray(p)) continue;
    const i = int(p[0], -1);
    const code = String(p[1] ?? '');
    if (i < 0 || i >= arr.length || !TILE_CODES.has(code) || arr[i] === code) continue;
    arr[i] = code; n++;
  }
  if (n) map.tiles = arr.join('');
  return n;
}

/** Resize keeping existing tiles anchored top-left; new cells get `fill`. */
export function resizeMap(map, cols, rows, fill = '.') {
  const m = normalizeMap(map) || emptyMap(cols, rows);
  const c = clamp(int(cols, m.cols), 1, MAX_COLS);
  const r = clamp(int(rows, m.rows), 1, MAX_ROWS);
  let tiles = '';
  for (let y = 0; y < r; y++) for (let x = 0; x < c; x++) tiles += (x < m.cols && y < m.rows) ? m.tiles[y * m.cols + x] : fill;
  return { ...m, cols: c, rows: r, tiles };
}

/* ------------------------------------------------------------------ editor (paint + multi-step undo) */

export function createEditor(map, { maxUndo = 100 } = {}) {
  return { map: normalizeMap(map) || emptyMap(), undo: [], stroke: null, maxUndo };
}
export function beginStroke(ed) { ed.stroke = { before: ed.map.tiles, cols: ed.map.cols, rows: ed.map.rows, diff: new Map() }; }
/** Paint one cell. Returns [index, code] when something changed (for live diffs), else null. */
export function paintCell(ed, x, y, code) {
  const auto = !ed.stroke;
  if (auto) beginStroke(ed);
  const changed = setTile(ed.map, x, y, code);
  let out = null;
  if (changed) { const i = cellIndex(ed.map, x, y); ed.stroke.diff.set(i, code); out = [i, code]; }
  if (auto) endStroke(ed);
  return out;
}
export function endStroke(ed) {
  const s = ed.stroke;
  ed.stroke = null;
  if (!s || s.before === ed.map.tiles) return false;
  pushUndo(ed, { tiles: s.before, cols: s.cols, rows: s.rows });
  return true;
}
function pushUndo(ed, snap) { ed.undo.push(snap); if (ed.undo.length > ed.maxUndo) ed.undo.shift(); }
export function undo(ed) {
  if (ed.stroke) endStroke(ed);
  const s = ed.undo.pop();
  if (!s) return false;
  ed.map = { ...ed.map, cols: s.cols, rows: s.rows, tiles: s.tiles };
  return true;
}
export function resizeEditor(ed, cols, rows) {
  if (ed.stroke) endStroke(ed);
  if (ed.map.cols === cols && ed.map.rows === rows) return false;
  pushUndo(ed, { tiles: ed.map.tiles, cols: ed.map.cols, rows: ed.map.rows });
  ed.map = resizeMap(ed.map, cols, rows);
  return true;
}
/** Cells on a straight line between two cells (so fast drags don't leave gaps). */
export function lineCells(x0, y0, x1, y1) {
  const out = [];
  let dx = Math.abs(x1 - x0); let dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1; const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy; let x = x0; let y = y0;
  for (let guard = 0; guard < 400; guard++) {
    out.push([x, y]);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
  return out;
}

/* ------------------------------------------------------------------ presets (original, generic) */

const PRESET_ART = {
  'neon-alley': ['Neon Alley', [
    '####n#######n#######',
    '#...#..c.c..#......#',
    '#...d.......d..cc..#',
    '#...#n......#......#',
    '###d####..######d###',
    'ssssssssssssssssssss',
    'ss~~ssbsssssbss~~sss',
    'ssssssssssccssssssss',
    'ssbssssssssssssbssss',
    'ssssssssssssssssssss',
    '###d####..######d###',
    '#..c#.......#..c...#',
    '#...d...n...d......#',
    '####n#######n#######',
  ]],
  'rooftop-exchange': ['Rooftop Exchange', [
    '~~~~~~~~~~~~~~~~~~~~',
    '~##################~',
    '~#....c.....cc....#~',
    '~#.cc.....b.......#~',
    '~#.cc..nnnnnn..b..#~',
    '~#.....n....n.....#~',
    '~#..b..n....n..cc.#~',
    '~#.....n....n..cc.#~',
    '~#.....nnnnnn.....#~',
    '~#..........b.....#~',
    '~#.cc...b......c..#~',
    '~#........##d##...#~',
    '~##################~',
    '~~~~~~~~~~~~~~~~~~~~',
  ]],
  'nightclub-floor': ['Nightclub Floor', [
    '####################',
    '#nnnnnnnnnnnnnnnnnn#',
    '#n....cc....cc....n#',
    '#n................n#',
    '#n..b...nnnn...b..n#',
    '#n......n..n......n#',
    '#n......n..n......n#',
    '#n..b...nnnn...b..n#',
    '#n................n#',
    '#n.cc..........cc.n#',
    '#nnnnnnnn..nnnnnnnn#',
    '#..c.#..........#..#',
    '#....d..........d..#',
    '#########dd#########',
  ]],
  'dockside-warehouse': ['Dockside Warehouse', [
    '####################',
    '#cc..cc......cc..cc#',
    '#cc..cc..b...cc..cc#',
    '#................bb#',
    '#..cccc....cccc....#',
    '#..cccc....cccc....d',
    '#........n.........s',
    '#..cccc....cccc....s',
    '#..cccc....cccc....d',
    '#b.................#',
    '###d#####..#####d###',
    'ssssssssssssssssssss',
    'sbssssscccsssssssbss',
    '~~~~~~~~~~~~~~~~~~~~',
  ]],
};
export const PRESET_IDS = Object.keys(PRESET_ART);
export const PRESETS = PRESET_IDS.map((id) => {
  const [name, rows] = PRESET_ART[id];
  return Object.freeze({ schemaVersion: MAP_SCHEMA_VERSION, kind: MAP_KIND, id: `preset:${id}`, name, cols: rows[0].length, rows: rows.length, tiles: rows.join(''), updatedAt: 0, preset: true });
});
export function presetMap(id) {
  const p = PRESETS.find((x) => x.id === id || x.id === `preset:${id}`);
  return p ? { ...p } : null;
}

/* ------------------------------------------------------------------ range ruler */

/** Euclidean distance between cell centers (in squares, 1 decimal), meters (2 m / square) and band. */
export function measureRange(a, b, bands = DEFAULT_BANDS) {
  const dx = fnum(b.x) - fnum(a.x);
  const dy = fnum(b.y) - fnum(a.y);
  const exact = Math.hypot(dx, dy);
  const squares = Math.round(exact * 10) / 10;
  const meters = Math.round(exact * METERS_PER_SQUARE * 10) / 10;
  return { squares, meters, band: rangeBand(meters, bands) };
}
export function normalizeBands(bands) {
  if (!Array.isArray(bands) || bands.length !== BAND_NAMES.length) return DEFAULT_BANDS.slice();
  const out = [];
  let prev = 0;
  for (let i = 0; i < BAND_NAMES.length; i++) {
    const v = Math.round(fnum(bands[i], DEFAULT_BANDS[i]) * 10) / 10;
    if (!(v > prev) || v > 10000) return DEFAULT_BANDS.slice();
    out.push(v); prev = v;
  }
  return out;
}
export function rangeBand(meters, bands = DEFAULT_BANDS) {
  const b = normalizeBands(bands);
  for (let i = 0; i < b.length; i++) if (meters <= b[i]) return BAND_NAMES[i];
  return 'Out of range';
}
export function formatRange(r) { return `${r.squares} sq · ${r.meters} m · ${r.band}`; }

/* ------------------------------------------------------------------ fog of war */

/** Fog is a string of cols*rows chars: '1' = hidden, '0' = revealed. */
export function makeFog(cols, rows, hidden = true) { return (hidden ? '1' : '0').repeat(Math.max(0, cols * rows)); }
export function normalizeFog(fog, cols, rows) {
  const n = Math.max(0, int(cols) * int(rows));
  if (!n) return '';
  return [...String(fog || '').slice(0, n)].map((c) => (c === '1' ? '1' : '0')).join('').padEnd(n, '0');
}
export function resizeFog(fog, oldCols, oldRows, cols, rows) {
  let out = '';
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) out += (x < oldCols && y < oldRows && fog[y * oldCols + x] === '1') ? '1' : '0';
  return out;
}
export function setFogCells(fog, cols, cells, hidden) {
  const arr = [...fog];
  let n = 0;
  for (const [x, y] of cells) {
    if (x < 0 || y < 0 || x >= cols) continue;
    const i = y * cols + x;
    if (i >= arr.length) continue;
    const v = hidden ? '1' : '0';
    if (arr[i] !== v) { arr[i] = v; n++; }
  }
  return n ? arr.join('') : fog;
}
export function isFogged(fog, cols, x, y) {
  if (!fog || x < 0 || y < 0 || x >= cols) return false;
  return fog[y * cols + x] === '1';
}
/** The grid cell a token stands on (tokens store their top-left cell position, maybe fractional). */
export function tokenCell(t) { return [Math.round(fnum(t.x)), Math.round(fnum(t.y))]; }

/**
 * Can `viewer` ({role, clientId}) see `token` given `fog` ({enabled, cells, cols})?
 * GM sees everything. Player-owned tokens and PCs are always visible. Everything else (npc / enemy /
 * mook / prop) standing on a fogged cell is hidden from players.
 */
export function isTokenVisibleTo(viewer, token, fog) {
  if (!token) return false;
  if (viewer && viewer.role === 'gm') return true;
  if (token.owner || token.kind === 'pc') return true;
  if (!fog || !fog.enabled || !fog.cells) return true;
  const [x, y] = tokenCell(token);
  return !isFogged(fog.cells, fog.cols, x, y);
}
export function fogView(mapState) {
  const tm = mapState && mapState.tilemap;
  return { enabled: !!(mapState && mapState.settings && mapState.settings.fogEnabled && tm), cells: mapState ? mapState.fog : '', cols: tm ? tm.cols : 0 };
}
export function visibleTokens(mapState, viewer) {
  const fog = fogView(mapState);
  return Object.values((mapState && mapState.tokens) || {}).filter((t) => isTokenVisibleTo(viewer, t, fog));
}

/* ------------------------------------------------------------------ tokens */

export function normalizeToken(t) {
  if (!t || typeof t !== 'object' || !t.id) return null;
  const kind = TOKEN_KINDS.includes(t.kind) ? t.kind : 'npc';
  const portrait = typeof t.portrait === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(t.portrait) && t.portrait.length <= 24000 ? t.portrait : null;
  return {
    id: str(t.id, 80),
    kind,
    label: str(t.label, 40) || 'Token',
    icon: ROLE_ICONS.includes(t.icon) ? t.icon : (kind === 'mook' ? 'mook' : 'solo'),
    color: /^#[0-9a-f]{6}$/i.test(t.color || '') ? t.color.toLowerCase() : (kind === 'enemy' || kind === 'mook' ? '#ff4d6d' : kind === 'pc' ? '#18f0ff' : '#ffe14d'),
    x: Math.round(clamp(fnum(t.x), -2, MAX_COLS + 2) * 100) / 100,
    y: Math.round(clamp(fnum(t.y), -2, MAX_ROWS + 2) * 100) / 100,
    owner: t.owner ? str(t.owner, 80) : null,
    portrait,
    updatedAt: int(t.updatedAt),
  };
}
/** Movement permission: GM always; a player only their own token, and only while movement is unlocked. */
export function canMoveToken(viewer, token, settings = {}) {
  if (!viewer || !token) return false;
  if (viewer.role === 'gm') return true;
  return !!token.owner && token.owner === viewer.clientId && !settings.lockMovement;
}
export function clampToBoard(x, y, tilemap) {
  if (!tilemap) return [x, y];
  return [clamp(x, 0, tilemap.cols - 1), clamp(y, 0, tilemap.rows - 1)];
}
/** Guess a role icon from free-text role (character sheets store a free-text role). */
export function iconForRole(role) {
  const r = String(role || '').toLowerCase();
  return ROLE_ICONS.find((i) => r.includes(i)) || (r.includes('runner') || r.includes('net') ? 'netrunner' : r.includes('med') ? 'medtech' : r.includes('tech') ? 'techie' : r.includes('cop') || r.includes('law') ? 'solo' : 'solo');
}

/* ------------------------------------------------------------------ room map state */

export function defaultMapSettings() { return { grid: true, snap: true, lockMovement: false, fogEnabled: false, bands: DEFAULT_BANDS.slice() }; }
export function emptyMapState() { return { tilemap: null, image: null, fog: '', tokens: {}, settings: defaultMapSettings(), updatedAt: 0 }; }
export function normalizeMapSettings(s, base = defaultMapSettings()) {
  const o = { ...base };
  if (s && typeof s === 'object') {
    for (const k of ['grid', 'snap', 'lockMovement', 'fogEnabled']) if (k in s) o[k] = !!s[k];
    if ('bands' in s) o.bands = normalizeBands(s.bands);
  }
  o.bands = normalizeBands(o.bands);
  return o;
}
export function normalizeImageMeta(m) {
  if (!m || typeof m !== 'object' || !m.id) return null;
  return { id: str(m.id, 80), name: str(m.name, 80), w: clamp(int(m.w), 0, 4096), h: clamp(int(m.h), 0, 4096), total: clamp(int(m.total, 1), 1, 64), bytes: Math.max(0, int(m.bytes)) };
}
export function normalizeMapState(ms) {
  const base = emptyMapState();
  if (!ms || typeof ms !== 'object') return base;
  const tilemap = normalizeMap(ms.tilemap);
  const tokens = {};
  if (ms.tokens && typeof ms.tokens === 'object') Object.values(ms.tokens).slice(0, MAX_TOKENS).forEach((t) => { const n = normalizeToken(t); if (n) tokens[n.id] = n; });
  return {
    tilemap,
    image: normalizeImageMeta(ms.image),
    fog: tilemap ? normalizeFog(ms.fog, tilemap.cols, tilemap.rows) : '',
    tokens,
    settings: normalizeMapSettings(ms.settings),
    updatedAt: int(ms.updatedAt),
  };
}

/* ------------------------------------------------------------------ image chunking */

/** Split a data URL into chunk payloads {id, index, total, data, ...meta} for the wire. */
export function chunkImage(id, dataUrl, meta = {}, size = IMAGE_CHUNK_CHARS) {
  const s = String(dataUrl || '');
  const total = Math.max(1, Math.ceil(s.length / size));
  const out = [];
  for (let i = 0; i < total; i++) out.push({ id, index: i, total, data: s.slice(i * size, (i + 1) * size), name: str(meta.name, 80), w: int(meta.w), h: int(meta.h), bytes: int(meta.bytes) });
  return out;
}
/** Reassembles chunks per image id, in any order, ignoring duplicates. add() returns the data URL once complete. */
export class ImageAssembler {
  constructor(maxPending = 4) { this.pending = new Map(); this.done = new Map(); this.maxPending = maxPending; }
  add(c) {
    if (!c || !c.id || typeof c.data !== 'string') return null;
    const total = int(c.total, 0); const index = int(c.index, -1);
    if (total < 1 || total > 64 || index < 0 || index >= total) return null;
    if (this.done.has(c.id)) return null;
    let p = this.pending.get(c.id);
    if (!p || p.total !== total) {
      p = { total, parts: new Array(total), got: 0 };
      this.pending.set(c.id, p);
      while (this.pending.size > this.maxPending) this.pending.delete(this.pending.keys().next().value);
    }
    if (p.parts[index] == null) { p.parts[index] = c.data; p.got++; }
    if (p.got < total) return null;
    const url = p.parts.join('');
    this.pending.delete(c.id);
    this.done.set(c.id, url);
    return url;
  }
  has(id) { return this.done.has(id); }
  get(id) { return this.done.get(id) || null; }
  set(id, url) { this.done.set(id, url); }
  progress(id) { const p = this.pending.get(id); return p ? p.got / p.total : (this.done.has(id) ? 1 : 0); }
}
