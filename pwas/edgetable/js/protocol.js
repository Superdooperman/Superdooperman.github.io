/* EdgeTable room protocol + shared room-state reducer. © 2026 Superdooperman
 * The same message shapes travel over every transport (BroadcastChannel tabs or the relay).
 * Envelope: { t, id, ts, from, name, role, to?, d }
 *   hello {clientId,name,role} · snapshot {state} · sheet {charId,summary,sheet} · roll {entry}
 *   event {entry} · initiative {initiative} · scene {scene} · spotlight {spotlight}
 *   handout {handout} · handout-clear · ping · pong · roster {clients} · bye
 *   map-set {tilemap|null, clear?} · map-tiles {diff:[[i,code]]} · map-fog {fog} · map-settings {settings}
 *   map-image {id,index,total,data,name,w,h} (chunked, ephemeral) · map-image-clear · map-image-need {id}
 *   token-add {token} · token-update {token} · token-move {id,x,y} · token-remove {id}
 * GM is authoritative for initiative / scene / spotlight / handout / map / fog / tokens; a player may
 * only move their own token (and only while the GM has not locked movement). Pure functions (no DOM). */
import { emptyMapState, normalizeMapState, normalizeMap, applyTileDiff, normalizeFog, resizeFog, normalizeMapSettings, normalizeImageMeta, normalizeToken, canMoveToken, clampToBoard, MAX_TOKENS } from './map.js';

export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
export const ROOM_CODE_LEN = 5;
export const LOG_CAP = 200;
export const MAP_GM_ONLY = ['map-set', 'map-tiles', 'map-fog', 'map-settings', 'map-image', 'map-image-clear', 'token-add', 'token-update', 'token-remove'];
export const GM_ONLY = new Set(['initiative', 'scene', 'spotlight', 'handout', 'handout-clear', ...MAP_GM_ONLY]);
export const MESSAGE_TYPES = ['hello', 'snapshot', 'sheet', 'roll', 'event', 'initiative', 'scene', 'spotlight', 'handout', 'handout-clear', 'ping', 'pong', 'roster', 'bye', ...MAP_GM_ONLY, 'map-image-need', 'token-move'];

export function makeRoomCode(rng = Math.random) {
  let s = '';
  for (let i = 0; i < ROOM_CODE_LEN; i++) s += ROOM_ALPHABET[Math.floor(rng() * ROOM_ALPHABET.length) % ROOM_ALPHABET.length];
  return s;
}
export function normalizeRoomCode(code) {
  const c = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return isValidRoomCode(c) ? c : null;
}
export function isValidRoomCode(code) {
  if (typeof code !== 'string' || code.length !== ROOM_CODE_LEN) return false;
  for (const ch of code) if (!ROOM_ALPHABET.includes(ch)) return false;
  return true;
}

let seq = 0;
export function msgId() { return `m${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`; }

export function makeMessage(t, d, me, extra = {}) {
  return { t, id: msgId(), ts: Date.now(), from: me.clientId, name: me.name, role: me.role, d: d === undefined ? null : d, ...extra };
}

export function emptyInitiative() { return { combatants: [], turn: 0, round: 1, active: false, updatedAt: 0 }; }
export function emptyScene() { return { title: '', notes: '', ruleset: null, lethality: null, updatedAt: 0 }; }
export function emptySpotlight() { return { acted: {}, last: null, lastTs: 0, updatedAt: 0 }; }

export function emptyRoomState() {
  return { clients: {}, sheets: {}, log: [], initiative: emptyInitiative(), scene: emptyScene(), spotlight: emptySpotlight(), handout: null, gmId: null, map: emptyMapState() };
}

const n = (v, d = 0) => { const x = Number(v); return Number.isFinite(x) ? Math.trunc(x) : d; };
const str = (v, max = 2000) => String(v ?? '').slice(0, max);

export function normalizeInitiative(i) {
  const base = emptyInitiative();
  if (!i || typeof i !== 'object') return base;
  const combatants = Array.isArray(i.combatants) ? i.combatants.slice(0, 60).map((c) => ({
    id: str(c && c.id, 80) || msgId(),
    name: str(c && c.name, 60) || 'Combatant',
    kind: ['pc', 'npc', 'mook'].includes(c && c.kind) ? c.kind : 'npc',
    count: Math.max(1, n(c && c.count, 1)),
    ref: n(c && c.ref),
    mods: n(c && c.mods),
    init: c && c.init != null && c.init !== '' ? n(c.init) : null,
    clientId: c && c.clientId ? str(c.clientId, 80) : null,
    note: str(c && c.note, 200),
  })) : [];
  const turn = Math.max(0, Math.min(Math.max(0, combatants.length - 1), n(i.turn)));
  return { combatants, turn, round: Math.max(1, n(i.round, 1)), active: !!i.active, updatedAt: n(i.updatedAt) };
}
export function normalizeScene(s) {
  if (!s || typeof s !== 'object') return emptyScene();
  return {
    title: str(s.title, 200), notes: str(s.notes, 8000),
    ruleset: ['cp2020', 'red', 'd20'].includes(s.ruleset) ? s.ruleset : null,
    lethality: ['cinematic', 'classic'].includes(s.lethality) ? s.lethality : null,
    updatedAt: n(s.updatedAt),
  };
}
export function normalizeSpotlight(s) {
  if (!s || typeof s !== 'object') return emptySpotlight();
  const acted = {};
  if (s.acted && typeof s.acted === 'object') Object.keys(s.acted).slice(0, 60).forEach((k) => (acted[str(k, 80)] = n(s.acted[k])));
  return { acted, last: s.last ? str(s.last, 80) : null, lastTs: n(s.lastTs), updatedAt: n(s.updatedAt) };
}
export function normalizeLogEntry(e) {
  if (!e || typeof e !== 'object' || !e.id) return null;
  return {
    id: str(e.id, 80), ts: n(e.ts) || Date.now(), who: str(e.who, 80), whoId: str(e.whoId, 80), kind: str(e.kind, 20) || 'event',
    label: str(e.label, 200), breakdown: str(e.breakdown, 600), total: e.total == null ? null : n(e.total),
    dice: Array.isArray(e.dice) ? e.dice.slice(0, 60).map((d) => ({ sides: n(d.sides), v: n(d.v), sign: n(d.sign, 1) < 0 ? -1 : 1, tag: d.tag ? str(d.tag, 16) : null })) : [],
    crit: !!e.crit, fumble: !!e.fumble, luck: n(e.luck), text: str(e.text, 2000), secret: !!e.secret, location: e.location ? str(e.location, 20) : null,
  };
}

export function pushLog(log, entry) {
  const e = normalizeLogEntry(entry);
  if (!e) return log;
  if (log.some((x) => x.id === e.id)) return log;
  log.push(e);
  log.sort((a, b) => a.ts - b.ts);
  if (log.length > LOG_CAP) log.splice(0, log.length - LOG_CAP);
  return log;
}

/**
 * Apply a message to a room state in place. Returns true if state changed.
 * opts.trustRoster: accept roster/snapshot (clients only trust these from the host/relay).
 */
export function applyMessage(state, msg, opts = {}) {
  if (!msg || typeof msg !== 'object' || !msg.t) return false;
  const d = msg.d || {};
  if (GM_ONLY.has(msg.t) && msg.role !== 'gm') return false;
  const now = msg.ts || Date.now();
  switch (msg.t) {
    case 'hello': {
      const id = d.clientId || msg.from;
      if (!id) return false;
      state.clients[id] = { clientId: id, name: str(d.name || msg.name, 60), role: d.role === 'gm' ? 'gm' : 'player', online: true, lastSeen: now };
      if (d.role === 'gm' && !state.gmId) state.gmId = id;
      return true;
    }
    case 'ping': {
      const c = state.clients[msg.from];
      if (c) { c.lastSeen = now; if (!c.online) { c.online = true; return true; } }
      return false;
    }
    case 'bye': {
      const c = state.clients[msg.from];
      if (c) { c.online = false; c.lastSeen = now; return true; }
      return false;
    }
    case 'roster': {
      if (!opts.trustRoster || !d.clients) return false;
      state.clients = d.clients;
      return true;
    }
    case 'sheet': {
      if (!msg.from) return false;
      state.sheets[msg.from] = { clientId: msg.from, name: str(msg.name, 60), charId: str(d.charId, 80), summary: d.summary || null, sheet: d.sheet || null, updatedAt: now };
      if (state.clients[msg.from]) state.clients[msg.from].lastSeen = now;
      return true;
    }
    case 'roll':
    case 'event': {
      const before = state.log.length;
      const last = state.log[state.log.length - 1];
      pushLog(state.log, d.entry);
      return state.log.length !== before || state.log[state.log.length - 1] !== last;
    }
    case 'initiative': state.initiative = normalizeInitiative(d.initiative); return true;
    case 'scene': state.scene = normalizeScene(d.scene); return true;
    case 'spotlight': state.spotlight = normalizeSpotlight(d.spotlight); return true;
    case 'handout': state.handout = d.handout ? { id: str(d.handout.id, 80) || msgId(), title: str(d.handout.title, 200), body: str(d.handout.body, 20000), source: str(d.handout.source, 120), ts: now } : null; return true;
    case 'handout-clear': state.handout = null; return true;
    case 'map-set': {
      const m = state.map || (state.map = emptyMapState());
      const prev = m.tilemap;
      if (d.clear) { m.tilemap = null; m.image = null; m.fog = ''; if (d.clearTokens) m.tokens = {}; m.updatedAt = now; return true; }
      const tm = normalizeMap(d.tilemap);
      if (!tm) return false;
      m.tilemap = tm;
      if (!prev || prev.cols !== tm.cols || prev.rows !== tm.rows) m.fog = prev && m.fog ? resizeFog(m.fog, prev.cols, prev.rows, tm.cols, tm.rows) : normalizeFog('', tm.cols, tm.rows);
      if ('fog' in d) m.fog = normalizeFog(d.fog, tm.cols, tm.rows);
      if (d.clearImage) m.image = null;
      m.updatedAt = now;
      return true;
    }
    case 'map-tiles': {
      const m = state.map;
      if (!m || !m.tilemap) return false;
      return applyTileDiff(m.tilemap, d.diff) > 0;
    }
    case 'map-fog': {
      const m = state.map;
      if (!m || !m.tilemap) return false;
      const f = normalizeFog(d.fog, m.tilemap.cols, m.tilemap.rows);
      if (f === m.fog) return false;
      m.fog = f;
      return true;
    }
    case 'map-settings': {
      const m = state.map || (state.map = emptyMapState());
      const next = normalizeMapSettings(d.settings, m.settings);
      if (JSON.stringify(next) === JSON.stringify(m.settings)) return false;
      m.settings = next;
      return true;
    }
    case 'map-image': {
      const m = state.map || (state.map = emptyMapState());
      const meta = normalizeImageMeta(d);
      if (!meta || (m.image && JSON.stringify(m.image) === JSON.stringify(meta))) return false;
      m.image = meta;
      return true;
    }
    case 'map-image-clear': { const m = state.map; if (!m || !m.image) return false; m.image = null; return true; }
    case 'token-add':
    case 'token-update': {
      const m = state.map || (state.map = emptyMapState());
      const cur = m.tokens[d.token && d.token.id];
      if (!cur && Object.keys(m.tokens).length >= MAX_TOKENS) return false;
      const t = normalizeToken(msg.t === 'token-update' && cur ? { ...cur, ...d.token } : d.token);
      if (!t) return false;
      t.updatedAt = now;
      m.tokens[t.id] = t;
      return true;
    }
    case 'token-move': {
      const m = state.map;
      const t = m && m.tokens[d.id];
      if (!t || !canMoveToken({ role: msg.role, clientId: msg.from }, t, m.settings)) return false;
      const x = Number(d.x); const y = Number(d.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
      const [cx, cy] = clampToBoard(Math.round(x * 100) / 100, Math.round(y * 100) / 100, m.tilemap);
      if (cx === t.x && cy === t.y) return false;
      t.x = cx; t.y = cy; t.updatedAt = now;
      return true;
    }
    case 'token-remove': {
      const m = state.map;
      if (!m || !m.tokens[d.id]) return false;
      delete m.tokens[d.id];
      return true;
    }
    case 'snapshot': {
      if (!opts.trustRoster || !d.state) return false;
      const s = d.state;
      state.clients = s.clients || {};
      state.sheets = s.sheets || {};
      state.log = (Array.isArray(s.log) ? s.log : []).map(normalizeLogEntry).filter(Boolean).slice(-LOG_CAP);
      state.initiative = normalizeInitiative(s.initiative);
      state.scene = normalizeScene(s.scene);
      state.spotlight = normalizeSpotlight(s.spotlight);
      state.gmId = s.gmId || null;
      state.map = normalizeMapState(s.map);
      if (opts.keepHandout) state.handout = s.handout || null;
      return true;
    }
    default: return false;
  }
}

/** Serializable room state for persistence (handouts are ephemeral and never persisted). */
export function persistableState(state) {
  const { handout, ...rest } = state;
  return JSON.parse(JSON.stringify(rest));
}

/** Initiative helpers (pure, return new objects). */
export function sortInitiative(ini) {
  const i = normalizeInitiative(ini);
  const activeId = i.combatants[i.turn] && i.combatants[i.turn].id;
  i.combatants.sort((a, b) => (b.init ?? -999) - (a.init ?? -999) || b.ref - a.ref || a.name.localeCompare(b.name));
  const idx = i.combatants.findIndex((c) => c.id === activeId);
  i.turn = i.active && idx >= 0 ? idx : 0;
  return i;
}
export function stepInitiative(ini, dir = 1) {
  const i = normalizeInitiative(ini);
  const len = i.combatants.length;
  if (!len) return i;
  if (!i.active) { i.active = true; i.turn = 0; i.round = Math.max(1, i.round); return i; }
  let t = i.turn + dir;
  if (t >= len) { t = 0; i.round += 1; }
  if (t < 0) { if (i.round > 1) { t = len - 1; i.round -= 1; } else t = 0; }
  i.turn = t;
  return i;
}
export function activeAndOnDeck(ini) {
  const i = normalizeInitiative(ini);
  const len = i.combatants.length;
  if (!i.active || !len) return { active: null, onDeck: null };
  return { active: i.combatants[i.turn] || null, onDeck: len > 1 ? i.combatants[(i.turn + 1) % len] : null };
}
