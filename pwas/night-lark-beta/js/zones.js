// The zones and their levels (round 3 pass 2). Zone 1 is the night as it always was: seeded, thirteen rooms and
// the escape. Zone 2, THE COLDWATER DOCKS, is four short levels of five rooms: a hand-made opener with a neighbor
// in it, a generated docks room round one set piece, a perch, another generated room, and a hand-made finale
// whose exit stays shut until its moon tower wakes (js/levels/docks.js).
//
// Opening: Zone 2 opens with the first cleared Zone 1 night, and each docks level with the one before it.
// save.openAll (LEVEL SELECT, OPEN EVERYTHING, or ?unlock=1 for one visit) opens them all and changes nothing else.
import { generateRoom } from './gen/generator.js';
import { hashSeed } from './gen/rng.js';
import { DOCK_ROOMS } from './levels/docks.js';
import { CARDS } from './story-data.js';

export const ZONES = Object.freeze([
  Object.freeze({ id: 1, name: "THE HARBORMASTER'S TOWER", levels: Object.freeze(['1']) }),
  Object.freeze({ id: 2, name: 'THE COLDWATER DOCKS', levels: Object.freeze(['2-1', '2-2', '2-3', '2-4']) }),
]);

/** The two generated rooms of a docks level: [floor, index, the set pieces it may be built round (gen/chunks.js)]. */
const L = (id, name, note, rooms) => Object.freeze({ id, zone: id === '1' ? 1 : 2, name, note, card: CARDS[id], rooms });
export const LEVELS = Object.freeze([
  L('1', "THE HARBORMASTER'S TOWER", 'A NEW NIGHT EVERY NIGHT', null),
  L('2-1', 'THE COLD QUAY', 'CARGO OVER THEIR HEADS', [[2, 0, ['cargo-crane']], [2, 1, ['long-fall', 'skylight']]]),
  L('2-2', 'THE ROPEWALK', 'SPOTTER DRONES', [[2, 0, ['drone-alley']], [2, 1, ['skylight', 'long-fall', 'cargo-crane']]]),
  L('2-3', 'THE GASWORKS', 'LAMP-WARDENS AND A BELL', [[2, 1, ['fog-bell']], [3, 0, ['night-watch']]]),
  L('2-4', 'THE BREAKWATER LIGHT', 'THE FIRST MOON TOWER', [[3, 0, ['moon-gate', 'moon-court']], [3, 1, ['fog-bell', 'cargo-crane', 'night-watch']]]),
]);
export const levelById = (id) => LEVELS.find((l) => l.id === id) || null;
export const isLevelId = (id) => !!levelById(id);
export const nextLevelId = (id) => LEVELS[LEVELS.findIndex((l) => l.id === id) + 1]?.id || null;

/** May she play it? all: this visit's ?unlock=1. */
export function levelOpen(save, id, all = false) {
  const i = LEVELS.findIndex((l) => l.id === id);
  if (i < 0) return false;
  if (i === 0 || all || save.openAll) return true;
  return i === 1 ? save.clears >= 1 : !!save.levels?.[LEVELS[i - 1].id];
}
/** What opens a shut level, in her words. */
export const lockText = (id) => (id === '1' ? '' : id === '2-1' ? "CLEAR THE HARBORMASTER'S TOWER" : `CLEAR ${LEVELS[LEVELS.findIndex((l) => l.id === id) - 1].id} FIRST`);

/** The rooms of a docks level for a seed, in order. Every generated one went through the validator. */
export function buildLevel(id, seed) {
  const lv = levelById(id); if (!lv || !lv.rooms) throw new Error(`no such level ${id}`);
  const s = (hashSeed(seed, 'level', id) % 999999) + 1;
  const [open, finale] = DOCK_ROOMS[id].map((make) => make());
  const wild = lv.rooms.map(([floor, index, chunks], i) => {
    const room = generateRoom(s, floor, index, { entrySide: 'L', zone: 'docks', chunk: chunks[hashSeed(s, i, 'set piece') % chunks.length] });
    room.name = `${id} ${room.name.replace(/^FLOOR \S+ /, '')}`; return room;
  });
  const perch = generateRoom(s, 2, 3, { entrySide: wild[0].gen.exitSide, zone: 'docks' }); perch.name = `${id} PERCH`;
  const made = (d, index) => ({ ...d, name: `${id} ${d.name}`, gen: { kind: 'made', floor: 2, index, entrySide: 'L', exitSide: 'R' } });
  return [made(open, 0), wild[0], perch, wild[1], made(finale, 4)];
}
