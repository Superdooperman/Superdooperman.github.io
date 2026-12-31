// M4 screens (BUILD-PLAN M4): draws game.js state. Title, the Returned shelf, the start card,
// the room (render.js) plus the M4 overlays (power-up icons, smoke, cloak, barks), pause, perch,
// night over, the reveal, the end card and the Stash pick; the cutscenes and card pictures are cutscene-draw.js.
// Every string here must be drawable with font.js (test/m4-strings.test.mjs).
import { VIEW_W, VIEW_H, HUD_H, TILE_PX, TUNING, FIXED_DT } from './config.js';
import { PALETTE as P, PLACEHOLDER as C, blitFrame } from './art.js';
import { drawPowerupIcon } from './draw-sprites.js';
import { drawText } from './font.js';
import { render, cameraFor } from './render.js';
import { promptText } from './prompts.js';
import { POWERUPS, TIERS, byId, activeSynergies } from './powerups.js';
import { RETURNED, rankFor, fmtTime, nightShards } from './run.js';
import { UPGRADES, levelOf, nextLevel, canBuy, upgradeOpen, LOCKED_TEXT } from './upgrades.js';
import { drawShard, drawUpgradeIcon } from './r3-draw.js';
import { REVEAL } from './game.js';
import { LEVELS, ZONES, levelById, lockText } from './zones.js';
import { CARDS, PEOPLE, storyStrings } from './story-data.js';
import { cutStrings, nightCard } from './cutscene.js';
import { CUT_HINTS, drawBehind, drawCut, drawNightCard, drawRevealStage, nextHint } from './cutscene-draw.js';
import { drawControlsHelp, drawMovesHelp, helpStrings } from './help.js';
import { drawTitleBalloon, TITLE_BALLOON_LINES } from './balloon.js';
import { hasTitle16, drawTitle16, titleTop, TITLE16_STRINGS } from './title16.js';

const tierCol = (tier, i = 1) => P[TIERS[tier].ramp[i]];
const center = (ctx, txt, y, color, scale = 1) => drawText(ctx, txt, Math.round(VIEW_W / 2 - (txt.length * 4 * scale) / 2), y, color, scale);
function fill(ctx, color, a = 1) { ctx.globalAlpha = a; ctx.fillStyle = color; ctx.fillRect(0, 0, VIEW_W, VIEW_H); ctx.globalAlpha = 1; }
function box(ctx, x, y, w, h, border, bg = C.overlay) {
  ctx.fillStyle = border; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = bg; ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
}
const A = (dev) => promptText('{A}', dev);

/** Title menu rows (drawTitle): scale-2 lines starting at y = 110, 22 px apart. */
export const TITLE_MENU_Y0 = 110;
export const TITLE_MENU_ROW = 22;

export function titleMenuIndexAt(y, count, y0 = TITLE_MENU_Y0, row = TITLE_MENU_ROW) {
  const n = count | 0;
  if (!n) return -1;
  const i = Math.floor((y - y0) / row);
  return i >= 0 && i < n ? i : -1;
}

/** Pause hint is centered at VIEW_H - 16. The bottom band: left half resumes, right half quits. */
export const PAUSE_HINT_BAND = 28;

export function pauseActionAt(x, y, viewW = VIEW_W, viewH = VIEW_H) {
  if (y < viewH - PAUSE_HINT_BAND) return null;
  return x < viewW / 2 ? 'resume' : 'quit';
}

/** nl-lark: the title row pitch that fits `count` rows above the footer (the compact list adds
 *  CONTROLS, LAYOUT and GRAPPLE, which ran off a 270 px view at 22 px). Never over TITLE_MENU_ROW. */
export const TITLE_MENU_MIN_ROW = 12;
export function titleMenuRow(count, viewH = VIEW_H) {
  const room = viewH - 24 - TITLE_MENU_Y0;
  return Math.max(TITLE_MENU_MIN_ROW, Math.min(TITLE_MENU_ROW, Math.floor(room / Math.max(1, count | 0))));
}
/** The title row under a tap at the drawn (fitted) pitch, or -1. */
export function titleMenuHit(y, count, viewH = VIEW_H) {
  return titleMenuIndexAt(y, count, TITLE_MENU_Y0, titleMenuRow(count, viewH));
}
/** The row under a tap on the title itself, where the 16-bit title sits lower in a tall view. */
export function mainMenuHit(y, count, sheets, viewH = VIEW_H) {
  return titleMenuHit(hasTitle16(sheets) ? y - titleTop(viewH) : y, count, viewH);
}

/** nl-lark r3b pause: RESUME / SETTINGS / QUIT TO TITLE stacked on the left (drawPause). */
export const PAUSE_MENU_X0 = 40;
export const PAUSE_MENU_Y = 52;
export const PAUSE_MENU_ROW = 14;
export const PAUSE_MENU_W = 180;
/** @deprecated horizontal gap from r3; kept so older tests that import it still load. */
export const PAUSE_MENU_COL = 80;
export function pauseMenuIndexAt(x, y, count) {
  if (x < PAUSE_MENU_X0 - 8 || x > PAUSE_MENU_X0 + PAUSE_MENU_W) return -1;
  const i = Math.floor((y - (PAUSE_MENU_Y - 3)) / PAUSE_MENU_ROW);
  return i >= 0 && i < (count | 0) ? i : -1;
}


/** A power-up icon: a tier-coloured gem, 7x7. */
let iconSheets = null;
function icon(ctx, id, x, y) {
  if (iconSheets && drawPowerupIcon(ctx, iconSheets, id, x, y, 7)) return;
  const p = byId(id); if (!p) return;
  ctx.fillStyle = tierCol(p.tier, 2); ctx.fillRect(x, y, 7, 7);
  ctx.fillStyle = tierCol(p.tier, 1); ctx.fillRect(x + 1, y + 1, 5, 5);
  ctx.fillStyle = tierCol(p.tier, 0); ctx.fillRect(x + 3, y + 3, 3, 3);
}

/** All the static strings the screens can draw (for the font test). */
export function screenStrings() {
  const out = ['NIGHT LARK', 'THE RETURNED SHELF', '? ? ?', 'PAUSED', 'HELD:', 'NOTHING YET', 'START: RESUME',
    'SELECT: QUIT TO TITLE', 'THE PERCH: TAKE ONE', 'NIGHT OVER', 'THE STASH STAYS:', 'SELECT: TITLE',
    'LAMPS OUT. LARK OUT.', 'THE STASH: KEEP ONE FOR NEXT NIGHT', 'NONE', 'RANK', 'TIME', 'CAUGHT', 'INTEL',
    "TONIGHT: THE HARBORMASTER'S TOWER.", 'PREPARING THE TOWER...', 'SMOKE', 'COMMON', 'RARE', 'LEGENDARY',
    'NIGHTS CLEARED:', 'BEST RANK:', 'M: SOUND', 'ARROWS: MOVE', 'SYNERGY:', 'RETURNED TO', 'NIGHT', 'STASH:',
    'COMMON AND RARE ONLY. IT STAYS THROUGH A LOST NIGHT.', 'ARROWS: CHOOSE', 'TAKE IT', 'KEEP IT', 'OR START: A NEW NIGHT',
    'NEXT', 'BACK', 'PRESS', 'CHOOSE', 'MOTION: FULL', 'MOTION: REDUCED', 'TOUCH: AUTO', 'TOUCH: ON', 'TOUCH: OFF',
    'PULL', 'SWING',
    // nl-lark: the compact pause menu, the CONTROLS page, the layout and grapple settings
    'RESUME', 'QUIT TO TITLE', 'CONTROLS', 'LAYOUT: COMPACT', 'LAYOUT: CLASSIC', 'GRAPPLE: SWING', 'GRAPPLE: PULL',
    'SELECT OR MENU: QUIT TO TITLE', 'LARK', 'LARK: RUN', ...helpStrings(),
    // nl-lark r3: SWOOSH (the Lark confirm while planning), the SETTINGS page, the touch quit confirm
    // (r7: the plan prompt names the Lark button per device, e.g. SHIFT: SWOOSH / LT: SWOOSH)
    'SWOOSH', 'LARK: SWOOSH', 'SHIFT: SWOOSH', 'LT: SWOOSH', 'TAP: SWOOSH', 'SETTINGS', 'BACK', 'SOUND: ON', 'SOUND: OFF', 'QUIT? TAP AGAIN', 'TAP RESUME TO STAY',
    'ARROWS: MOVE  A: CHOOSE  B: BACK',
    // flavor balloons (js/balloon.js BALLOON_LINES): BATGUY only, a parody name
    "HEY, LOOK UP THERE! ISN'T THAT BATGUY?!",
    'DID YOU HEAR SOMETHING?',
    'PROBABLY JUST A BIRD... A BIG BIRD.',
    'WHO LEFT THE LAMP OUT?',
    "I DON'T GET PAID ENOUGH FOR THIS.",
    ...TITLE16_STRINGS, ...TITLE_BALLOON_LINES,
    // round 3: the Roost, moon shards, the Moonrise bar
    'THE ROOST', 'SPEND MOON SHARDS. THEY STAY WITH YOU, WIN OR LOSE.', 'NOW:', 'NEXT:', 'COMPLETE', 'SHARDS: 0', 'MOON SHARDS TONIGHT: 0', 'MOONRISE', 'CHAIN X9', '+9', '!?', '10.0',
    // round 3 pass 2: LEVEL SELECT, the docks' cards, every live story line
    'LEVEL SELECT', 'OPEN EVERYTHING: ON', 'OPEN EVERYTHING: OFF', 'EVERY LEVEL, RIGHT NOW. RANKS STILL COUNT.', 'PREPARING THE DOCKS...', 'THE COLDWATER DOCKS ARE OPEN', 'ZONE 1', 'ZONE 2', 'RANK S',
    'CLEARED: 0', 'DOCKS CLEARED', 'START: THIS LEVEL AGAIN', ...storyStrings(), ...cutStrings(), ...CUT_HINTS, ...Object.values(PEOPLE).map((p) => p.name), ...ZONES.map((z) => z.name), ...LEVELS.flatMap((l) => [l.id, l.name, l.note, lockText(l.id)]),
    'MORE SHARDS FOR', 'YOU HAVE 0', 'B: THE ROOST', 'IS COMPLETE', LOCKED_TEXT, 'ARROWS: CHOOSE  A: BUY  B: BACK'];
  for (const u of UPGRADES) out.push(u.name, u.blurb, u.base, ...u.levels.map((l) => l.text));
  for (const p of POWERUPS) out.push(p.name, ...p.text);
  for (const r of RETURNED) out.push(r.name, r.owner, r.line, `TAKE BACK ${r.name}.`);
  for (const pg of REVEAL) out.push(pg.who, ...pg.lines);
  return out;
}

export function drawGame(ctx, game, sheets = null, opts = {}) {
  iconSheets = sheets;
  const dev = opts.device || 'key';
  ctx.imageSmoothingEnabled = false;
  const s = game.screen;
  if (s === 'play' || s === 'pause' || s === 'perch') {
    drawRoom(ctx, game, sheets, opts);
    if (s === 'pause') drawPause(ctx, game, dev);
    if (s === 'perch') drawPerch(ctx, game, dev);
    return;
  }
  fill(ctx, C.sky);
  if (s === 'title') drawTitle(ctx, game, dev, sheets, !!opts.touchShown);
  else if (s === 'cut') drawCut(ctx, game.cut, sheets, { dev: opts.touchShown && dev === 'key' ? 'touch' : dev, still: game.reducedMotion() });
  else if (s === 'settings' || s === 'story') drawSettings(ctx, game, dev);
  else if (s === 'roost') drawRoost(ctx, game, dev);
  else if (s === 'levels') drawLevels(ctx, game, dev);
  else if (s === 'shelf') drawShelf(ctx, game, dev);
  else if (s === 'controls') drawControlsPage(ctx, game, dev);
  else if (s === 'card') drawCard(ctx, game, dev, sheets);
  else if (s === 'over') drawOver(ctx, game, dev);
  else if (s === 'reveal') drawReveal(ctx, game, dev, sheets);
  else if (s === 'end') drawEnd(ctx, game, dev, sheets);
  else if (s === 'stash') drawStash(ctx, game, dev);
}

function drawTitle(ctx, game, dev, sheets, touch) {
  if (hasTitle16(sheets)) {
    const menu = game.menu();
    drawTitle16(ctx, { menu, sel: game.sel, y0: TITLE_MENU_Y0, row: titleMenuRow(menu.length), clears: game.save.clears, shards: game.save.shards || 0, dev, touch, time: game.steps * FIXED_DT, still: game.reducedMotion(), balloon: game.titleBalloon }, sheets);
    return;
  }
  const key = sheets && sheets['title-key-art'];
  const logo = sheets && sheets['title-logo'];
  if (key && key.img) blitFrame(ctx, key, 0, 0, 0);
  else if (sheets) { // no art at all: blocks. While it loads (no sheets yet): only the name and the menu
    ctx.fillStyle = P.NV0; ctx.fillRect(0, 190, VIEW_W, 80);
    ctx.fillStyle = P.SL1; ctx.fillRect(330, 60, 60, 140); ctx.fillRect(350, 40, 20, 20);
    ctx.fillStyle = P.LG3; ctx.fillRect(356, 48, 8, 6);
  }
  if (logo && logo.img) blitFrame(ctx, logo, 0, (logo.anchor && logo.anchor[0]) || 20, (logo.anchor && logo.anchor[1]) || 20);
  else center(ctx, 'NIGHT LARK', 40, C.hud, 4);
  const menu = game.menu(); const row = titleMenuRow(menu.length);
  menu.forEach((m, i) => {
    const sel = i === game.sel;
    drawText(ctx, `${sel ? '> ' : '  '}${m}`, 140, TITLE_MENU_Y0 + i * row, sel ? P.IX1 : C.hudDim, 2);
  });
  drawText(ctx, `NIGHTS CLEARED: ${game.save.clears}  SHARDS: ${game.save.shards || 0}`, 8, VIEW_H - 22, C.hudDim, 1);
  drawText(ctx, `ARROWS: MOVE  ${A(dev)}: CHOOSE  M: SOUND`, 8, VIEW_H - 12, C.hudDim, 1);
  // r3b: a street-level balloon from below, tail down; lower-right so it misses the menu and footer
  if (game.titleBalloon) drawTitleBalloon(ctx, game.titleBalloon, { reducedMotion: game.reducedMotion() });
}

/** nl-lark r3: the SETTINGS page (rows moved off the title). Same rows, pitch and hit test as
 *  the title list (titleMenuHit), so a tap works the same; BACK is the last row. */
function drawSettings(ctx, game, dev) {
  fill(ctx, P.NV0);
  center(ctx, game.screen === 'story' ? 'STORY' : 'SETTINGS', 40, C.hud, 3);
  if (game.screen === 'story' && game.menu().length < 2) center(ctx, 'NOTHING TO TELL YET', 74, C.hudDim, 1);
  const menu = game.menu(); const row = titleMenuRow(menu.length);
  menu.forEach((m, i) => {
    const sel = i === game.sel;
    drawText(ctx, `${sel ? '> ' : '  '}${m}`, 140, TITLE_MENU_Y0 + i * row, sel ? P.IX1 : C.hudDim, 2);
  });
  drawText(ctx, `ARROWS: MOVE  ${A(dev)}: CHOOSE  ${promptText('{B}', dev)}: BACK`, 8, VIEW_H - 12, C.hudDim, 1);
}

/** nl-lark: the CONTROLS page from SETTINGS: the map for this layout and device. */
function drawControlsPage(ctx, game, dev) {
  fill(ctx, P.NV0);
  // r5: the button map on the left, every move on the right
  drawControlsHelp(ctx, game.layout(), dev, 12, 16);
  drawMovesHelp(ctx, game.layout(), dev, 240, 16, { w: 236 });
  drawText(ctx, `${A(dev)}: BACK`, 8, VIEW_H - 12, C.hudDim, 1);
}

/** Round 3: THE ROOST, the upgrade shop (game.js 'roost'). One row per upgrade: icon, name, level
 *  pips, what it does now, what the next level does and its cost; then BACK. */
export const ROOST = Object.freeze({ y0: 36, row: 27, w: 456 });
const roostX = (viewW = VIEW_W) => Math.round((viewW - ROOST.w) / 2);
/** The row under a canvas tap, or -1. */
export function roostHit(x, y, count, viewW = VIEW_W) {
  const i = Math.floor((y - ROOST.y0) / ROOST.row); const x0 = roostX(viewW);
  return x >= x0 && x < x0 + ROOST.w && i >= 0 && i < count ? i : -1;
}
function drawRoost(ctx, game, dev) {
  fill(ctx, P.NV0);
  const x0 = roostX(); const s = game.save; const shards = s.shards || 0;
  drawText(ctx, 'THE ROOST', x0, 8, C.hud, 2);
  drawText(ctx, 'SPEND MOON SHARDS. THEY STAY WITH YOU, WIN OR LOSE.', x0, 24, C.hudDim, 1);
  const n = String(shards); drawText(ctx, n, x0 + ROOST.w - n.length * 12, 8, P.MN1, 3); drawShard(ctx, x0 + ROOST.w - n.length * 12 - 14, 12);
  game.roostMenu().forEach((id, i) => {
    const y = ROOST.y0 + i * ROOST.row; const sel = i === game.sel;
    if (id === 'BACK') { drawText(ctx, `${sel ? '> ' : '  '}BACK`, x0 + 4, y + 5, sel ? P.IX1 : C.hudDim, 2); return; }
    const u = UPGRADES[i]; const lv = levelOf(s.upgrades, id); const next = nextLevel(s.upgrades, id); const can = canBuy(s, id);
    box(ctx, x0, y, ROOST.w, ROOST.row - 2, sel ? P.IX1 : P.UI1, sel ? P.NV2 : C.overlay);
    ctx.save(); ctx.translate(x0 + 6, y + 4); ctx.scale(2, 2); drawUpgradeIcon(ctx, id, 0, 0, sel ? 'on' : lv ? 'idle' : 'off'); ctx.restore();
    const open = upgradeOpen(s, id);
    drawText(ctx, u.name, x0 + 32, y + 4, !open ? C.hudDim : sel ? C.hud : C.prompt, 2);
    u.levels.forEach((_, k) => { ctx.fillStyle = k < lv ? P.PL2 : P.UI2; ctx.fillRect(x0 + 136 + k * 12, y + 5, 9, 6); if (k >= lv) { ctx.fillStyle = P.UI0; ctx.fillRect(x0 + 137 + k * 12, y + 6, 7, 4); } });
    drawText(ctx, `NOW: ${lv ? u.levels[lv - 1].text : u.base}`, x0 + 32, y + 17, lv ? P.PL2 : C.hudDim, 1);
    if (!next) { drawText(ctx, 'COMPLETE', x0 + ROOST.w - 38, y + 10, P.PL2, 1); return; }
    drawText(ctx, open ? `NEXT: ${next.text}` : LOCKED_TEXT, x0 + 212, y + 17, sel ? C.hud : C.hudDim, 1);
    const c = String(next.cost); drawShard(ctx, x0 + ROOST.w - 18 - c.length * 8, y + 5); drawText(ctx, c, x0 + ROOST.w - 6 - c.length * 8, y + 4, can ? P.MN1 : P.UI2, 2);
  });
  const note = game.roostNote;
  if (note) { const w = note.text.length * 4; const x = Math.round(VIEW_W / 2 - w / 2 + 30); drawText(ctx, note.text, x, ROOST.y0 + UPGRADES.length * ROOST.row + 8, note.ok ? P.PL2 : C.hud, 1); }
  drawText(ctx, `ARROWS: CHOOSE  ${A(dev)}: BUY  ${promptText('{B}', dev)}: BACK`, x0, VIEW_H - 10, C.hudDim, 1);
}

/** Round 3 pass 2: LEVEL SELECT (game.js 'levels'). The levels under their zone's name, then the switch and BACK. */
const LEVELS_W = 420; const LEVELS_H = 25;
const levelsX = (viewW = VIEW_W) => Math.round((viewW - LEVELS_W) / 2);
/** Top of row i: the zone names sit in the gaps over rows 0 and 1. */
export const levelsRowY = (i) => (i === 0 ? 40 : 66 + i * 27 - 15) + (i > 4 ? 4 : 0);
/** The row under a canvas tap, or -1. */
export function levelsHit(x, y, count, viewW = VIEW_W) {
  const x0 = levelsX(viewW); if (x < x0 || x >= x0 + LEVELS_W) return -1;
  for (let i = 0; i < count; i++) if (y >= levelsRowY(i) && y < levelsRowY(i) + LEVELS_H) return i;
  return -1;
}
function drawLevels(ctx, game, dev) {
  fill(ctx, P.NV0);
  const x0 = levelsX(); drawText(ctx, 'LEVEL SELECT', x0, 8, C.hud, 2);
  game.levelsMenu().forEach((id, i) => {
    const y = levelsRowY(i); const sel = i === game.sel;
    if (id === 'BACK') { drawText(ctx, `${sel ? '> ' : '  '}BACK`, x0 + 4, y + 6, sel ? P.IX1 : C.hudDim, 2); return; }
    if (id === 'OPEN') {
      drawText(ctx, `${sel ? '> ' : '  '}OPEN EVERYTHING: ${game.allOpen() ? 'ON' : 'OFF'}`, x0 + 4, y + 6, sel ? P.IX1 : C.hudDim, 2);
      drawText(ctx, 'EVERY LEVEL, RIGHT NOW. RANKS STILL COUNT.', x0 + 238, y + 9, C.hudDim, 1); return;
    }
    const l = levelById(id); const open = game.isOpen(id); const z = ZONES[l.zone - 1];
    if (z.levels[0] === id) drawText(ctx, z.levels.length > 1 ? `ZONE ${z.id}  ${z.name}` : `ZONE ${z.id}`, x0, y - 9, l.zone === 1 ? P.LG2 : P.SW1, 1); // home's amber, the Company's cold light
    box(ctx, x0, y, LEVELS_W, LEVELS_H, sel ? P.IX1 : P.UI1, sel ? P.NV2 : C.overlay);
    drawText(ctx, id, x0 + 8, y + 8, open ? (sel ? P.IX1 : C.hud) : P.UI2, 2);
    drawText(ctx, l.name, x0 + 40, y + 5, open ? (sel ? C.hud : C.prompt) : P.UI2, 2);
    drawText(ctx, open ? l.note : lockText(id), x0 + 40, y + 17, sel ? C.prompt : C.hudDim, 1);
    const right = !open ? '' : l.zone === 1 ? `CLEARED: ${game.save.clears}` : game.save.levels?.[id] ? `RANK ${game.save.levels[id]}` : '';
    drawText(ctx, right, x0 + LEVELS_W - 8 - right.length * 4, y + 10, P.PL2, 1);
  });
  const n = game.levelsNote; if (n) drawText(ctx, n.text, x0 + LEVELS_W - n.text.length * 8, 8, n.ok ? P.PL2 : C.hud, 2);
  drawText(ctx, `ARROWS: MOVE  ${A(dev)}: CHOOSE  ${promptText('{B}', dev)}: BACK`, x0, VIEW_H - 10, C.hudDim, 1);
}

function drawShelf(ctx, game, dev) {
  center(ctx, 'THE RETURNED SHELF', 16, C.hud, 2);
  RETURNED.forEach((r, i) => {
    const y = 48 + i * 40;
    const got = game.save.returned.includes(r.id);
    ctx.fillStyle = got ? P.TB2 : P.UI1; ctx.fillRect(40, y + 22, 400, 3);
    if (got) {
      ctx.fillStyle = P.PX3; ctx.fillRect(52, y + 6, 14, 16);
      drawText(ctx, r.name, 80, y + 4, C.hud, 2);
      drawText(ctx, `RETURNED TO ${r.owner}`, 80, y + 22 - 8 + 0, C.hudDim, 1);
    } else drawText(ctx, '? ? ?', 80, y + 4, C.hudDim, 2);
  });
  drawText(ctx, `${A(dev)}: BACK`, 8, VIEW_H - 12, C.hudDim, 1);
}

function drawCard(ctx, game, dev, sheets) {
  const lv = levelById(game.level); // null: a night in the tower
  const target = game.run ? game.run.target : null;
  const pic = nightCard(game.level, game.save.clears); const y = drawNightCard(ctx, pic, sheets, game.steps * FIXED_DT, game.reducedMotion());
  if (y !== null) { // the picture over its words
    const say = (txt, dy, col, scale) => center(ctx, txt, y + dy, col, scale);
    drawText(ctx, lv ? `${ZONES[lv.zone - 1].name}  ${lv.id}` : `NIGHT ${game.seed}`, 8, 7, lv ? P.SW1 : C.hudDim, 1);
    if (game.save.stash) { const p = byId(game.save.stash); const t = `STASH: ${p.name}`; const x = VIEW_W - t.length * 4 - 8; icon(ctx, p.id, x - 10, 6); drawText(ctx, t, x, 7, C.hud, 1); }
    say(pic.text, 8, P.SL5, 1); say(lv ? lv.name : CARDS[1].start, 20, C.hud, 2);
    if (lv) say(lv.card.start, 40, P.IX1, 2); else if (target) say(`TAKE BACK ${target.name}.`, 40, P.IX1, 2);
    if (!game.tower) say(lv ? 'PREPARING THE DOCKS...' : 'PREPARING THE TOWER...', 68, C.hudDim, 1); else if (game.t > 0.3) say(`PRESS ${A(dev)}`, 66, C.hud, 2);
    return;
  }
  // without the art: words on the night
  fill(ctx, P.NV0);
  center(ctx, lv ? `${ZONES[lv.zone - 1].name}  ${lv.id}` : `NIGHT ${game.seed}`, 50, lv ? P.SW1 : C.hudDim, 1);
  center(ctx, lv ? lv.name : CARDS[1].start, 80, C.hud, 2);
  if (lv) center(ctx, lv.card.start, 110, P.IX1, 2);
  if (target) center(ctx, `TAKE BACK ${target.name}.`, 110, P.IX1, 2);
  if (game.save.stash) {
    const p = byId(game.save.stash);
    const t = `STASH: ${p.name}`;
    const x = Math.round(VIEW_W / 2 - (t.length * 4 + 10) / 2);
    icon(ctx, p.id, x, 149); drawText(ctx, t, x + 10, 150, C.hud, 1);
  }
  if (!game.tower) center(ctx, lv ? 'PREPARING THE DOCKS...' : 'PREPARING THE TOWER...', 200, C.hudDim, 1);
  else if (game.t > 0.3) center(ctx, `PRESS ${A(dev)}`, 200, C.hud, 2);
}

function drawRoom(ctx, game, sheets, opts) {
  const w = game.world; const r = game.run;
  render(ctx, w, sheets, { ...opts, paused: false, story: game.screen === 'play' ? game.story : null, storyLow: !!game.toast });
  const cam = cameraFor(w); const T = TILE_PX;
  if (opts.fx) { const o = opts.fx.offset(); cam.x += o.x; cam.y += o.y; } // M5 shake, same as render()
  // smoke clouds
  for (const c of w.smokes || []) {
    ctx.globalAlpha = 0.55 * Math.min(1, c.t / 0.5); ctx.fillStyle = P.FX2;
    ctx.beginPath(); ctx.arc(c.x * T - cam.x, c.y * T - cam.y, c.r * T, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  // the cloak: a dark ring round her
  if (w.cloaked) {
    ctx.globalAlpha = 0.6; ctx.strokeStyle = P.PR0; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(w.x * T - cam.x, (w.y - 0.5) * T - cam.y, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // HUD: power-ups after the feathers, smoke left, floor
  let x = 6 + Math.max(w.maxFeathers, w.feathers) * 14;
  for (const id of r.held) { icon(ctx, id, x, 4); x += 9; }
  if (w.smoke > 0) { drawText(ctx, `SMOKE ${w.smoke}`, x + 4, 5, C.hud, 1); }
  // barks over the watcher
  if (game.bark && w.phase === 'play') {
    const src = game.bark.src;
    const bx = src ? src.x * T - cam.x : VIEW_W / 2;
    const by = src ? ((src.floorY ?? src.y) - 2.4) * T - cam.y : HUD_H + 20;
    const t = game.bark.text; const bw = t.length * 4;
    ctx.fillStyle = C.promptBg; ctx.fillRect(Math.round(bx - bw / 2 - 3), Math.round(by - 2), bw + 5, 10);
    drawText(ctx, t, Math.round(bx - bw / 2), Math.round(by), C.hud, 1);
  }
  if (game.toast) {
    const t = game.toast.text; const tw = t.length * 8;
    ctx.fillStyle = C.promptBg; ctx.fillRect(VIEW_W / 2 - tw / 2 - 6, HUD_H + 8, tw + 12, 20);
    center(ctx, t, HUD_H + 12, P.IX1, 2);
  }
}

function drawPause(ctx, game, dev) {
  fill(ctx, C.overlay, 0.75);
  center(ctx, 'PAUSED', 30, C.hud, 3);
  const r = game.run;
  const rows = game.pauseMenu();
  rows.forEach((m, i) => {
    const sel = i === game.sel;
    const label = game.quitArmed && m === 'QUIT TO TITLE' ? 'QUIT? TAP AGAIN' : m;
    const hi = sel || (game.quitArmed && m === 'QUIT TO TITLE');
    drawText(ctx, `${sel ? '> ' : '  '}${label}`, PAUSE_MENU_X0, PAUSE_MENU_Y + i * PAUSE_MENU_ROW, hi ? P.IX1 : C.hudDim, 1);
  });
  const heldY = PAUSE_MENU_Y + rows.length * PAUSE_MENU_ROW + 10;
  drawText(ctx, 'HELD:', 40, heldY, C.hudDim, 1);
  if (!r.held.length) drawText(ctx, 'NOTHING YET', 40, heldY + 14, C.hudDim, 1);
  r.held.forEach((id, i) => {
    const p = byId(id); const y = heldY + 14 + i * 18;
    icon(ctx, id, 40, y);
    drawText(ctx, p.name, 52, y, tierCol(p.tier, 2), 1);
    drawText(ctx, `${p.text[0]} ${p.text[1]}`, 52, y + 8, C.hudDim, 1);
  });
  UPGRADES.filter((u) => levelOf(r.upgrades, u.id)).forEach((u, i) => { // round 3: what the Roost gave her
    drawUpgradeIcon(ctx, u.id, 40 + i * 34, 228, 'on'); drawText(ctx, `X${levelOf(r.upgrades, u.id)}`, 52 + i * 34, 230, P.PL2, 1);
  });
  activeSynergies(r.held).forEach((sy, i) => drawText(ctx, `SYNERGY: ${sy.name} - ${sy.text}`, 40, 200 + i * 10, P.PL2, 1));
  // the current layout's map for this device stays on the right
  drawControlsHelp(ctx, game.layout(), dev, 262, 64, { w: 212 });
  drawText(ctx, `ARROWS: CHOOSE  ${A(dev)}: PICK`, 40, VIEW_H - 26, C.hudDim, 1);
  if (game.layout() === 'classic') {
    drawText(ctx, dev === 'key' ? 'START: RESUME   SELECT: QUIT TO TITLE' : 'START: RESUME   SELECT OR MENU: QUIT TO TITLE', 40, VIEW_H - 16, C.hudDim, 1);
  } else {
    drawText(ctx, dev === 'key' ? 'START: RESUME' : 'SELECT OR MENU: QUIT TO TITLE', 40, VIEW_H - 16, C.hudDim, 1);
  }
  drawQuitConfirm(ctx, game);
}

/** nl-lark r3: the touch quit confirm, over the right half of the hint band (where the 2nd tap goes). */
export const QUIT_CONFIRM_TEXT = 'QUIT? TAP AGAIN';
function drawQuitConfirm(ctx, game) {
  if (!game.quitArmed) return;
  const t = QUIT_CONFIRM_TEXT; const tw = t.length * 8;
  const x = Math.round(VIEW_W * 0.75 - tw / 2); const y = VIEW_H - PAUSE_HINT_BAND + 2;
  box(ctx, x - 6, y - 4, tw + 12, 22, P.IX1, C.promptBg);
  drawText(ctx, t, x, y + 1, P.IX1, 2);
  const s = 'TAP RESUME TO STAY'; drawText(ctx, s, Math.round(VIEW_W * 0.25 - s.length * 2), VIEW_H - 8, C.hud, 1);
}

function drawPerch(ctx, game, dev) {
  fill(ctx, C.overlay, 0.8);
  center(ctx, 'THE PERCH: TAKE ONE', 24, C.hud, 2);
  const n = game.offer.length; const cw = 140; const gap = 12;
  const x0 = Math.round(VIEW_W / 2 - (n * cw + (n - 1) * gap) / 2);
  game.offer.forEach((id, i) => {
    const p = byId(id); const x = x0 + i * (cw + gap); const y = 60; const sel = i === game.sel;
    box(ctx, x, y - (sel ? 6 : 0), cw, 140, sel ? tierCol(p.tier, 2) : tierCol(p.tier, 0));
    const yy = y - (sel ? 6 : 0);
    ctx.fillStyle = tierCol(p.tier, 1); ctx.fillRect(x + 1, yy + 1, cw - 2, 14);
    drawText(ctx, TIERS[p.tier].name, x + 6, yy + 5, C.overlay, 1);
    ctx.save(); ctx.translate(x + cw / 2 - 10, yy + 26); ctx.scale(3, 3); icon(ctx, id, 0, 0); ctx.restore();
    drawText(ctx, p.name, Math.round(x + cw / 2 - p.name.length * 4), yy + 60, C.hud, 2);
    p.text.forEach((l, k) => drawText(ctx, l, Math.round(x + cw / 2 - l.length * 2), yy + 84 + k * 10, C.hudDim, 1));
    const sy = activeSynergies([...game.run.held, id]).filter((s) => s.needs.includes(id));
    sy.forEach((s, k) => drawText(ctx, `SYNERGY: ${s.name}`, Math.round(x + cw / 2 - (9 + s.name.length) * 2), yy + 112 + k * 10, P.PL2, 1));
  });
  center(ctx, `ARROWS: CHOOSE   ${A(dev)}: TAKE IT`, VIEW_H - 24, C.hud, 1);
}

/** What tonight paid, and what she has now (the night is already banked: run.js finishNight). */
function shardLine(ctx, game, y) {
  const t = `MOON SHARDS TONIGHT: ${nightShards(game.run)}   YOU HAVE ${game.save.shards || 0}`; const x = Math.round(VIEW_W / 2 - t.length * 2);
  drawShard(ctx, x - 12, y - 1); drawText(ctx, t, x, y, P.MN1, 1);
}

function drawOver(ctx, game, dev) {
  fill(ctx, C.overlay);
  center(ctx, 'NIGHT OVER', 70, C.hud, 3);
  center(ctx, `CAUGHT ${game.run.catches} TIMES`, 110, C.hudDim, 1);
  if (game.save.stash) center(ctx, `THE STASH STAYS: ${byId(game.save.stash).name}`, 130, C.hudDim, 1);
  shardLine(ctx, game, 146);
  if (game.t >= TUNING.nightOverDelay) { center(ctx, `${A(dev)} OR START: ${game.run.level ? 'THIS LEVEL AGAIN' : 'A NEW NIGHT'}   SELECT: TITLE`, 170, C.hud, 1); center(ctx, `${promptText('{B}', dev)}: THE ROOST`, 184, P.MN1, 1); }
}

/** The reveal, page by page: the 16-bit stage (cutscene-draw.js), or without that art plain figures. */
function drawReveal(ctx, game, dev, sheets) {
  fill(ctx, P.NV0);
  const pg = REVEAL[Math.min(game.reveal, REVEAL.length - 1)];
  if (drawRevealStage(ctx, Math.min(game.reveal, REVEAL.length - 1), game.t, sheets, game.reducedMotion())) {
    const y = VIEW_H - 56; if (pg.who) center(ctx, pg.who, y + 5, P.SL5, 1);
    pg.lines.forEach((l, i) => center(ctx, l, y + 15 + i * 14, pg.unmask || pg.who === 'THE LARK' ? P.WL1 : C.hud, 2));
    if (game.t > 0.4) { const t = nextHint(dev); drawText(ctx, t, VIEW_W - t.length * 4 - 32, VIEW_H - 9, C.hudDim, 1); }
    return;
  }
  // the Lark: purple cloak, lavender front, the mask (off once unmasked)
  const unmasked = REVEAL.findIndex((p) => p.unmask) <= game.reveal;
  const lx = pg.stinger ? 120 : VIEW_W / 2 - 24; const ly = 60;
  const portrait = iconSheets && iconSheets['wren-portrait'];
  if (unmasked && portrait && portrait.img) {
    // DRAFT: Brook flagged wren-portrait as a best-guess hood-down Wren.
    blitFrame(ctx, portrait, 0, lx, ly);
  } else {
    ctx.fillStyle = C.lark; ctx.fillRect(lx, ly, 48, 96);
    ctx.fillStyle = C.larkFront; ctx.fillRect(lx + 12, ly + 36, 24, 52);
  }
  ctx.fillStyle = unmasked ? P.WS2 : C.larkMask; ctx.fillRect(lx + 8, ly + 12, 32, 12);
  ctx.fillStyle = unmasked ? P.WS0 : C.larkGlint; ctx.fillRect(lx + 14, ly + 16, 4, 4); ctx.fillRect(lx + 30, ly + 16, 4, 4);
  if (pg.stinger) { // two watchmen, gaping
    for (const gx of [300, 350]) {
      ctx.fillStyle = C.guard; ctx.fillRect(gx, ly + 24, 30, 72);
      ctx.fillStyle = C.guardCap; ctx.fillRect(gx - 2, ly + 20, 34, 6);
    }
  }
  if (pg.who) center(ctx, pg.who, 176, C.hudDim, 1);
  pg.lines.forEach((l, i) => center(ctx, l, 190 + i * 20, C.hud, 2));
  if (game.t > 0.4) drawText(ctx, `${A(dev)}: NEXT`, VIEW_W - 60, VIEW_H - 12, C.hudDim, 1);
}

function drawEnd(ctx, game, dev, sheets) {
  const r = game.run; const item = r.target; const lv = levelById(r.level);
  fill(ctx, P.NV0); drawBehind(ctx, lv ? (lv.id === '2-4' ? 'map' : 'dark') : 'river', sheets, game.steps * FIXED_DT * 0.2, game.reducedMotion());
  center(ctx, lv ? `${ZONES[lv.zone - 1].name}  ${lv.id}` : `RETURNED TO ${item.owner}`, 18, C.hudDim, 1);
  center(ctx, lv ? lv.name : item.name, 32, C.hud, 2);
  if (!lv) center(ctx, `"${item.line}"`, 56, P.IX1, 1);
  const rank = rankFor(r.catches, r.motes, r.totalMotes);
  drawText(ctx, 'RANK', 80, 90, C.hudDim, 1);
  drawText(ctx, rank, 80, 104, rank === 'S' ? P.PL2 : C.hud, 8);
  const rows = [['TIME', fmtTime(r.time)], ['CAUGHT', String(r.catches)], ['INTEL', `${r.motes}/${r.totalMotes}`]];
  const best = lv ? game.save.levels?.[lv.id] : game.save.bestRankBySeed[r.seed];
  if (best) rows.push(['BEST RANK:', best]);
  rows.forEach(([k, v], i) => { drawText(ctx, k, 220, 96 + i * 20, C.hudDim, 1); drawText(ctx, v, 310, 92 + i * 20, C.hud, 2); });
  center(ctx, (lv ? lv.card : CARDS[1]).end, 196, C.hud, 2);
  shardLine(ctx, game, 220);
  if (game.t > 0.6) center(ctx, `PRESS ${A(dev)}   ${promptText('{B}', dev)}: THE ROOST`, 244, C.hudDim, 1);
}

function drawStash(ctx, game, dev) {
  center(ctx, 'THE STASH: KEEP ONE FOR NEXT NIGHT', 24, C.hud, 2);
  center(ctx, 'COMMON AND RARE ONLY. IT STAYS THROUGH A LOST NIGHT.', 46, C.hudDim, 1);
  game.stashOptions().forEach((id, i) => {
    const y = 70 + i * 20; const sel = i === game.sel;
    if (id) { icon(ctx, id, 150, y + 3); drawText(ctx, byId(id).name, 164, y, sel ? P.IX1 : C.hud, 2); }
    else drawText(ctx, 'NONE', 164, y, sel ? P.IX1 : C.hudDim, 2);
    if (sel) drawText(ctx, '>', 134, y, P.IX1, 2);
  });
  center(ctx, `ARROWS: CHOOSE   ${A(dev)}: KEEP IT`, VIEW_H - 16, C.hud, 1);
}
