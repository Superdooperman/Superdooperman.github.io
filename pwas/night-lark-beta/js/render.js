// Placeholder renderer: coloured rects at the 480x270 logical frame, in locked-palette colours.
// Physics is in tiles; render converts to pixels with TILE_PX. It is not the only place that
// does: the other draw modules (fx, skyline, wren, draw-sprites, zoom), main.js's pointer
// picking and a few px-valued rules (mini-tower reveal, feel) do too.
// M2: lamp pools (edge at the hide radius), cones (SW0 fill, edge lerps SW1 -> AR3 with the
// meter), searchlight beams, the meter over the watcher who sees her, the grace "!", the search
// "?", the catch bark, the hidden look (hide pose / desat), the feathers HUD and the NIGHT OVER card.
import { VIEW_W, VIEW_H, HUD_H, TILE_PX, TUNING, HEALTH, FEELFIX, FEELFIX2, CAUGHT_BARK, NOISE } from './config.js';
import { tileAt, isStandable, isWood, isGrating, isBoard } from './level.js';
import { drawBoardTile } from './board-draw.js';
import { promptText } from './prompts.js';
import { PLACEHOLDER as C, PALETTE, drawSprite, drawFrame, drawFrameBox, hexToRgb, ART_SCALE, rimSilhouette, tintSilhouette, haloSheet, haloOfRotated, HALO_PAD } from './art.js';
import { ends as tlineEnds } from './tline.js';
import { hasWren, wrenPose, ropeOriginFor, drawGripFrame, drawRotatedFrame, engineCloak } from './wren.js';
import { eyeOf, guardAwareness } from './stealth.js';
import { drawText } from './font.js';
import { beamPolygon } from './los.js';
import { drawFacade, drawPieces, drawProps, drawArchAnchor, drawGrating, drawSetpieces, drawGlimmerSight, drawDazed, boxCovered, drawGlimmerCover } from './kit/draw.js';
import { drawBackdrop, drawLighting, drawCloak, drawRope, drawLarkLight, drawParticles, drawFlash, drawRekindleEmbers, drawRestoreSparks, restoreSwellAlpha, inColdLight, warmHaloAlpha, warmRimSide, coldRimSide } from './fx.js';
import { drawSkyline, drawFrontParallax } from './skyline.js';
import { hasScene16, sheetsFor, drawBackdrop16, drawRoom16, drawPuddles16 } from './scene16.js';
import {
  drawHarborTile, drawLampSprite, drawPickupSprite, drawGuardSprite, drawGrappleMarker,
  drawReticleSprite, gunHookPx, drawHookHead, drawSearchlightProp, drawHudBand, drawFeathers,
  drawMoonPieces, drawMiniTowers, drawPowerupIcon,
} from './draw-sprites.js';
import { feelLines, tuneLines } from './feel.js';
import { lookOf, zoomInfo } from './zoom.js';
import { drawLarkLayer, drawLarkMeter, updateLarkLook, larkLookOf } from './lark-draw.js';
import { drawControlsHelp } from './help.js';
import { drawBalloon } from './balloon.js';
import { drawStory, drawStoryScene } from './story.js';
import {
  drawMoonWash, drawMoonAura, drawAuraRim, drawGhosts, drawTowerBeacons, drawTowerArrow, fearLight, fearReach, tremble,
  drawCower, drawWarden, drawDrone, attackLean, drawAttack, drawGuardFear, drawFlares, drawFinisherMark, drawMoonBar, drawProgressHud, drawUpgradeFx, drawZipCue, drawFeatherStep,
} from './r3-draw.js';
import { isDrone } from './enemies.js';
import { guardOut } from './setpiece.js';

const hempRope = PALETTE.WH1; // Wren's live rope (no-fx path), the art's hemp ramp

/** Hidden look (STYLE-GUIDE §4 / crouch-hide §6.1): solid draw from sheet.dim
 *  (value ×0.5 + 50% desat, built at load like sheet.lit). Never globalAlpha 0.5.
 *  Returns the image to blit, or null to keep the caller's default. */
function hiddenImg(sheet, world, pose, coil) {
  const want = (pose && pose.hideDim) || (world && world.hidden);
  if (!want || !sheet) return null;
  if (coil === false) return sheet.dimNoCoil || sheet.dim || null;
  return sheet.dim || null;
}


/** Camera in logical px (v1 Tt adapted): look ahead in the facing direction, clamp to the
 *  room, and centre (letterbox) when the room is smaller than the view. M3: the top hud px of
 *  the screen are the HUD strip, so the playfield is the view below it (480x256 for a 30x16
 *  room, which then fills it exactly). Screen y = world px - cam.y. */
// Fall look-ahead (swing-feel, Superdooperman 9:13 PM: "the camera looks ahead downward when she falls
// fast"). Render-only state, kept per world and eased once per drawn frame by updateFallLook();
// cameraFor just reads it, so the sim never sees it. Numbers: starts at FALL_LOOK.from tiles/s
// of falling, full at .full, shifts the view down by up to .max of the play height.
export const FALL_LOOK = Object.freeze({ from: 12, full: 32, max: 0.34, ease: 6 });
const fallLook = new WeakMap();
export function updateFallLook(world, dt = 1 / 60) {
  const vy = world.anchor ? 0 : world.vy;
  const target = Math.max(0, Math.min(1, (vy - FALL_LOOK.from) / (FALL_LOOK.full - FALL_LOOK.from)));
  const cur = fallLook.get(world) || 0;
  const k = Math.min(1, FALL_LOOK.ease * dt * (target > cur ? 1 : 0.6)); // in quick, out a little slower
  const next = cur + (target - cur) * k;
  fallLook.set(world, next < 1e-3 ? 0 : next);
  return next;
}

// Rise look (feel pass 1, G: "the camera must look upward during climbs"). Mirror of the fall
// look: rising faster than RISE_LOOK.from tiles/s (a jump off a line, a zip, a warp-pull) eases
// her lower on the screen, by up to .max of the play height, so the climb above is in view. In a
// room whose flow is 'up' (def.flow, the vertical section) she also sits at .flowAnchor instead
// of 0.62 at rest. Rooms no taller than the view are clamped, so neither changes them; the fall
// look is applied after and still wins when she drops.
export const RISE_LOOK = Object.freeze({ from: 6, full: 18, max: 0.2, ease: 4, flowAnchor: 0.7 });
const riseLook = new WeakMap();
export function updateRiseLook(world, dt = 1 / 60) {
  const target = Math.max(0, Math.min(1, (-world.vy - RISE_LOOK.from) / (RISE_LOOK.full - RISE_LOOK.from)));
  const cur = riseLook.get(world) || 0;
  const k = Math.min(1, RISE_LOOK.ease * dt * (target > cur ? 1 : 0.5)); // in, then out slowly (no bob on each swing)
  const next = cur + (target - cur) * k;
  riseLook.set(world, next < 1e-3 ? 0 : next);
  return next;
}
/** Where her feet sit down the play height (0 top .. 1 bottom), before the clamp. */
export function cameraAnchor(world) {
  const base = world.level?.flow === 'up' ? RISE_LOOK.flowAnchor : 0.62;
  return base + RISE_LOOK.max * (riseLook.get(world) || 0) - FALL_LOOK.max * (fallLook.get(world) || 0);
}

export function cameraFor(world, view = { w: VIEW_W, h: VIEW_H, hud: HUD_H }) {
  const hud = view.hud ?? 0;
  const playH = view.h - hud;
  const roomW = world.level.cols * TILE_PX;
  const roomH = world.level.rows * TILE_PX;
  // feel fix 1: the look-ahead is eased (zoom.js) toward the direction of travel, so a turn
  // never snaps the camera 48 px; legacy worlds keep the instant face * 24
  const lk = world.feelFix ? lookOf(world) : null;
  // whole logical px: then her drawn x relative to the screen never flickers 1 px while it eases
  const look = lk == null ? null : Math.round(lk);
  let cx = world.x * TILE_PX - view.w / 2 + (look ?? world.face * 24 * (TILE_PX / 16));
  let cy = world.y * TILE_PX - hud - playH * cameraAnchor(world);
  const lead = larkLookOf(world); // Lark Mode: lead toward the tagged points, then ease back (lark-draw.js)
  if (lead) { cx += Math.round(lead.x); cy += Math.round(lead.y); }
  cx = roomW <= view.w ? -(view.w - roomW) / 2 : Math.max(0, Math.min(roomW - view.w, cx));
  cy = roomH <= playH ? -hud - (playH - roomH) / 2 : Math.max(-hud, Math.min(roomH - view.h, cy));
  return { x: Math.round(cx) + 0, y: Math.round(cy) + 0 }; // +0: no -0 when centred
}

/** Footstep sound, as a ripple along the floor (feel pass 1 F; r5 F). Its reach is the hearing rule itself
 *  (stealth.noiseRadius: run > walk > sneak, a landing grows with the drop, Soft Soles halves them
 *  all), centred where hearing measures from: what you see is what a guard can hear (stone between
 *  halves it again). The sim spawns them (world.soundRings) on the step cadence; each fades over
 *  NOISE.ringLife. Drawn as dust, never as a circle (a circle reads as the edge of a light): loose
 *  1 px specks run out both ways along the floor she stepped on, slow down at the radius, lift a
 *  little and fade. Nothing is drawn past the floor's end. Reduced motion: only the newest, still, at
 *  its reach. Returns the sounds shown [{ x, y, r }] in screen px, r the hearing radius. Render only. */
export const SOUND_RING = Object.freeze({ alpha: 0.8, reducedAlpha: 0.35, tail: 14, specks: 12 });
const RING_COL = Object.freeze({ land: PALETTE.FX1, run: PALETTE.FX1, walk: PALETTE.FX0, sneak: PALETTE.FX0 });
/** The row of the floor under a sound (it starts at her middle), or -1 in the air. */
function soundFloor(world, g) {
  for (let r = Math.floor(g.y); r <= g.y + 1.6; r++) for (const dx of [0, -0.4, 0.4]) if (isStandable(world.level, Math.floor(g.x + dx), r, world.doorsOpen)) return r;
  return -1;
}
export function drawSoundRing(ctx, world, cam, T, reduced = false) {
  const list = world.soundRings || [];
  if (!list.length || world.phase !== 'play' || world.note) return [];
  const out = [];
  const rings = reduced ? list.slice(-1) : list;
  for (const g of rings) {
    const life = NOISE.ringLife;
    const k = reduced ? 1 : Math.max(0, 1 - g.t / life);
    const cx = Math.round(g.x * T - cam.x); const cy = Math.round(g.y * T - cam.y);
    const r = Math.max(1, Math.round(g.r * T));
    ctx.globalAlpha = (reduced ? SOUND_RING.reducedAlpha : SOUND_RING.alpha) * Math.sqrt(k);
    ctx.fillStyle = RING_COL[g.kind] || C.hud;
    const row = soundFloor(world, g);
    if (row >= 0) {
      const front = r * (reduced ? 1 : 1 - (1 - g.t / life) ** 3); const y = Math.round(row * T - cam.y);
      for (const side of [-1, 1]) for (let i = 0; i < SOUND_RING.specks; i++) {
        const u = i / SOUND_RING.specks; const d = Math.round(front - u * u * SOUND_RING.tail); if (d < 3) continue;
        if (!isStandable(world.level, Math.floor((cx + side * d + cam.x) / T), row, world.doorsOpen)) continue;
        const up = reduced ? 0 : Math.round(((i * 5) % 7) * 0.7 * (1 - k)); // the specks lift as they fade
        ctx.fillRect(cx + side * d, y - 1 - up, 1, 1);
      }
    }
    out.push({ x: cx, y: cy, r, kind: g.kind });
  }
  ctx.globalAlpha = 1;
  return out;
}

/** Render interpolation (feel fix 1): draw her between the last two sim steps, alpha = the
 *  loop's leftover accumulator / dt. world.px/py are the position at the start of the last step
 *  (sim.js). The world is restored before this returns; a jump of over 2 tiles (respawn, room
 *  change, teleport) is drawn where she is. */
export function withLerp(world, alpha, fn) {
  if (!world || !world.feelFix || alpha == null || world.px == null) return fn();
  const x = world.x; const y = world.y;
  const a = Math.max(0, Math.min(1, alpha));
  if (Math.abs(x - world.px) > 2 || Math.abs(y - world.py) > 2) return fn();
  world.x = world.px + (x - world.px) * a; world.y = world.py + (y - world.py) * a;
  try { return fn(); } finally { world.x = x; world.y = y; }
}

/** Speed trail (feel fix 1): grows with the chain, FEELFIX.trailPerChain points per level,
 *  sampled once per drawn frame. Render only. */
const trails = new WeakMap();
function stepTrail(world) {
  let t = trails.get(world); if (!t) { t = []; trails.set(world, t); }
  const n = (world.chain || 0) * FEELFIX.trailPerChain;
  if (n > 0 && !world.grounded) t.unshift({ x: world.x, y: world.center ? world.center() : world.y - 1 });
  else if (t.length) t.pop();
  if (t.length > n) t.length = Math.max(n, t.length - 2); // shrinks over a few frames, never pops
  return t;
}
function drawTrail(ctx, world, cam, t) {
  if (!t || t.length < 2) return;
  const T = TILE_PX;
  for (let i = 1; i < t.length; i++) {
    const k = 1 - i / t.length;
    ctx.globalAlpha = 0.15 + 0.55 * k;
    ctx.fillStyle = i < t.length / 3 ? PALETTE.WL2 : i < (2 * t.length) / 3 ? PALETTE.WL1 : PALETTE.WL0;
    const sz = k > 0.5 ? 2 : 1;
    ctx.fillRect(Math.round(t[i].x * T - cam.x) - (sz >> 1), Math.round(t[i].y * T - cam.y) - (sz >> 1), sz, sz);
  }
  ctx.globalAlpha = 1;
}

/** The room without the 16-bit scene: facade, lamp pools, tiles, platform pieces and the darkness. */
function drawRoomTiles(ctx, world, cam, sheets, kit, fx) {
  const T = TILE_PX; const L = world.level;
  drawFacade(ctx, L, cam, T, { w: VIEW_W, h: VIEW_H }, kit); // tower kit layer a (art only)
  // lamp pools: the visible edge is the hide-rule radius, so what you see is the rule
  for (const l of L.lamps) {
    const lx = l.x * T - cam.x; const ly = l.y * T - cam.y; const R = TUNING.hideLampRadius * T;
    ctx.globalAlpha = 0.16; ctx.fillStyle = C.lampPool;
    ctx.beginPath(); ctx.arc(lx, ly, R, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.5; ctx.strokeStyle = C.lampEdge; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(lx, ly, R - 0.5, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // columns past the room's sides are its stone walls (tileAt), drawn when the view is wider
  const c0 = Math.floor(cam.x / T); const c1 = Math.floor((cam.x + VIEW_W) / T);
  // feel fix 1 (zoom): a wide view also draws the rows above and below the room. Feel pass 1
  // (G, audit I9): they are drawn by the room's off-room rule (level.offRoom, through tileAt),
  // the same rule physics uses, so a stone ceiling is never drawn where she can jump through.
  // Open air (the default) shows the backdrop.
  const outRows = !!world.feelFix;
  const r0 = outRows ? Math.floor((cam.y + HUD_H) / T) : Math.max(0, Math.floor(cam.y / T));
  const r1 = outRows ? Math.floor((cam.y + VIEW_H) / T) : Math.min(L.rows - 1, Math.floor((cam.y + VIEW_H) / T));
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const ch = tileAt(L, c, r); const x = c * T - cam.x; const y = r * T - cam.y;
    if (isGrating(ch)) drawGrating(ctx, L, c, r, x, y, T, kit);
    else if (isBoard(ch)) drawBoardTile(ctx, L, c, r, x, y);
    else if (ch === '#' || ch === 's' || isWood(ch) || ch === 'b') {
      if (sheets && drawHarborTile(ctx, sheets, L, c, r, cam, T, world.doorsOpen)) continue;
      if (ch === '#' || ch === 's') {
        ctx.fillStyle = ch === 's' ? C.shadow : C.ground; ctx.fillRect(x, y, T, T);
        if (isStandable(L, c, r, world.doorsOpen)) { ctx.fillStyle = ch === 's' ? C.shadowTop : C.groundTop; ctx.fillRect(x, y, T, 2); }
      } else if (isWood(ch)) {
        const sh = ch === '~';
        ctx.fillStyle = sh ? C.shadowWood : C.wood; ctx.fillRect(x, y, T, 6);
        ctx.fillStyle = sh ? C.shadowWoodTop : C.woodTop; ctx.fillRect(x, y, T, 1);
        ctx.fillStyle = C.woodGap; ctx.fillRect(x + T - 1, y + 1, 1, 5);
      } else if (ch === 'b') { ctx.fillStyle = C.hideStone; ctx.fillRect(x + 1, y + 2, T - 2, T - 2); }
    } else if (ch === 'D' && !world.doorsOpen) {
      const door = sheets && sheets['door-locked'];
      if (door && door.img) { drawFrame(ctx, door, 0, x + 8, y + 48, 1); }
      else { ctx.fillStyle = C.door; ctx.fillRect(x + 2, y, T - 4, T); }
    } else if (ch === 'L') { // M4: a snuffed lamp (no longer in level.lamps) shows a dark glass
      const lamp = L.lamps.find((l) => Math.floor(l.x) === c && Math.floor(l.y) === r);
      if (lamp && kit && L.pieces && kit.cells['hanging-lantern']) continue; // the kit lantern art is the lamp
      if (lamp && drawLampSprite(ctx, sheets, lamp, cam, T, true)) continue;
      ctx.fillStyle = C.lampHousing; ctx.fillRect(x + 4, y + 2, 8, 2); ctx.fillStyle = lamp ? C.lamp : C.shadow; ctx.fillRect(x + 5, y + 4, 6, 5);
    }
  }
  drawPieces(ctx, L, cam, T, { w: VIEW_W, h: VIEW_H }, kit); // tower kit layer b art over its tiles
  if (sheets) drawMoonPieces(ctx, sheets, L, cam, T);
  if (fx) drawLighting(ctx, fx, world, cam); // darkness + light pools; rings, items, guards stay crisp on top
}

export function render(ctx, world, sheets = null, opts = {}) {
  sheets = sheetsFor(sheets, world.level); // Zone 2 has its own scene (art/docks16)
  const T = TILE_PX;
  const fx = opts.fx || null; // M5 look layers (fx.js); without it the M4 placeholder look is drawn
  if (!opts.still) { updateFallLook(world); updateRiseLook(world); updateLarkLook(world); }
  const cam = cameraFor(world);
  if (fx) { const o = fx.offset(); cam.x += o.x; cam.y += o.y; }
  const L = world.level;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = C.sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const s16 = hasScene16(sheets); // the 16-bit scene: parallax, room art and light in one pass (scene16.js)
  if (s16) drawBackdrop16(ctx, sheets.scene16, world, cam, fx && !fx.reduced ? fx.time : 0);
  else if (sheets) drawSkyline(ctx, sheets, world, cam);
  else if (fx) drawBackdrop(ctx, fx, world, cam);
  const kit = (sheets && sheets.kit) || null; // Brook's tower kit atlases, if loaded
  if (s16) drawRoom16(ctx, sheets, world, cam, fx);
  else drawRoomTiles(ctx, world, cam, sheets, kit, fx);
  const target = lockShown(world);
  if (!s16) drawProps(ctx, L, cam, T, kit); // tower kit layer c
  drawSetpieces(ctx, L, cam, T, { time: world.time, reduced: !!opts.reducedMotion, hot: world.anchor || target, kit, doorsOpen: !!world.doorsOpen }); // set pieces (setpiece.js)
  if (sheets) drawMiniTowers(ctx, sheets, L, cam, T, world.time, { pool: !s16 }); // 16-bit: the settled pocket is lit stone (scene16.js)
  drawMoonWash(ctx, world, cam, !!opts.reducedMotion); // round 3: Moonrise, under the hooks and everyone
  for (const r of L.rings) {
    if (drawGrappleMarker(ctx, sheets, r, cam, T, false)) continue; // (the lock is drawLock's brackets, not a second marker)
    if (r.kind && r.kind !== 'ring') { drawArchAnchor(ctx, r, cam, T, false); continue; }
    const rx = Math.round(r.x * T - cam.x); const ry = Math.round(r.y * T - cam.y);
    ctx.fillStyle = C.ring; ctx.fillRect(rx - 4, ry - 4, 8, 8);
    ctx.fillStyle = C.sky; ctx.fillRect(rx - 2, ry - 2, 4, 4);
  }
  drawTowerBeacons(ctx, world, cam, !!opts.reducedMotion); // round 3: an unlit moon tower calls to her
  if (target && !world.aiming) drawLock(ctx, target, cam, T, opts.reducedMotion ? 0 : world.time);
  if (world.aiming && world.aimDir) drawAimLine(ctx, world, cam, T, sheets); // feel fix 2: the aim line
  if (world.aiming && world.reticle) { // manual aim: snapping reticle (sprite, pull frame in pull mode)
    if (!drawReticleSprite(ctx, sheets, world, cam, T)) {
      const rx = Math.round(world.reticle.x * T - cam.x); const ry = Math.round(world.reticle.y * T - cam.y);
      ctx.fillStyle = C.reticle;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.fillRect(rx + sx * 9 - (sx < 0 ? 0 : 3), ry + sy * 9 - (sy < 0 ? 0 : 1), 4, 1);
        ctx.fillRect(rx + sx * 9 - (sx < 0 ? 0 : 1), ry + sy * 9 - (sy < 0 ? 0 : 3), 1, 4);
      }
    }
  }
  drawStoryScene(ctx, world, cam, sheets, world.time, !!opts.reducedMotion, opts.story ? opts.story.cur : null); // neighbors and plaques
  for (const it of L.items) {
    if (it.cover) { drawGlimmerCover(ctx, it, cam, T, kit); continue; } // a banner hides it (the cue draws over it)
    if (it.t === 'm' && boxCovered(L, it.x - 0.5, it.y - 0.5, 1, 1, world.doorsOpen)) continue; // the tile hides it (Glimmer Sight's cue draws instead)
    if (drawPickupSprite(ctx, sheets, it, cam, T, world.time)) continue;
    ctx.fillStyle = C[{ m: 'mote', n: 'note', E: 'exit', k: 'key', '*': 'spark' }[it.t]] || C.hud;
    const s = it.t === 'E' ? 12 : 6;
    ctx.fillRect(Math.round(it.x * T - cam.x) - s / 2, Math.round(it.y * T - cam.y) - s / 2, s, s);
  }
  drawWatchers(ctx, world, cam, sheets);
  drawFlares(ctx, L, cam, world.time, !!opts.reducedMotion);
  drawFinisherMark(ctx, world, cam, !!opts.reducedMotion);
  drawIntro(ctx, world, cam, sheets);
  drawSoundRing(ctx, world, cam, T, !!opts.reducedMotion);
  const wren = hasWren(sheets); // Brook's Wren strips loaded: draw her art, not the placeholder
  if (world.feelFix) { const tr = opts.still ? trails.get(world) : stepTrail(world); drawTrail(ctx, world, cam, tr); }
  if (fx) {
    drawRope(ctx, fx, world, cam, { noTail: wren, hemp: wren });
    if (!wren) drawCloak(ctx, fx, world, cam); // her strips draw the cloak themselves
  } else if (world.anchor) {
    const from = wren ? ropeOriginFor(sheets)(world) : { x: world.x, y: world.center() };
    ctx.strokeStyle = wren ? hempRope : C.rope; ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(Math.round(world.anchor.x * T - cam.x) + 0.5, Math.round(world.anchor.y * T - cam.y) + 0.5);
    ctx.lineTo(Math.round(from.x * T - cam.x) + 0.5, Math.round(from.y * T - cam.y) + 0.5);
    ctx.stroke();
  }
  drawTautLine(ctx, world, cam);
  drawZipCue(ctx, world, cam, wren ? ropeOriginFor(sheets)(world) : { x: world.x, y: world.center() }); // round 4: Grapple held on the line
  drawMoonAura(ctx, world, cam, !!opts.reducedMotion);
  drawUpgradeFx(ctx, world, cam, !!opts.reducedMotion);
  drawFeatherStep(ctx, world, cam, !!opts.reducedMotion); // round 4: the double jump's wingbeat, behind her
  if (wren) { drawWren(ctx, world, cam, sheets, fx); if (fx) drawParticles(ctx, fx, cam); }
  // The Lark: placeholder body sized from the physics box (v1 tuning for now).
  if (!wren) drawPlaceholderLark(ctx, world, cam, sheets, fx);
  if (s16) drawPuddles16(ctx, sheets, world, cam, fx);
  if (fx) drawRekindleEmbers(ctx, fx, cam, sheets && sheets['fx-rekindle-ember']); // warm buff: one ember per Rekindle tick
  if (fx) drawRestoreSparks(ctx, fx, world, cam, wren ? (world.crouch ? 16 : 24) : 0); // a feather restored (24: the middle of her 48 px frame)
  drawGlimmerSight(ctx, world.glimmerAll || world.glimmer, cam, T, { time: world.time, reduced: !!opts.reducedMotion, sheet: sheets && sheets['fx-glimmer-sight'], level: L, doorsOpen: !!world.doorsOpen, viewW: VIEW_W, viewH: VIEW_H, viewTop: HUD_H }); // warm buff: Glimmers + yankables, only where tiles hide them on screen
  drawMeter(ctx, world, cam);
  drawLarkLayer(ctx, world, cam, opts); // Lark Mode: noir tint, numbered tags, dotted path
  if (opts.balloon && !opts.paused) drawBalloon(ctx, opts.balloon, cam, opts); // nl-lark r3: an off-screen guard's line (flavor)
  if (opts.story && !opts.paused) drawStory(ctx, opts.story, world, cam, opts); // a live story line (story.js)
  if (fx) drawFlash(ctx, fx);
  if (sheets && !s16) drawFrontParallax(ctx, sheets, world, cam);
  drawTowerArrow(ctx, world, cam);
  drawOverlays(ctx, world, opts, sheets);
}

/** The one point Grapple would take right now, or null: the reticle's while she holds to aim, the
 *  lock otherwise, nothing while she is on a line or planning in Lark Mode. */
export function lockShown(world) {
  if (world.anchor) return null;
  if (world.controls !== 'v2') return world.bestRing();
  if (world.lark && world.lark.state !== 'idle') return null;
  return world.aiming ? world.reticle : world.target;
}

/** The lock: four corner brackets round the chosen point, breathing 1 px. Only ever one on screen
 *  (while she holds to aim, the reticle takes its place). */
function drawLock(ctx, r, cam, T, time) {
  const x = Math.round(r.x * T - cam.x); const y = Math.round(r.y * T - cam.y);
  const h = 9 + (time && Math.floor(time * 3) % 2 ? 1 : 0); // half size
  const bars = [[x - 1, y - 1, 3, 3]]; // the point itself, lit
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const cx = x + sx * h; const cy = y + sy * h;
    bars.push([sx < 0 ? cx : cx - 4, sy < 0 ? cy : cy - 1, 5, 2], [sx < 0 ? cx : cx - 1, sy < 0 ? cy : cy - 4, 2, 5]);
  }
  ctx.fillStyle = C.sky; // a dark edge under all of it, so it reads on lit stone
  for (const [px, py, w, hh] of bars) ctx.fillRect(px - 1, py - 1, w + 2, hh + 2);
  ctx.fillStyle = C.ringTarget;
  for (const [px, py, w, hh] of bars) ctx.fillRect(px, py, w, hh);
}

/** 1 px stepped line between two logical-px points (nearest-neighbour: no canvas stroke AA). */
function pixLine(ctx, x0, y0, x1, y1, col) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  ctx.fillStyle = col;
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) ctx.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1);
}

/** nl-lark r4: the taut line (hemp WH1 over a WH0 shadow). While she is reeled onto it: two ropes
 *  from her hands to the two anchors (they meet in a straight line once taut). Strung: A to B. */
function drawTautLine(ctx, world, cam) {
  const ln = world.tline; if (!ln) return;
  const T = TILE_PX;
  const sx = (x) => x * T - cam.x; const sy = (y) => y * T - cam.y;
  const seg = (a, b) => { pixLine(ctx, sx(a.x), sy(a.y) + 1, sx(b.x), sy(b.y) + 1, PALETTE.WH0); pixLine(ctx, sx(a.x), sy(a.y), sx(b.x), sy(b.y), PALETTE.WH1); };
  if (!ln.strung) {
    const hand = { x: world.x, y: world.y - world.h };
    seg(ln.a, hand); seg(hand, ln.b);
    return;
  }
  const [l, r] = tlineEnds(ln);
  seg(l, r);
  // a WH2 glint where she grips or stands on it
  if (world.tl) { ctx.fillStyle = PALETTE.WH2; ctx.fillRect(Math.round(sx(world.x)) - 1, Math.round(sy(world.tl.mode === 'walk' ? world.y : world.y - world.h)), 3, 1); }
}

function drawPlaceholderLark(ctx, world, cam, sheets, fx) {
  const T = TILE_PX;
  const bw = TUNING.halfWidth * 2 * T; const bh = world.h * T;
  const lx = world.x * T - cam.x; const ly = world.y * T - cam.y;
  const left = Math.round(lx - bw / 2); const top = Math.round(ly - bh);
  // Placeholder: no sheet.dim — approximate §4 with a canvas filter; still alpha 1
  if (world.hidden) { ctx.filter = 'brightness(0.5) saturate(0.5)'; ctx.globalAlpha = 1; }
  drawSprite(ctx, sheets, 'lark', 0, lx, ly, { w: bw, h: bh });
  ctx.fillStyle = C.larkMask; ctx.fillRect(left, top + 1, Math.round(bw), 2);
  ctx.filter = 'none'; ctx.globalAlpha = 1;
  if (world.hidden) {
    ctx.fillStyle = C.ghostRim; ctx.fillRect(left, top - 1, Math.round(bw), 1); // ghost rim, top edge only
    const blink = (world.time % 2.5) < 2 / 60;
    if (!blink) { ctx.fillStyle = C.larkGlint; ctx.fillRect(Math.round(lx + (world.face > 0 ? 1 : -2)), top + 2, 1, 1); }
  } else {
    ctx.fillStyle = C.larkAccent; ctx.fillRect(Math.round(lx + (world.face > 0 ? 1 : -3)), top + 4, 2, 2);
  }
  if (fx) { drawLarkLight(ctx, fx, world, cam, { left, top, w: Math.round(bw), h: Math.round(bh) }); drawParticles(ctx, fx, cam); }
}

const RIM_STEPS = Object.freeze([[-1, 0], [1, 0], [0, -1], [0, 1]]);
/** The restore swell on her sprite: her LG3 silhouette a pixel out on each side, drawn before her
 *  body so only the 1 px outline shows. blit(img) draws img where her body goes. */
function drawSwellRim(ctx, alpha, img, blit) {
  const rim = alpha > 0 ? rimSilhouette(img) : null;
  if (!rim) return;
  ctx.globalAlpha = alpha;
  for (const [dx, dy] of RIM_STEPS) { ctx.translate(dx, dy); blit(rim); ctx.translate(-dx, -dy); }
  ctx.globalAlpha = 1;
}

/** The light on her sprite this frame (STYLE-GUIDE v3.3.1 sec 4, the sprite form of fx.js
 *  drawLarkLight, same state): halo / rim alpha and rim side of the buff glow, cold = the Company
 *  Lit row (SW0 35% + 1 px SW1 rim), lit = the plain LG2 lift. Hidden: nothing. */
const larkLight = { halo: 0, rim: 0, side: 1, cold: false, coldSide: 0, lit: false };
function lightOn(world, fx, hidden) {
  const k = larkLight; const glow = hidden ? 0 : (fx && fx.warmGlow) || 0;
  k.halo = warmHaloAlpha(glow, fx && fx.time, !!(fx && fx.reduced)); k.rim = glow;
  k.side = glow > 0 ? warmRimSide(world) : 1;
  k.cold = !hidden && !!(world.lit || world.warmBuff) && inColdLight(world);
  k.coldSide = k.cold ? coldRimSide(world) : 0;
  k.lit = !!world.lit && !hidden && !k.cold && glow <= 0; // buffed: no body lift
  return k;
}
/** A 1 px rim on one side: her silhouette a pixel out, drawn before her body. */
function drawSideRim(ctx, alpha, side, color, img, blit) {
  const rim = alpha > 0 && side ? tintSilhouette(img, color) : null;
  if (!rim) return;
  ctx.globalAlpha = alpha; ctx.translate(side, 0); blit(rim); ctx.translate(-side, 0); ctx.globalAlpha = 1;
}
/** 16-bit scene: a home lamp's light catches her edge on its side (LG2). Only when she is really lit, and
 *  never with the buff rim or Company light, which have their own. */
function lampRim(ctx, k, world, img, blit) { if (k.lit) drawSideRim(ctx, 1, warmRimSide(world), 'LG2', img, blit); }
/** 16-bit scene: her contact shadow on the floor. */
function contactShadow(ctx, world, x, y) {
  if (!world.grounded) return;
  ctx.globalAlpha = 0.55; ctx.fillStyle = PALETTE.NV0;
  for (const [i, w] of [[0, 9], [1, 11], [2, 7]]) ctx.fillRect(Math.round(x) - w, Math.round(y) + i, w * 2, 1);
  ctx.globalAlpha = 1;
}
/** The additive body tint (35%): SW0 under Company light, else the LG2 lift. */
function drawBodyLight(ctx, k, img, litImg, blit, share = 0.35) {
  const im = k.cold ? tintSilhouette(img, 'SW0') : k.lit ? litImg : null;
  if (!im) return;
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = share;
  blit(im);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}

/** Wren from her strips (wren.js picks the pose). Hidden: hide-pose strip or darker+desat (opaque). Order:
 *  halo, engine cloak, rims, body, body tint: the halo and rims only show outside her silhouette. */
export function drawWren(ctx, world, cam, sheets, fx) {
  const pose = wrenPose(fx ? fx.wren : null, world, sheets);
  if (pose.swing) { drawGhosts(ctx, world, cam, null, !!world.reducedMotion); drawSwingWren(ctx, world, cam, pose.swing, fx, engineCloak(pose, sheets), sheets); return; }
  const sheet = sheets[pose.sheet];
  const x = world.x * TILE_PX - cam.x; const y = world.y * TILE_PX - cam.y + (pose.bob || 0);
  const face = pose.face || (world.face < 0 ? -1 : 1);
  // a pose with its own box (the ledge climb: ledgeHand on the lip) is placed by that box
  const draw = (img) => (pose.box ? drawFrameBox(ctx, sheet, pose.frame, Math.round(pose.box.left - cam.x), Math.round(pose.box.top - cam.y), face, img)
    : drawFrame(ctx, sheet, pose.frame, x, y, face, img));
  const base = pose.coil ? sheet.img : (sheet.noCoil || sheet.img);
  const dim = hiddenImg(sheet, world, pose, pose.coil !== false);
  const k = lightOn(world, fx, !!(world.hidden || dim));
  if (sheets.scene16) contactShadow(ctx, world, x, world.y * TILE_PX - cam.y);
  drawGhosts(ctx, world, cam, pose.box ? null : { sheet, img: base, frame: pose.frame, face }, !!world.reducedMotion); // Moonrise, Launch, Finisher
  const halo = k.halo > 0 ? haloSheet(sheet, base) : null;
  if (halo) {
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = k.halo;
    if (pose.box) drawFrameBox(ctx, halo, pose.frame, Math.round(pose.box.left - cam.x) - HALO_PAD, Math.round(pose.box.top - cam.y) - HALO_PAD, face);
    else drawFrame(ctx, halo, pose.frame, x, y, face);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  if (fx && engineCloak(pose, sheets)) drawCloak(ctx, fx, world, cam); // motion frames that leave the cloak to the engine
  if (sheets.scene16) lampRim(ctx, k, world, base, draw);
  drawSideRim(ctx, k.rim, k.side, 'LG3', base, draw);
  drawSideRim(ctx, k.cold ? 1 : 0, k.coldSide, 'SW1', base, draw);
  drawSwellRim(ctx, restoreSwellAlpha(fx, world), base, draw);
  drawAuraRim(ctx, world, base, draw, !!world.reducedMotion);
  draw(dim || base);
  drawBodyLight(ctx, k, base, (pose.coil ? sheet.lit : sheet.litNoCoil) || sheet.img, draw, sheets.wren16 ? 0.16 : 0.35); // the 16-bit ramp is brighter: the full share would bleach her
}

/** On a line in the air: hang from the grip, turned to the rope; the cloak chain trails behind. */
function drawSwingWren(ctx, world, cam, p, fx, cloak = true, sheets = null) {
  const sheet = p.sheet; const x = p.gx - cam.x; const y = p.gy - cam.y;
  const img = sheet.noCoil || sheet.img;
  // a rotated Brook frame comes from the load-time cache (nearest-neighbour, palette exact);
  // without one (no DOM cache) fall back to a canvas turn with smoothing off
  const r = p.rotKey && sheet.rotCache ? sheet.rotCache.get(p.rotKey) : null;
  const draw = (variant, im, over = null) => (r ? drawRotatedFrame(ctx, { ...r, img: over || r[variant] || r.base }, x, y, p.face, ART_SCALE)
    : drawGripFrame(ctx, sheet, p.frame, over || im, p.grip, x, y, p.rot, p.face, ART_SCALE));
  const dim = hiddenImg(sheet, world, { hideDim: world.hidden }, false);
  const k = lightOn(world, fx, !!(world.hidden || dim));
  const base = r ? r.base : img; const blit = (im) => draw('base', img, im);
  const halo = k.halo > 0 ? (r ? haloOfRotated(r.base) : haloSheet(sheet, img)) : null;
  if (halo) {
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = k.halo;
    if (r) blit(halo); else drawGripFrame(ctx, halo, p.frame, halo.img, [p.grip[0] + HALO_PAD, p.grip[1] + HALO_PAD], x, y, p.rot, p.face, ART_SCALE);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  if (fx && cloak) drawCloak(ctx, fx, world, cam); // hidden while the frame paints its own (ownsCloak)
  if (sheets && sheets.scene16) lampRim(ctx, k, world, base, blit);
  drawSideRim(ctx, k.rim, k.side, 'LG3', base, blit);
  drawSideRim(ctx, k.cold ? 1 : 0, k.coldSide, 'SW1', base, blit);
  drawSwellRim(ctx, restoreSwellAlpha(fx, world), base, blit);
  drawAuraRim(ctx, world, base, blit, !!world.reducedMotion);
  draw('base', dim || img);
  drawBodyLight(ctx, k, base, r ? r.lit : sheet.litNoCoil || sheet.lit || img, blit);
}

function drawOverlays(ctx, world, opts, sheets) {
  drawHud(ctx, world, sheets, opts.fx);
  if (world.prompt) {
    const txt = promptText(world.prompt.text, opts.device || 'key');
    const wpx = txt.length * 8;
    const px = Math.round(VIEW_W / 2 - wpx / 2);
    ctx.fillStyle = C.promptBg; ctx.fillRect(px - 6, VIEW_H - 44, wpx + 10, 18);
    drawText(ctx, txt, px, VIEW_H - 40, C.prompt, 2);
  }
  if (opts.paused) {
    ctx.globalAlpha = 0.6; ctx.fillStyle = C.overlay; ctx.fillRect(0, 0, VIEW_W, VIEW_H); ctx.globalAlpha = 1;
    drawText(ctx, 'PAUSED', 40, VIEW_H / 2 - 5, C.hud, 2);
    drawControlsHelp(ctx, world.layout, opts.device || 'key', 200, 40); // nl-lark: the controls on the pause screen
  }
  if (world.note) world.note.forEach((line, i) => drawText(ctx, line, 16, VIEW_H - 64 + i * 8, C.hud, 1));
  if (world.phase === 'through') drawText(ctx, 'THROUGH', VIEW_W / 2 - 28, VIEW_H / 2 - 5, C.hud, 2);
  if (world.phase === 'night-over') {
    ctx.globalAlpha = 0.8; ctx.fillStyle = C.overlay; ctx.fillRect(0, 0, VIEW_W, VIEW_H); ctx.globalAlpha = 1;
    centerText(ctx, 'NIGHT OVER', VIEW_H / 2 - 22, C.hud, 3);
    centerText(ctx, `CAUGHT ${world.catches} TIMES`, VIEW_H / 2 + 2, C.hudDim, 1);
    if (world.overT >= TUNING.nightOverDelay) centerText(ctx, `${promptText('{A}', opts.device || 'key')} OR START: A NEW NIGHT`, VIEW_H / 2 + 16, C.hud, 1);
  }
  if (world.abilities?.pullGrapple) drawGrappleTag(ctx, world);
  if (opts.debug) drawText(ctx, `X ${world.x.toFixed(2)} Y ${world.y.toFixed(2)}`, 8, HUD_H + 4, C.hud, 1);
  if (opts.feel) feelLines(world).forEach((line, i) => drawText(ctx, line, 4, HUD_H + 4 + i * 7, C.hud, 1));
  if (opts.tune) {
    const lines = tuneLines(world, opts.zoomInfo || zoomInfo(world));
    const y0 = HUD_H + 4 + (opts.feel ? 56 : 0);
    ctx.globalAlpha = 0.6; ctx.fillStyle = C.promptBg; ctx.fillRect(2, y0 - 2, 172, lines.length * 7 + 3); ctx.globalAlpha = 1;
    lines.forEach((line, i) => drawText(ctx, line, 4, y0 + i * 7, C.hud, 1));
  }
}

const centerText = (ctx, txt, y, color, scale) => drawText(ctx, txt, Math.round(VIEW_W / 2 - (txt.length * 4 * scale) / 2), y, color, scale);

/** PULL / SWING sits in the playfield under the room name. A plate keeps the glyphs readable
 *  when Wren is in the top-right corner (the font's empty pixels would otherwise show her).
 *  Feel pass 1 (audit F4): on a line it names what that line was fired as (world.lineKind);
 *  off the line, what B fires (world.grappleMode). Shown once the warp-pull is earned. */
export function grappleTagLabel(world) {
  const pull = world.anchor && world.lineKind ? world.lineKind === 'pull' : world.grappleMode === 'pull';
  return pull ? 'PULL' : 'SWING';
}
function drawGrappleTag(ctx, world) {
  const label = grappleTagLabel(world);
  const tx = VIEW_W - 28;
  const ty = HUD_H + 3;
  ctx.fillStyle = C.promptBg;
  ctx.fillRect(tx - 2, ty - 2, label.length * 4 + 3, 9);
  drawText(ctx, label, tx, ty, label === 'PULL' ? C.reticle : (C.hudDim || C.hud), 1);
}

function lerpHex(a, b, t) {
  const A = hexToRgb(a); const B = hexToRgb(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}

/** 16-bit scene: a 1 px moonlit rim (SL4) over a watchman's head and shoulders and down his lamp side, so
 *  he reads against a dark wall. Flat on the floor it is one step lighter (SL5) and runs all the way round
 *  him, clear of the railings behind: she has to find him there for the Finisher. Drawn before him: only the outer px shows. */
const rimGuards = new WeakMap(); // tinted strip -> the sheet that draws it
const rimSheet = (sheet, img) => { let s = rimGuards.get(img); if (!s) { s = { 'guard-watchman-v2': { ...sheet, img } }; rimGuards.set(img, s); } return s; };
function guardRim(ctx, sheets, g, cam, T, time) {
  const sheet = sheets['guard-watchman-v2'] || sheets['guard-watchman']; const img = sheet && sheet.img && tintSilhouette(sheet.img, flatOut(g) ? 'SL5' : 'SL4');
  if (!img) return;
  const s = rimSheet(sheet, img);
  for (const [dx, dy] of flatOut(g) ? [[-1, 0], [1, 0], [0, -1], [0, 1]] : [[g.dir < 0 ? -1 : 1, 0], [0, -1]]) { ctx.translate(dx, dy); drawGuardSprite(ctx, s, g, cam, T, time); ctx.translate(-dx, -dy); }
}
/** The same moonlight on a man flat on the floor, thin over the whole of him. */
function flatLight(ctx, sheets, g, cam, T, time) {
  const sheet = watchSheet(sheets); const img = sheet && tintSilhouette(sheet.img, 'SL5'); if (!img) return;
  ctx.globalAlpha = 0.3; drawGuardSprite(ctx, rimSheet(sheet, img), g, cam, T, time); ctx.globalAlpha = 1;
}

const watchSheet = (sheets) => { const s = sheets && (sheets['guard-watchman-v2'] || sheets['guard-watchman']); return s && s.img ? s : null; };

/** Cones and beams. Fill SW0 at ~18%; the edge lerps SW1 -> AR3 as the meter fills for the
 *  watcher who has her; full meter / grace "!" = solid AR3 edge and AR2 fill at 20%.
 *  16-bit scene: no edge line, and nothing over the light while she is unseen. The light is the room itself
 *  relit cold (scene16.js), and the meter shows as AR2 filling the whole cone, up to the alert's share. */
/** On his back: out for the room, or knocked down by a zip until the daze ends (setpiece.js, zip.js). */
const flatOut = (g) => g.state === 'down' || (!!g.knocked && !!g.dazed);
function drawWatchers(ctx, world, cam, sheets) {
  const T = TILE_PX; const L = world.level;
  const s16 = hasScene16(sheets);
  const fan = (ex, ey, a0, a1, R, o, poly = null) => {
    const alert = o.state === 'alert';
    const m = world.meterSrc === o || alert ? (alert ? 1 : world.meter) : 0;
    if (s16 && !(m > 0)) return;
    ctx.globalAlpha = (s16 ? 0.05 + 0.27 * Math.min(1, m) : alert ? 0.2 : 0.18) * fearLight(o, world.time, !!world.reducedMotion); ctx.fillStyle = s16 || alert ? C.coneSeen : C.cone;
    ctx.beginPath();
    if (poly) { ctx.moveTo(poly[0][0], poly[0][1]); for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]); }
    else { ctx.moveTo(ex, ey); ctx.arc(ex, ey, R, a0, a1); }
    ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
    if (s16) return;
    ctx.strokeStyle = alert ? C.coneAlertEdge : lerpHex(C.coneEdge, C.coneAlertEdge, m); ctx.lineWidth = 1;
    ctx.stroke();
  };
  for (const s of L.searchlights || []) {
    const ex = s.x * T - cam.x; const ey = s.y * T - cam.y;
    // M3: the beam stops at stone (same samples as its line of sight), wood lets it through
    const near = fearReach(s); const half = s.half * near; const range = s.range * near;
    if (!guardOut(s)) fan(ex, ey, s.angle - half, s.angle + half, range * T, s, beamPolygon(L, s.x, s.y, s.angle - half, s.angle + half, range, 24, world.doorsOpen).map((p) => [p.x * T - cam.x, p.y * T - cam.y]));
    if (isDrone(s)) { drawDrone(ctx, s, cam, world.time, world, !!world.reducedMotion); continue; }
    if (!drawSearchlightProp(ctx, sheets, s, cam, T)) {
      ctx.fillStyle = C.searchlight; ctx.fillRect(Math.round(ex) - 4, Math.round(ey) - 3, 8, 6);
      ctx.fillStyle = C.searchlightCore; ctx.fillRect(Math.round(ex) - 2, Math.round(ey) - 1, 4, 2);
    }
  }
  for (const g of L.guards) {
    const stagger = g.state === 'stagger' ? -Math.sign(g.kbVx || g.dir || 1) * 2 : 0;
    const lean = tremble(g, world.time, !!world.reducedMotion) + attackLean(g); // round 3: he shakes, or winds up
    const near = fearReach(g);
    const bodyX = g.x * T - cam.x + stagger;
    const e = eyeOf(g);
    const ex = e.x * T - cam.x + stagger;
    const ey = e.y * T - cam.y;
    const f = g.dir > 0 ? 0 : Math.PI; const A = TUNING.coneHalfAngle * near;
    const out = g.state === 'tied' || g.state === 'down' || g.dazed; // tied, knocked out or dazed: blind
    if (!out) fan(ex, ey, f - A, f + A, TUNING.coneRange * near * T, g, s16 // M4 Tie-Line: no cone
      ? beamPolygon(L, e.x, e.y, f - A, f + A, TUNING.coneRange * near, 24, world.doorsOpen).map((p) => [p.x * T - cam.x + stagger, p.y * T - cam.y]) : null);
    if (flatOut(g) && !(sheets && (sheets['guard-watchman-v2'] || sheets['guard-watchman']))) { // knocked out: flat on the floor
      const fy = Math.round(g.floorY * T - cam.y);
      ctx.fillStyle = C.guard; ctx.fillRect(Math.round(bodyX - 10), fy - 6, 20, 6);
      ctx.fillStyle = C.guardCap; ctx.fillRect(Math.round(bodyX + (g.dir < 0 ? -12 : 8)), fy - 4, 4, 4);
    } else if (g.cower && g.state === 'scared' && watchSheet(sheets)) drawCower(ctx, watchSheet(sheets), g, cam, lean);
    else {
      ctx.translate(lean, 0);
      if (s16) guardRim(ctx, sheets, g, cam, T, world.time);
      if (!drawGuardSprite(ctx, sheets, g, cam, T, world.time)) {
        drawSprite(ctx, sheets, 'guard', 0, bodyX, g.floorY * T - cam.y);
        ctx.fillStyle = C.guardCap; ctx.fillRect(Math.round(bodyX - 5), Math.round(g.floorY * T - cam.y) - 16, 10, 2);
        ctx.fillStyle = C.guardDark; ctx.fillRect(Math.round(ex) - 1, Math.round(ey) - 1, 2, 2);
      }
      if (s16 && flatOut(g)) flatLight(ctx, sheets, g, cam, T, world.time);
      ctx.translate(-lean, 0);
    }
    const head = { x: bodyX, y: g.floorY * T - cam.y - 20 };
    drawWarden(ctx, g, cam, lean);
    if (!g.atk) drawGuardTell(ctx, g, world, cam, T);
    drawAttack(ctx, world, g, cam, world.time, !!world.reducedMotion);
    drawGuardFear(ctx, g, cam, world.time, !!world.reducedMotion);
    if (g.state === 'down' || g.dazed) { // specks over his head (Brook's watchman is 48 px tall, the placeholder 24)
      const tall = !!(sheets && (sheets['guard-watchman-v2'] || sheets['guard-watchman']));
      const fy = g.floorY * T - cam.y;
      drawDazed(ctx, head.x, flatOut(g) ? fy - 14 : fy - (tall ? 50 : 28), world.reducedMotion ? null : world.time);
    }
    if (g.state === 'tied' && !(sheets && (sheets['guard-watchman-v2'] || sheets['guard-watchman']))) {
      ctx.fillStyle = C.rope;
      for (const dy of [7, 11, 15]) ctx.fillRect(Math.round(bodyX - 6), Math.round(g.floorY * T - cam.y) - dy, 12, 1);
    }
  }
}

/** The shaft's first mini boss and his loose gear (shaft-intro.js). PLACEHOLDER look, no new
 *  art: Brook's watchman at twice the size (else the placeholder guard box, doubled) with a
 *  MINI BOSS plate; his line during the scuffle; the gear is the existing Quick Reel power-up
 *  icon (16 px), else a small IX1 box. Returns what it drew (for the tests). */
export const MINI_BOSS_PLATE = 'MINI BOSS';
export function drawIntro(ctx, world, cam, sheets) {
  const I = world.intro; if (!I) return null;
  const T = TILE_PX; const drawn = { boss: false, gear: false, bark: false };
  const b = I.boss;
  if (!b.gone) {
    const bx = b.x * T - cam.x; const by = b.floorY * T - cam.y;
    const sheet = sheets && (sheets['guard-watchman-v2'] || sheets['guard-watchman']);
    const shake = I.phase === 'struggle' ? (Math.floor(I.t * 20) % 2 ? 1 : -1) : 0;
    ctx.save(); ctx.translate(Math.round(bx + shake), Math.round(by)); ctx.scale(2, 2);
    // approach uses the walk/idle frame so he is visibly closing; struggle uses the grab frame
    if (sheet && sheet.img) drawFrame(ctx, sheet, I.phase === 'struggle' ? 7 : 0, 0, 0, b.dir < 0 ? -1 : 1);
    else { ctx.fillStyle = C.guard || C.hud; ctx.fillRect(-5, -24, 10, 24); ctx.fillStyle = C.guardCap || C.hudDim; ctx.fillRect(-5, -24, 10, 3); }
    ctx.restore();
    const plate = MINI_BOSS_PLATE; const pw = plate.length * 4;
    ctx.fillStyle = C.promptBg; ctx.fillRect(Math.round(bx - pw / 2 - 3), Math.round(by - 62), pw + 5, 9);
    drawText(ctx, plate, Math.round(bx - pw / 2), Math.round(by - 60), C.hud, 1);
    drawn.boss = true;
  }
  if (I.phase === 'struggle' || (I.phase === 'fall' && I.t < 0.8)) {
    const t = 'STAY DOWN, BATGUY!'; const tw = t.length * 4;
    const bx = b.x * T - cam.x; const by = Math.max(HUD_H + 4, b.floorY * T - cam.y - 74);
    ctx.fillStyle = C.promptBg; ctx.fillRect(Math.round(bx - tw / 2 - 3), Math.round(by - 2), tw + 5, 10);
    drawText(ctx, t, Math.round(bx - tw / 2), Math.round(by), C.hud, 1);
    drawn.bark = true;
  }
  const G = I.gear;
  if (G && !G.taken) {
    const gx = Math.round(G.x * T - cam.x); const gy = Math.round(G.y * T - cam.y);
    const spin = Math.floor(world.time * 10) % 2;
    if (!drawPowerupIconAt(ctx, sheets, gx - 8, gy - 8 + spin)) { ctx.fillStyle = PALETTE.IX1; ctx.fillRect(gx - 4, gy - 4, 8, 8); ctx.fillStyle = PALETTE.IX0; ctx.fillRect(gx - 2, gy - 2, 4, 4); }
    drawn.gear = true;
  }
  return drawn;
}
function drawPowerupIconAt(ctx, sheets, x, y) { return drawPowerupIcon(ctx, sheets, 'quick-reel', x, y, 16); }

/** r5 E: the guard's step on calm -> suspicious -> alerted, over his head where the meter's "!"
 *  goes. Suspicious (and searching after an escape): a "?" in UI4 with a UI0 outline; it pops up
 *  2 px during his stopped-dead pause. Alerted: the meter's "!" (drawMeter). Calm: nothing.
 *  Returns the tell drawn ('?' | null), for the tests. */
export function drawGuardTell(ctx, g, world, cam, T = TILE_PX) {
  const aw = guardAwareness(g);
  if (aw !== 'suspicious' && !(aw === 'alerted' && g.state === 'search')) return null;
  if (world.alert && world.alert.src === g) return null; // the "!" is up
  const e = eyeOf(g);
  const x = Math.round(e.x * T - cam.x); const y = Math.round((g.floorY - 1.6) * T - cam.y);
  const pop = g.sus?.phase === 'pause' && !world.reducedMotion ? 2 : 0;
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) drawText(ctx, '?', x - 3 + dx, y - 12 - pop + dy, C.bangOutline, 2);
  drawText(ctx, '?', x - 3, y - 12 - pop, C.hud, 2);
  return '?';
}

/** The meter sits over the watcher who sees her (BRIEF HUD rule), plus the "!" and the bark. */
function drawMeter(ctx, world, cam) {
  const T = TILE_PX;
  const src = world.phase === 'caught' ? world.caughtBy : (world.alert ? world.alert.src : world.meterSrc);
  if (!src || (world.meter <= 0 && !world.alert && world.phase !== 'caught')) return;
  const e = eyeOf(src);
  const x = Math.round(e.x * T - cam.x); const y = Math.round((src.kind === 'guard' ? src.floorY - 1.6 : e.y - 0.6) * T - cam.y);
  const full = !!world.alert || world.phase === 'caught';
  if (full) { // the "!" in AR2/AR3 with a UI0 outline
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) drawText(ctx, '!', x - 3 + dx, y - 12 + dy, C.bangOutline, 2);
    drawText(ctx, '!', x - 3, y - 12, C.bang, 2);
    ctx.fillStyle = C.bangHi; ctx.fillRect(x - 1, y - 12, 1, 2);
  }
  ctx.fillStyle = C.meterBg; ctx.fillRect(x - 9, y, 18, 4);
  ctx.fillStyle = C.meterFill; ctx.fillRect(x - 8, y + 1, Math.round(16 * Math.min(1, world.meter)), 2);
  if (world.phase === 'caught') {
    const bark = CAUGHT_BARK;
    const w = bark.length * 4;
    ctx.fillStyle = C.promptBg; ctx.fillRect(x - w / 2 - 3, y - 26, w + 5, 10);
    drawText(ctx, bark, x - w / 2, y - 24, C.hud, 1);
  }
}

/** The HUD strip across the top (HUD_H px, outside the playfield): feathers (or a life gauge,
 *  HEALTH.hud) on the left, the room name on the right. */
function drawHud(ctx, world, sheets, fx = null) {
  drawHudBand(ctx, sheets);
  const name = String(world.level.name || '');
  drawText(ctx, name, VIEW_W - 8 - name.length * 4, 5, C.hud, 1);
  drawFeathers(ctx, sheets, world, fx ? fx.refills : null); // Rekindle: the restored slot plays its refill (fx.js)
  if (world.layout === 'compact' && world.lark) drawLarkMeter(ctx, world); // nl-lark: the Lark Mode meter
  if (world.controls === 'v2') drawProgressHud(ctx, world);
  drawMoonBar(ctx, world, !!world.reducedMotion);
}

/** Feel fix 2 aim line: a dotted line from the gun hook to the reticle (or along the aim when
 *  nothing is picked). Whole pixels, the reticle colour. */
function drawAimLine(ctx, world, cam, T, sheets) {
  const origin = gunHookPx(world, sheets, cam, T);
  const x0 = origin.x; const y0 = origin.y;
  let x1, y1;
  if (world.reticle) { x1 = world.reticle.x * T - cam.x; y1 = world.reticle.y * T - cam.y; }
  else { const r = 6 * T; x1 = x0 + world.aimDir.x * r; y1 = y0 + world.aimDir.y * r; }
  const len = Math.hypot(x1 - x0, y1 - y0); if (len < 1) return;
  const dash = FEELFIX2.aimLineDash; const n = Math.floor(len / dash);
  ctx.fillStyle = C.reticle;
  for (let i = 2; i < n - 2; i++) { // a dot every dash px, clear of her and of the brackets
    const t = (i * dash) / len;
    ctx.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), 1, 1);
  }
  drawHookHead(ctx, sheets, origin, { x: x1, y: y1 });
}
