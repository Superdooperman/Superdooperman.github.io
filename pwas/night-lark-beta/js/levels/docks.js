// THE COLDWATER DOCKS, by hand: the first and last room of each Zone 2 level (js/zones.js puts generated rooms
// between them). Every opener has its neighbor beside the way in, clear of any watcher, and one new thing staged
// in plain view. Every finale is a moon tower in the open with a crowd round it and the exit shut until it wakes.
// test/zones.test.mjs proves each one with the generator's own validator: in to the tower, in to the exit, unseen.
import { sheet, roomDef, dressRoom, guard, drone, tower } from './author.js';

const FL = 13; // the quay
/** npc: where the neighbor stands; plaque: the brass on the wall. The words come from story-data.js. */
const room = (name, S, seed, more) => dressRoom(roomDef(name, S, { zone: 'docks', ...more }), seed);

/** 2-1: a crane beam, one loose sling of cargo, one watchman who stops under it. Over the way in, a loft nailed shut. */
export const coldQuay = () => room('THE COLD QUAY', sheet(46, 16, FL)
  .put('P', [2, 12]).put('E', [44, 12])
  .stone(9, 10, 11, 12).wood(11, 16, 9).wood(14, 27, 2).wood(24, 29, 8).stone(31, 33, 10, 12).wood(36, 40, 8)
  .shade(17, 18, FL).shade(29, 30, FL).shade(34, 34, FL).shade(41, 41, FL)
  .ring([8, 6], [17, 5], [30, 5], [34, 5], [41, 4]).mote([14, 8], [27, 7], [32, 9], [38, 7]).loft(1, 3), 211, {
  guards: [guard(13, 27, FL), guard(35, 42, FL, { dir: -1, speed: 26 })], setpieces: [{ type: 'cargo', c: 20, r: 4 }],
  npc: { c: 11, floor: FL }, plaque: { c: 8, r: 10 } });

export const quayTower = () => room('THE QUAY TOWER', sheet(46, 16, FL)
  .put('P', [2, 12]).put('E', [44, 12])
  .wood(7, 12, 8).wood(32, 38, 8).shade(8, 9, FL).shade(18, 18, FL).shade(28, 28, FL).shade(40, 41, FL)
  .ring([6, 5], [14, 4], [20, 5], [26, 4], [31, 4], [39, 4]).mote([10, 7], [23, 9], [35, 7]), 212, {
  guards: [guard(10, 19, FL), guard(25, 32, FL, { dir: -1, speed: 26 }), guard(33, 41, FL, { speed: 30 })], miniTowers: [tower('dock-1', 21, FL)], forceTower: true });

/** 2-2: a long roofed shed, drones on their rails, and a loft with nothing under it but floor. */
export const ropewalk = () => room('THE ROPEWALK', sheet(48, 16, FL)
  .stone(0, 47, 0).put('P', [2, 12]).put('E', [46, 12])
  .wood(8, 13, 7).stone(8, 8, 1, 6).stone(13, 13, 1, 6).wood(19, 25, 8).stone(29, 30, 11, 12).wood(33, 38, 8)
  .shade(16, 17, FL).shade(26, 28, FL).shade(31, 32, FL).shade(41, 41, FL).shade(19, 19, 8).shade(25, 25, 8).shade(33, 33, 8)
  .ring([17, 5], [27, 4], [31, 5], [40, 5]).mote([10, 6], [11, 6], [9, 5], [12, 5], [22, 7], [36, 7]), 221, {
  guards: [guard(18, 28, FL), guard(33, 44, FL, { dir: -1, speed: 26 })], searchlights: [drone(24, 3, 4, 9), drone(39, 3, 4, 9, 2)],
  npc: { c: 5, floor: FL }, plaque: { c: 15, r: 10 } });

export const loftTower = () => room('THE DRONE LOFT', sheet(48, 16, FL)
  .stone(0, 47, 0).put('P', [2, 12]).put('E', [46, 12])
  .wood(6, 11, 8).wood(16, 19, 7).wood(29, 32, 7).wood(37, 42, 8).shade(8, 8, FL).shade(19, 19, FL).shade(29, 29, FL).shade(43, 43, FL)
  .ring([5, 5], [13, 4], [22, 4], [26, 4], [35, 4], [43, 4]).mote([9, 7], [17, 6], [30, 6], [40, 7]), 222, {
  guards: [guard(9, 19, FL), guard(28, 41, FL, { dir: -1, speed: 30 })], searchlights: [drone(14, 3, 3, 8), drone(34, 3, 3, 9, 1)], miniTowers: [tower('dock-2', 22, FL)], forceTower: true });

/** 2-3: gasholders for cover, two wardens' lane under the fog bell. */
export const gasworks = () => room('THE GASWORKS', sheet(48, 16, FL)
  .put('P', [2, 12]).put('E', [46, 12])
  .stone(10, 13, 10, 12).wood(19, 27, 1).wood(15, 18, 7).wood(27, 30, 7).stone(33, 36, 10, 12).wood(38, 42, 8)
  .shade(14, 15, FL).shade(31, 32, FL).shade(37, 37, FL).shade(44, 44, FL)
  .ring([9, 6], [14, 4], [31, 4], [36, 6], [43, 4]).mote([12, 9], [16, 6], [29, 6], [34, 9], [40, 7]), 231, {
  guards: [guard(16, 30, FL, { role: 'warden' }), guard(17, 29, FL, { dir: -1, speed: 24 }), guard(38, 45, FL, { speed: 24, role: 'warden' })], setpieces: [{ type: 'fogbell', c: 22, r: 3 }],
  npc: { c: 5, floor: FL }, plaque: { c: 8, r: 10 } });

export const gasTower = () => room('THE FEED LINE', sheet(48, 16, FL)
  .put('P', [2, 12]).put('E', [46, 12])
  .stone(9, 11, 11, 12).wood(13, 18, 8).wood(31, 36, 8).stone(39, 40, 11, 12).shade(12, 13, FL).shade(20, 20, FL).shade(30, 30, FL).shade(41, 42, FL)
  .ring([7, 6], [12, 4], [20, 4], [24, 3], [29, 4], [37, 4], [42, 5]).mote([10, 10], [15, 7], [34, 7], [39, 10]).loft(1, 3), 232, {
  guards: [guard(13, 21, FL, { role: 'warden' }), guard(27, 37, FL, { dir: -1, speed: 26 }), guard(29, 38, FL, { speed: 24, role: 'warden' })], searchlights: [drone(34, 2, 3, 9)], miniTowers: [tower('dock-3', 23, FL)], forceTower: true });

/** 2-4: everything so far, out on the wall, with a glass-floored lamp store over the far end; then the first lamp, up its three terraces. */
export const breakwater = () => room('THE BREAKWATER', sheet(50, 16, FL)
  .put('P', [2, 12]).put('E', [48, 12])
  .stone(9, 11, 11, 12).wood(13, 24, 2).wood(12, 15, 8).wood(23, 27, 8).stone(30, 32, 10, 12).wood(35, 40, 8)
  .shade(12, 13, FL).shade(28, 29, FL).shade(33, 34, FL).shade(45, 45, FL)
  .ring([8, 6], [13, 5], [28, 4], [33, 5], [42, 4]).mote([10, 10], [14, 7], [25, 7], [31, 9], [38, 7]).loft(44, 2, 'W'), 241, {
  guards: [guard(14, 27, FL), guard(35, 44, FL, { dir: -1, speed: 24, role: 'warden' })], searchlights: [drone(38, 3, 4, 9)], setpieces: [{ type: 'cargo', c: 18, r: 4 }],
  npc: { c: 5, floor: FL }, plaque: { c: 8, r: 10 } });

export const firstLamp = () => room('THE FIRST LAMP', sheet(62, 24, 21)
  .put('P', [2, 20]).stone(14, 61, 17, 20).stone(26, 61, 13, 16).stone(36, 50, 9, 12).put('E', [60, 12])
  .wood(6, 10, 17).wood(18, 22, 12).wood(28, 32, 8).wood(53, 57, 8)
  .shade(8, 9, 21).shade(15, 16, 17).shade(24, 25, 17).shade(27, 27, 13).shade(34, 35, 13).shade(36, 37, 9).shade(44, 45, 9).shade(50, 50, 9).shade(51, 52, 13).shade(28, 28, 8).shade(32, 32, 8)
  .ring([12, 13], [16, 12], [24, 9], [27, 9], [34, 5], [39, 4], [44, 3], [48, 4], [53, 5], [58, 8]).mote([8, 16], [20, 11], [30, 7], [43, 5], [55, 7]), 242, {
  guards: [guard(17, 24, 17), guard(28, 34, 13, { dir: -1, speed: 24, role: 'warden' }), guard(38, 50, 9), guard(38, 49, 9, { dir: -1, speed: 32 }), guard(51, 57, 13)],
  searchlights: [drone(32, 3, 4, 9), drone(55, 3, 4, 9, 2)], miniTowers: [tower('moon-tower-1', 42, 9, 'tall')], forceTower: true });

export const DOCK_ROOMS = Object.freeze({ '2-1': [coldQuay, quayTower], '2-2': [ropewalk, loftTower], '2-3': [gasworks, gasTower], '2-4': [breakwater, firstLamp] });
