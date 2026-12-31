// Where tonight's story lines go: called once when a run is made (run.js), it hangs def.story on the rooms.
// js/story.js speaks them. A line is only ever words: nothing here changes a tile, a guard, a hook or a proof.
//
// def.story: { npcs: [{ who, x, floor, lines }], plaques: [{ x, y, text }], chat: [a, b], enter, tower, towerRadio,
//   locked, moonEnd, radio: [{ text, voice: 'wkuk' | 'hailer', at: s into the room | x: tiles }] }
import { HUB, TOWER, DOCKS } from './story-data.js';
import { hashSeed } from './gen/rng.js';

/** Which floors have what tonight: { pell, tock, ada, peck, odell } -> a floor number, or missing. */
export function nightClues(rooms) {
  const tower = rooms.filter((d) => d.gen && ['normal', 'vault'].includes(d.gen.kind));
  const first = (fn) => tower.find(fn)?.gen.floor;
  const kind = (k) => (d) => d.gen.chunk?.kind === k;
  const out = { pell: first((d) => d.miniTowers?.length), tock: first(kind('ambush')), ada: first(kind('launch')),
    peck: first((d) => (d.guards || []).some((g) => g.role === 'warden')), odell: first((d) => (d.searchlights || []).some((s) => s.role === 'drone')) };
  for (const k of Object.keys(out)) if (!out[k]) delete out[k];
  return out;
}
export const clueText = (who, floor) => HUB.clues[who].replace(/\bN\b/, String(floor));

/** What each neighbor says on the roof tonight. gated: the first visits, while the gate is shut. */
export function hubLines(rooms, { gated = false, docks = false } = {}) {
  const clue = nightClues(rooms); const L = HUB.lines; const out = {};
  for (const who of ['pell', 'tock', 'ada', 'peck', 'odell']) {
    const tonight = clue[who] ? [clueText(who, clue[who])] : [];
    const base = who === 'odell' ? (gated ? L.odellFirst : docks ? L.odellDocks : []) : L[who];
    out[who] = gated ? [...base, ...(L[`${who}First`] && who !== 'odell' ? L[`${who}First`] : []), ...tonight] : [...tonight, ...base];
    if (!out[who].length) out[who] = [...L.odellDocks];
  }
  return out;
}

const spawnOf = (def) => { for (let r = 0; r < def.rows.length; r++) { const c = def.rows[r].indexOf('P'); if (c >= 0) return { c, r }; } return null; };
/** A clear bit of wall beside the way in, at her eye height, or null. */
function wallSpot(def) {
  const p = spawnOf(def); if (!p) return null; const d = p.c < def.rows[0].length / 2 ? 1 : -1;
  for (const k of [2, 3, 1]) { const c = p.c + d * k; if ([p.r, p.r - 1].every((r) => def.rows[r]?.[c] === '.') && '#=s~'.includes(def.rows[p.r + 1]?.[c])) return { x: c + 0.5, y: p.r - 0.4 }; }
  return null;
}
const pairOf = (def) => (def.guards || []).filter((g) => !g.boss).length >= 2;

/** Zone 1: the hub's people, one overheard pair a room (none twice), the set-piece whispers, plaques, the radio. */
export function placeNight(rooms, { seed = 1, gated = false, docks = false, unmasked = false } = {}) {
  const chats = [...TOWER.chats]; let plaque = 0; let n = 0; let radio = false;
  for (const d of rooms) {
    const g = d.gen || {}; const s = {};
    if (d.hub) {
      const lines = hubLines(rooms, { gated, docks });
      s.npcs = Object.entries(d.npcs).map(([who, c]) => ({ who, x: c + 0.5, floor: d.npcFloor, lines: lines[who] }));
      s.plaques = [{ x: d.plaque.c + 0.5, y: d.plaque.r + 0.5, text: HUB.plaque }];
      Object.assign(s, { chat: [...HUB.chat], enter: HUB.enter, locked: HUB.locked, tower: HUB.tower, moonEnd: HUB.moonEnd });
    } else if (g.kind === 'normal' || g.kind === 'vault') {
      if (g.chunk) s.enter = TOWER.chunks[g.chunk.kind];
      if (d.miniTowers?.length) s.tower = TOWER.relit;
      if (pairOf(d) && chats.length) s.chat = [...chats.splice(hashSeed(seed, 'chat', n) % chats.length, 1)[0]];
      if (g.index === 0 && plaque < TOWER.plaques.length) { const at = wallSpot(d); if (at) s.plaques = [{ ...at, text: TOWER.plaques[plaque++] }]; }
      if (g.floor === 2 && !radio) { radio = true; s.radio = [{ voice: 'wkuk', at: 4, text: unmasked ? TOWER.radioUnmasked : TOWER.radio }]; }
      n++;
    }
    if (Object.keys(s).length) d.story = s;
  }
  return rooms;
}

/** Zone 2: the neighbor, plaque and radio in the opener; the tower's lines (and the loudhailer) in the finale. */
export function placeLevel(rooms, id, { seed = 1 } = {}) {
  const D = DOCKS[id]; const chats = [...TOWER.chats];
  rooms.forEach((d, i) => {
    const s = {}; const last = i === rooms.length - 1;
    if (i === 0) {
      s.npcs = [{ who: D.who, x: d.npc.c + 0.5, floor: d.npc.floor, lines: [...D.lines] }];
      s.plaques = [{ x: d.plaque.c + 0.5, y: d.plaque.r + 0.5, text: D.plaque }];
      if (D.radio) s.radio = [{ voice: 'wkuk', at: 14, text: D.radio }];
      if (D.hailer) s.radio = [{ voice: 'hailer', x: 20, text: D.hailer[0] }];
      if (pairOf(d)) s.chat = [...D.chat];
    } else if (last) {
      Object.assign(s, { tower: D.tower, locked: HUB.locked, moonEnd: HUB.moonEnd });
      if (D.hailer) { s.radio = [{ voice: 'hailer', x: 14, text: D.hailer[1] }]; s.towerRadio = { voice: 'hailer', text: D.hailerTower }; }
    } else if (d.gen?.kind === 'normal') {
      if (d.gen.chunk) s.enter = TOWER.chunks[d.gen.chunk.kind];
      if (d.miniTowers?.length) s.tower = TOWER.relit;
      if (pairOf(d) && chats.length) s.chat = [...chats.splice(hashSeed(seed, id, 'chat', i) % chats.length, 1)[0]];
    }
    if (Object.keys(s).length) d.story = s;
  });
  return rooms;
}
