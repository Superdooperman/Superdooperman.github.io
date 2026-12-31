// The Roost (round 3, docs/round3-design.md section 6): permanent upgrades bought with moon shards.
// Each level is a move or a reach she can see, and says its number. Owned levels live in the save
// (save.upgrades { id: level }); upgradeOpts turns them into sim options, mergeOpts joins them with
// the night's power-ups. Pure data: no DOM, no storage.
import { HEALTH, LAUNCH, MOONRISE, TUNING, SHARDS } from './config.js';

const COST = Object.freeze([12, 30, 60]);
/** levels[i] = level i + 1: { cost, text (what she can do now), opts (sim options, the whole level) }. */
export const UPGRADES = Object.freeze([
  { id: 'talon', name: 'LONG TALON', blurb: 'YOUR LINE', base: 'REACH 11 TILES', levels: [
    { cost: COST[0], text: 'REACH 12.5, REEL AND ZIP 1.2 X', opts: { lineMul: 12.5 / 11, reelMul: 1.2, zipMul: 1.2 } },
    { cost: COST[1], text: 'REACH 14, REEL AND ZIP 1.4 X', opts: { lineMul: 14 / 11, reelMul: 1.4, zipMul: 1.4 } },
    { cost: COST[2], text: 'REACH 16, REEL AND ZIP 1.6 X', opts: { lineMul: 16 / 11, reelMul: 1.6, zipMul: 1.6 } }] },
  { id: 'wing', name: 'NIGHT WING', blurb: 'IN THE AIR', base: 'A SHORT AIR DASH', levels: [
    { cost: COST[0], text: 'AIR DASH 1.5 X AS FAR', opts: { airDashMul: 1.5 } },
    { cost: COST[1], text: 'DOUBLE SWING: FIRE FROM THE LINE', opts: { airDashMul: 1.5, refires: 1 } },
    { cost: COST[2], text: 'TWO AIR DASHES, SILENT LANDINGS', opts: { airDashMul: 1.5, refires: 1, airDashes: 2, quietLand: true } }] },
  { id: 'moon', name: 'MOON HEART', blurb: 'MOONRISE', base: '10 S, 1 S A TAKEDOWN', levels: [
    { cost: COST[0], text: '12 S, 1.5 S A TAKEDOWN', opts: { moonTime: 12, moonChain: 1.5 } },
    { cost: COST[1], text: '14 S, 2 S A TAKEDOWN', opts: { moonTime: 14, moonChain: 2 } },
    { cost: COST[2], text: '17 S, 3 S A TAKEDOWN', opts: { moonTime: 17, moonChain: 3 } }] },
  { id: 'crest', name: 'LARK CREST', blurb: 'LAUNCH AND FINISHER', base: 'LAUNCH 6.5 TILES', levels: [
    { cost: COST[0], text: 'LAUNCH 8, LIFT-OFF STUNS NEAR YOU', opts: { launchHeight: 8, launchBurst: 2 } },
    { cost: COST[1], text: 'LAUNCH 9.5, FINISHER SHOCKWAVE 3', opts: { launchHeight: 9.5, launchBurst: 2, finRadius: 3 } },
    { cost: COST[2], text: 'LAUNCH 11, FINISHER SHOCKWAVE 4.5', opts: { launchHeight: 11, launchBurst: 2, finRadius: 4.5 } }] },
  { id: 'drop', name: 'HEAVY DROP', blurb: 'PULL-DOWNS', base: 'STUNS RIGHT BESIDE IT', levels: [
    { cost: COST[0], text: 'STUN 1.5 X AS WIDE, 1.25 X AS LONG', opts: { dropRadius: 1.5, dropStun: 1.25 } },
    { cost: COST[1], text: 'STUN 2 X AS WIDE, 1.5 X AS LONG', opts: { dropRadius: 2, dropStun: 1.5 } },
    { cost: COST[2], text: 'STUN 2.75 X AS WIDE, 2 X AS LONG', opts: { dropRadius: 2.75, dropStun: 2 } }] },
  { id: 'coat', name: 'DOWN COAT', blurb: 'FEATHERS', base: '3 FEATHERS', levels: [
    { cost: 25, text: '4 FEATHERS', opts: { feathers: HEALTH.startFeathers + 1 } },
    { cost: 60, text: '5 FEATHERS', opts: { feathers: HEALTH.startFeathers + 2 } }] },
  // round 4: the mid-game one. One level, and not for sale until she has finished a night (upgradeOpen)
  { id: 'feather', name: 'FEATHER STEP', blurb: 'IN THE AIR', base: 'ONE JUMP', afterClear: true, levels: [
    { cost: 45, text: 'DOUBLE JUMP: JUMP AGAIN IN THE AIR', opts: { airJumps: 1 } }] },
].map((u) => Object.freeze({ ...u, levels: Object.freeze(u.levels.map((l) => Object.freeze({ ...l, opts: Object.freeze(l.opts) }))) })));

export const upgradeById = (id) => UPGRADES.find((u) => u.id === id) || null;
export const levelOf = (owned, id) => { const u = upgradeById(id); const n = owned?.[id]; return u && Number.isInteger(n) ? Math.max(0, Math.min(u.levels.length, n)) : 0; };
/** Owned levels made valid: known ids only, whole levels in range, nothing for level 0. */
export function sanitizeUpgrades(v) {
  const out = {};
  if (v && typeof v === 'object') for (const u of UPGRADES) { const n = levelOf(v, u.id); if (n > 0) out[u.id] = n; }
  return out;
}
export const sanitizeShards = (n) => (Number.isFinite(n) ? Math.max(0, Math.min(SHARDS.cap, Math.floor(n))) : 0);

/** The next level of an upgrade ({ cost, text, opts, level }) or null at the top. */
export function nextLevel(owned, id) { const u = upgradeById(id); const n = levelOf(owned, id); return u && n < u.levels.length ? { ...u.levels[n], level: n + 1 } : null; }
/** Is it for sale yet? Feather Step waits for her first finished night: the tower, or any docks level. */
export const upgradeOpen = (save, id) => !upgradeById(id)?.afterClear || (save.clears || 0) > 0 || Object.keys(save.levels || {}).length > 0 || levelOf(save.upgrades, id) > 0;
export const LOCKED_TEXT = 'FINISH ONE NIGHT TO UNLOCK';
export const canBuy = (save, id) => { const n = nextLevel(save.upgrades, id); return !!n && upgradeOpen(save, id) && (save.shards || 0) >= n.cost; };
/** Buy one level: a new save, or null when it is maxed, still locked or she is short. */
export function buyUpgrade(save, id) {
  if (!canBuy(save, id)) return null;
  const n = nextLevel(save.upgrades, id);
  return { ...save, shards: save.shards - n.cost, upgrades: { ...save.upgrades, [id]: n.level } };
}

/** The sim options for what she owns. Nothing owned = {} (every sim default). */
export function upgradeOpts(owned) {
  const o = {};
  for (const u of UPGRADES) { const n = levelOf(owned, u.id); if (n) Object.assign(o, u.levels[n - 1].opts); }
  return o;
}
/** Power-ups (powerups.js worldOpts) and upgrades together: reach, reel and zip multiply, re-fires add. */
export function mergeOpts(perks, ups) {
  const o = { ...ups, ...perks };
  for (const k of ['lineMul', 'reelMul', 'zipMul']) if (perks[k] !== undefined && ups[k] !== undefined) o[k] = perks[k] * ups[k];
  if (perks.refires !== undefined && ups.refires !== undefined) o.refires = perks.refires + ups.refires;
  if (perks.quietLand || ups.quietLand) o.quietLand = true;
  return o;
}
/** The base numbers the texts above quote (the tests hold the two together). */
export const BASE_NUMBERS = Object.freeze({ reach: TUNING.lineRange, moon: MOONRISE.time, chain: MOONRISE.chainBonus, launch: LAUNCH.height, feathers: HEALTH.startFeathers });

/** What each upgrade is doing right now (HUD pips): only owned ones, in shop order. */
const ACTIVE = Object.freeze({
  talon: (w) => !!w.anchor || !!w.tl,
  wing: (w) => !!w.dodge && !w.grounded,
  moon: (w) => !!w.moonrise,
  crest: (w) => !!w.launch || !!w.fin,
  drop: (w) => (w.level.setpieces || []).some((s) => s.state === 'falling' || s.state === 'warn'),
  coat: (w) => w.feathers > HEALTH.startFeathers,
  feather: (w) => w.airJumpAt >= 0 && w.time - w.airJumpAt < 0.5,
});
export const upgradePips = (w) => UPGRADES.map((u) => ({ id: u.id, level: levelOf(w.upgrades, u.id) })).filter((u) => u.level > 0).map((u) => ({ ...u, on: !!ACTIVE[u.id](w) }));
