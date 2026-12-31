// Boot: canvas, input (keyboard, touch, gamepad, pointer taps), the shell (pause and the
// rotate prompt) and the fixed loop. Rooms: the FIRST RING tutorial, then the M2 WATCH ROOM
// (stealth). ?room=watch starts in the WATCH ROOM (Walkthrough 3 and feel checks).
// ?room=gen&seed=N plays M3's generated tower for seed N instead (a dev preview).
// M4: with no ?room the page is the game (game.js / screens.js): title, a generated night,
// perches, the vault, the escape, the end card and the Stash. ?seed=N picks the first night.
// ?room=first / ?room=watch / ?room=gen stay on the old room shell (walkthroughs 1-3).
// ?room=tall[&fall=feather] plays the tall-shaft prototype (swing-feel branch).
// ?room=training plays the feel fix 2 training room (also TRAINING on the title menu).
// ?level=2-1 opens the game on that level's card, ?unlock=1 opens every level in LEVEL SELECT (js/zones.js).
// ?nocut leaves the cutscenes out (tests of everything else).
// ?room=climb plays THE HARBOR SHAFT on its own (js/levels/vertical.js): the same one continuous
// room (three kit climbs stacked, the roof perch on top) that opens every generated night.
// ?room=big2x2 plays THE WIDE HALL (60x32, js/levels/big-2x2.js). ?room=wideshaft plays THE WIDE
// SHAFT (60x64, js/levels/wide-shaft.js). Big rooms (Superdooperman, Nov 9 2026): in the campaign they come
// right after THE HARBOR SHAFT (js/run.js playRooms); the flags play each on its own.
import { firstRing } from './levels/first-ring.js';
import { watchRoom } from './levels/watch-room.js';
import { tallShaft, tallShaftRings } from './levels/tall-shaft.js';
import { trainingRoom } from './levels/training.js';
import { moonMast } from './levels/moon-mast.js';
import { verticalSection } from './levels/vertical.js';
import { big2x2Room } from './levels/big-2x2.js';
import { wideShaftRoom } from './levels/wide-shaft.js';
import { createInput, bindKeyboard, bindGamepads } from './input.js';
import { blockPageZoom } from './ios-zoom.js';
import { createLoop, prefersReducedMotion } from './loop.js';
import { setupCanvas } from './canvas.js';
import { render, cameraFor, withLerp } from './render.js';
import { loadAllArt } from './art16.js';
import { hasWren, ropeOriginFor, cloakOriginFor } from './wren.js';
import { createShell } from './shell.js';
import { bindTouch, primaryPointerCoarse, touchQueryForcesShow, recoverTouchSetting, larkButtonLabel, larkButtonCaption } from './touch.js';
import { loadSave, writeSave } from './save.js';
import { VIEW_W, VIEW_H, TILE_PX, SETTINGS, ZOOM, HEALTH } from './config.js';
import { createPresenter, stepZoom } from './zoom.js';
import { promptText } from './prompts.js';
import { generateTower } from './gen/generator.js';
import { createGame } from './game.js';
import { drawGame, titleMenuHit, mainMenuHit, pauseActionAt, pauseMenuIndexAt, roostHit, levelsHit } from './screens.js';
import { hasTitle16 } from './title16.js';
import { hasCut16 } from './cutscene-draw.js';
import { moonView } from './moonrise.js';
import { createAudio, setpieceSfx, r3Sfx } from './audio.js';
import { createSfxHooks } from './sfx-hooks.js';
import { isPortrait } from './shell.js';
import { createFx } from './fx.js';
import { registerServiceWorker } from './pwa.js';
import { drawText } from './font.js';
import { PLACEHOLDER } from './art.js';
import { probeIntro } from './shaft-intro.js';
import { larkView, larkPlanning } from './lark-mode.js';
import { createBalloons } from './balloon.js';

const params = new URLSearchParams(location.search);
// Feel fix 2 (Superdooperman, Nov 3 2026) is the default in the browser; ?physics=fix1 plays fix 1,
// ?physics=legacy the old one. The generator plans with the same feel (gen/moves.js).
{ const ph = params.get('physics'); SETTINGS.feel = ph === 'legacy' || ph === 'fix1' ? ph : 'fix2'; }
// Feel pass 1 (H): SWING (B: X / J, pad B) and PULL (C / L, pad X, touch PULL) are separate
// buttons. Warp-pull is an earned suit power, off at a fresh start: the shaft's first mini boss
// knocks it loose (js/shaft-intro.js) and the save keeps it (save.abilities). ?pull=1 grants it on
// the dev page without saving it; ?grapple=pull grants it too and makes B fire pull (the old
// alias); G / pad Y switch what B fires, and that carries to the next room.
if (params.get('pull') === '1' || params.get('grapple') === 'pull') SETTINGS.abilities = { ...SETTINGS.abilities, pullGrapple: true };
if (params.get('grapple') === 'pull') SETTINGS.grapple = 'pull';
if (params.get('grapple') === 'classic') SETTINGS.grapple = 'classic';
// nl-lark: the control layout. Compact (5 buttons + Lark Mode) is the default; ?controls=classic
// plays the feel pass 1 ten-button map (and ?controls=compact forces compact over a saved choice).
const controlsParam = ['classic', 'compact'].includes(params.get('controls')) ? params.get('controls') : null;
function applyControls(layout) {
  SETTINGS.controlsLayout = layout === 'classic' ? 'classic' : 'compact';
  document.body.classList.toggle('controls-classic', SETTINGS.controlsLayout === 'classic');
  document.body.classList.toggle('controls-compact', SETTINGS.controlsLayout === 'compact');
}
applyControls(controlsParam || 'compact');
blockPageZoom();
// The test build (tools/build-beta.mjs --test) sets <html data-storage="...">: every
// 'nightlark.v2.' key then lives under that prefix instead, so it never shares a save or a
// setting with the dev page, the beta or v1 on the same origin.
const STORAGE_NS = document.documentElement.dataset.storage || '';
const nsKey = (k) => (STORAGE_NS && k.startsWith('nightlark.v2.') ? STORAGE_NS + '.' + k.slice('nightlark.v2.'.length) : k);
function scopedStorage() {
  let ls; try { ls = window.localStorage; } catch { return null; }
  if (!ls || !STORAGE_NS) return ls;
  return { getItem: (k) => ls.getItem(nsKey(k)), setItem: (k, v) => ls.setItem(nsKey(k), v), removeItem: (k) => ls.removeItem(nsKey(k)) };
}
// swing-feel: yank input. 'button' (default) = the separate ZIP button / K / V / pad RB; 'hold' = hold B on the line.
// ?yank=button|hold sets it and remembers it, so Superdooperman can compare.
{
  let y = params.get('yank');
  try { const ls = scopedStorage(); if (y) ls.setItem('nightlark.v2.yankInput', y); else y = ls.getItem('nightlark.v2.yankInput'); } catch { /* private mode */ }
  if (y === 'button' || y === 'hold') SETTINGS.yankInput = y;
  document.body.classList.toggle('yank-button', SETTINGS.yankInput === 'button');
}
const canvas = document.getElementById('game');
// swing-feel: the view fills the screen (no letterbox); ?letterbox=1 restores the 480x270 fit.
// Feel fix 1: the dynamic zoom draws through zoom.js (whole-number scale at rest, nearest
// blit while easing). ?zoom=0 turns it off, ?zoomrender=nearest|direct picks the mid-ease blit.
const zoomOn = SETTINGS.feel !== 'legacy' && ZOOM.enabled && !params.has('letterbox') && params.get('zoom') !== '0';
const presenter = zoomOn ? createPresenter(canvas, window, { mode: params.get('zoomrender') || ZOOM.render }) : null;
const { ctx } = presenter || setupCanvas(canvas, window, { letterbox: params.has('letterbox') });
const tune = params.has('tune'); // feel fix 1: chain / speed / cap / zoom overlay
let lastDraw = 0;
const frameDt = () => { const t = performance.now(); const d = lastDraw ? (t - lastDraw) / 1000 : 1 / 60; lastDraw = t; return d; };
/** Draw one frame: zoom stepped for `world` (null: zoom 1), Wren interpolated by alpha. */
// Feel fix 1: the build's commit (tools/build-beta.mjs sets <html data-commit>), bottom right
// on every screen; the dev page shows 'dev'.
const COMMIT = document.documentElement.dataset.commit || 'dev';
function stamp(c) { drawText(c, COMMIT, VIEW_W - COMMIT.length * 4 - 2, VIEW_H - 7, PLACEHOLDER.hudDim, 1); }
function present(world, alpha, draw) {
  const dt = frameDt();
  if (!presenter) { withLerp(world, alpha, () => draw(ctx)); stamp(ctx); return; }
  const z = world ? stepZoom(world, dt, ZOOM, presenter.state) : 1;
  presenter.frame(z, (c) => { withLerp(world, alpha, () => draw(c)); stamp(c); });
}
// Feel fix 1: full screen in landscape. The first touch in landscape asks the browser for full
// screen (it needs a user gesture; iOS Safari has no element full screen, so there it is the
// full window, or the home-screen app). ?nofs turns it off.
if (!params.has('nofs')) {
  const fs = (e) => {
    const de = document.documentElement;
    if (e.pointerType !== 'touch' || document.fullscreenElement || !de.requestFullscreen) return;
    if (!window.matchMedia('(orientation: landscape)').matches) return;
    de.requestFullscreen({ navigationUI: 'hide' }).catch(() => { /* not allowed here: the window still fills */ });
  };
  window.addEventListener('pointerup', fs, { passive: true });
}
/** Pointer -> logical view px (the zoomed view when the presenter is on). */
function toView(e) {
  if (presenter) return presenter.toLogical(e.clientX, e.clientY);
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * VIEW_W, y: ((e.clientY - r.top) / r.height) * VIEW_H };
}
/** Pointer -> world tiles under it, for both boots. It uses cameraFor() without the screen shake
 *  or the render interpolation, exactly as the picking always has (audit D7 notes the ~1 px
 *  offset; it is kept on purpose, so tap targets do not move). */
function pointerToWorld(world, e) {
  const cam = cameraFor(world); const v = toView(e);
  return { x: (v.x + cam.x) / TILE_PX, y: (v.y + cam.y) / TILE_PX };
}
/** The touch drag / lift / cancel and pad connect wiring, which both boots share (audit D6). */
function bindTouchTail() {
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') input.moveTouch(e.clientX, e.clientY); });
  canvas.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') input.endTouch(); });
  canvas.addEventListener('pointercancel', () => input.cancelTouch());
}
/** Controller notices, for both boots: say so when a pad comes or goes, put the touch controls away
 *  or back, start the sound on a pad button, and pause if the pad in hand drops out. */
const padToast = document.getElementById('pad-toast');
let padToastT = 0;
function showPadToast(text) {
  padToast.textContent = text; padToast.hidden = false;
  clearTimeout(padToastT); padToastT = setTimeout(() => { padToast.hidden = true; }, 2600);
}
function bindPads(touch, { wake, onLost }) {
  input.onPad = (on) => {
    showPadToast(on ? 'Controller connected' : 'Controller disconnected');
    if (!on && !input.pads.size && input.device === 'pad') { input.device = primaryPointerCoarse() ? 'touch' : 'key'; onLost(); }
    touch.refresh();
  };
  input.onPadPress = wake;
  if (input.pads.size) input.onPad(true); // already announced before this boot was wired
}
/** Upright phone: the rotate prompt stops a touch game, never one played on a controller. */
const blockedByPortrait = () => isPortrait(innerWidth, innerHeight) && input.device !== 'pad';
/** Touch PULL shows only once the warp-pull is earned (index.html body.has-pull). */
let hasPullShown = null;
// nl-lark r3: the touch LARK button shows SWOOSH while Lark Mode is planning (touch.js larkButtonLabel).
// r7: it stays named LARK (what the prompt says to press) with a small TAP: SWOOSH caption.
let larkBtn; let larkLabelShown = 'LARK';
function noteLarkButton(world) {
  const planning = !!world && larkPlanning(world);
  const label = larkButtonLabel(planning);
  if (label === larkLabelShown) return;
  larkBtn ??= document.querySelector('#touch [data-action="lark"]');
  if (!larkBtn) return;
  larkLabelShown = label;
  larkBtn.textContent = 'LARK';
  const cap = larkButtonCaption(planning);
  if (cap) { const small = document.createElement('small'); small.textContent = cap; larkBtn.appendChild(small); }
  larkBtn.dataset.label = label;
}
function notePullButton(world) {
  const on = !!world?.abilities?.pullGrapple;
  if (on !== hasPullShown) { hasPullShown = on; document.body.classList.toggle('has-pull', on); }
}
const input = createInput();
// nl-lark r3: off-screen guard speech balloons (balloon.js), pure flavor. ?probe pages get a
// read-only view and a force() hook (window.__nlBalloon) for tests and shots; no button ships.
const balloonSeed = Number(params.get('balloonseed'));
const balloons = createBalloons({ seed: Number.isInteger(balloonSeed) ? balloonSeed : Math.floor(Math.random() * 2 ** 31) });
// The live world / camera, updated each step so the ?probe hook can park a guard off-screen
// (the WATCH ROOM is one screen, so shots need this to show a balloon there).
let balloonWorld = null; let balloonCam = null;
function noteBalloon(w) {
  balloonWorld = w || null;
  balloonCam = w ? cameraFor(w) : null;
}
let titleBalloonCtl = null;
if (params.has('probe')) {
  window.__nlBalloon = {
    force: () => balloons.force(),
    view: () => balloons.view(),
    forceTitle: (text) => titleBalloonCtl && titleBalloonCtl.force(text),
    forceTitleChain: () => titleBalloonCtl && titleBalloonCtl.forceChain(),
    titleView: () => titleBalloonCtl ? titleBalloonCtl.view() : null,
    /** Shots only: walk a live patrol just past the camera's edge so a balloon can pop. */
    parkOffscreen(side = 'right') {
      const w = balloonWorld; if (!w || !w.level?.guards?.length) return null;
      const cam = balloonCam || cameraFor(w);
      const g = w.level.guards.find((x) => x.kind === 'guard' && x.state !== 'tied' && x.state !== 'down' && x.state !== 'alert') || w.level.guards[0];
      const m = 1.4; // tiles past the edge
      if (side === 'right') g.x = (cam.x + VIEW_W) / TILE_PX + m;
      else if (side === 'left') g.x = cam.x / TILE_PX - m;
      else return null;
      g.px = g.x;
      return { x: g.x, side };
    },
  };
  // Shots only: drive the zoom triggers (chain / speed) so a short GIF can show the integer cut.
  window.__nlZoomDemo = (mode) => {
    const w = balloonWorld; if (!w) return null;
    const rows = w.level?.rows || 16;
    if (mode === 'out') {
      // a real fast fall (off the floor, mid-shaft) so the usual triggers fire after the sim step
      for (const g of w.level?.guards || []) { if (g.state !== 'tied' && g.state !== 'down') g.x = (w.x || 0) + 40; }
      w.x = Math.max(4, Math.min((w.level?.cols || 30) / 2, w.x || 15));
      w.px = w.x; w.y = 8; w.py = 8; w.grounded = false; w.anchor = null;
      w.vy = 28; w.vx = 0; w.chain = 3;
    } else if (mode === 'in') {
      w.vx = 0; w.vy = 0; w.chain = 0; w.anchor = null;
      w.y = rows - 1.2; w.py = w.y; w.grounded = true;
    }
    return { vx: w.vx, vy: w.vy, chain: w.chain, y: w.y, grounded: w.grounded };
  };
}
bindKeyboard(input);
bindGamepads(input);
const debug = params.has('debug');
const feel = params.get('feel') === '1'; // feel pass 1 timings overlay
const reducedMotion = prefersReducedMotion();
// M5: ?fx=off forces the reduced-motion look (no shake, flash, particles, flicker; cloak at rest)
const fxOff = params.get('fx') === 'off';
const fx = createFx({ reduced: reducedMotion || fxOff });
registerServiceWorker();
let sheets = null;
loadAllArt().then((s) => {
  sheets = s;
  if (hasWren(s)) fx.ropeOrigin = ropeOriginFor(s); // live rope leaves from her gun muzzle
  if (hasWren(s)) fx.cloakOrigin = cloakOriginFor(s); // engine tail pinned at each frame's tailAnchor (pass 4)
});

// ?touch / ?touch=on is the escape hatch: always show the pad, and if the save was OFF
// (the phone lockout), reset it to AUTO before either boot reads it.
const forceTouch = touchQueryForcesShow(params);
{
  const storage = scopedStorage();
  const save = loadSave(storage);
  if (forceTouch && recoverTouchSetting(save.settings, { forceShow: true })) writeSave(storage, save);
  if (forceTouch) SETTINGS.touch = save.settings.touch || 'auto';
}

if (params.has('room')) bootShell(); else bootGame();

function bootShell() {
const ROOMS = { first: firstRing, watch: watchRoom, training: trainingRoom, 'moon-mast': moonMast, big2x2: big2x2Room, wideshaft: wideShaftRoom };
const genTower = params.get('room') === 'gen' ? generateTower(Number(params.get('seed')) || 1) : null;
// ?room=tall: the swing-feel tall-shaft prototype on its own; &fall=feather makes a big fall cost a feather
// &seed=N picks the seeded kit route (default TALL_SEED); &anchors=rings plays the old ring shaft;
// &anchors=arch adds ledge/prop anchors on top of the rings in old rooms ('mixed', FEEL-PLAN §9.5)
const fallCost = params.get('fall') === 'feather' ? 'feather' : 'height';
if (params.get('anchors') === 'arch') SETTINGS.anchors = 'mixed';
const tall = params.get('anchors') === 'rings' ? () => tallShaftRings({ fallCost })
  : () => tallShaft({ fallCost, seed: params.has('seed') && params.get('room') === 'tall' ? Number(params.get('seed')) : undefined });
ROOMS.tall = tall;
const order = genTower ? genTower.floors.flatMap((f) => f.rooms).map((def) => () => structuredClone(def))
  : params.get('room') === 'tall' ? [tall] : params.get('room') === 'training' ? [trainingRoom]
    : params.get('room') === 'moon-mast' ? [moonMast] : params.get('room') === 'climb' ? verticalSection()
      : params.get('room') === 'big2x2' ? [big2x2Room] : params.get('room') === 'wideshaft' ? [wideShaftRoom]
        : [firstRing, watchRoom];
const startIdx = params.has('start') ? Math.max(0, Number(params.get('start')) || 0) : Math.max(0, order.indexOf(ROOMS[params.get('room')]));
// ?feathers=N (dev rooms only, like ?warm=1): start this session with N of her max feathers, so a
// Rekindle refill can be seen without taking a hit. Max and the default start stay HEALTH.startFeathers.
const featherHook = Math.floor(Number(params.get('feathers')));
const shell = createShell(order, { startRoom: startIdx, guardMoves: true, ...(featherHook >= 1 && featherHook < HEALTH.startFeathers ? { feathers: featherHook } : {}) });
const rotate = document.getElementById('rotate');
function onViewport() {
  const p = blockedByPortrait();
  if (p !== shell.portrait) shell.setViewport(p ? 1 : 2, p ? 2 : 1);
  rotate.hidden = !p;
}
addEventListener('resize', onViewport);
addEventListener('orientationchange', onViewport);
onViewport();
// Leaving the tab pauses (Start resumes); never runs the sim in the background.
document.addEventListener('visibilitychange', () => { if (document.hidden && !shell.paused) shell.paused = true; });

const touch = bindTouch(input, document.getElementById('touch'), {
  forceShow: forceTouch,
  getMode: () => SETTINGS.touch,
  hasPad: () => input.pads.size > 0,
  onRecover: () => {
    const storage = scopedStorage();
    const save = loadSave(storage);
    if (recoverTouchSetting(save.settings, { sawTouch: true, padConnected: input.pads.size > 0, forceShow: forceTouch })) {
      writeSave(storage, save);
      SETTINGS.touch = 'auto';
    }
  },
});

// Tap or click a grapple point to fire at it (BRIEF: "Tap a point to fire at it").
canvas.addEventListener('pointerdown', (e) => {
  const { x: wx, y: wy } = pointerToWorld(shell.world, e);
  if (e.pointerType === 'touch') { input.beginTouch(e.clientX, e.clientY, wx, wy); touch.show(); return; }
  input.pointAt(wx, wy, 'key');
});
bindTouchTail();

// set pieces: their crack / crash / smash and the knockout blip (no music on the dev rooms, as before)
const shellAudio = createAudio({ music: false });
const sfxHooks = createSfxHooks(); // zip, latch, creak, step: read after the sim step (sfx-hooks.js)
addEventListener('keydown', () => shellAudio.start());
canvas.addEventListener('pointerdown', () => shellAudio.start());
bindPads(touch, { wake: () => shellAudio.start(), onLost: () => { shell.paused = true; } });
const warmBuff = params.has('warm'); // ?warm=1: the warm-light buff on (Glimmer Sight cues for yankables)
const loop = createLoop({
  step(dt) {
    if (shell.world) shell.world.reducedMotion = fx.reduced;
    if (shell.world && warmBuff) shell.world.warmForced = true;
    const inp = input.sample();
    touch.notePad(input.padUsed);
    if (blockedByPortrait() !== shell.portrait) onViewport(); // the pad was picked up, or put down
    const ran = shell.step(dt, inp);
    notePullButton(shell.world); noteLarkButton(shell.world);
    noteBalloon(shell.world);
    balloons.step(dt, shell.world, shell.world ? cameraFor(shell.world) : null, ran);
    if (ran) fx.step(dt, shell.world, shell.events);
    if (ran) for (const q of sfxHooks.step(shell.world, shell.events, dt)) shellAudio.play(q);
    for (const e of shell.events) {
      if (e.type === 'attach' && input.device === 'touch' && navigator.vibrate) navigator.vibrate(12);
      const sfx = setpieceSfx(e); if (sfx) shellAudio.sfx(sfx);
      const r3 = r3Sfx(e); if (r3) shellAudio.play(r3);
    }
    shell.events.length = 0;
    shellAudio.setMoon(!!shell.world?.moonrise);
    return ran;
  },
  render(alpha) {
    present(shell.world, alpha, (c) => render(c, shell.world, sheets, { debug, feel, tune, reducedMotion: fx.reduced, fx, device: input.device, paused: shell.paused && !shell.portrait, balloon: balloons }));
  },
});
loop.start();

// ?probe=1: a read-only snapshot for the headless walkthrough. Never writes game state.
// Nov 7 2026: the campaign probe also reports intro (probeIntro), actor gap, last step events,
// boot/loop identity and abilities.pullGrapple. Still JSON.parse(JSON.stringify(...)) of a
// snapshot: calling it cannot change gameplay.
if (params.has('probe')) {
  window.__nlProbe = () => {
    const w = shell.world;
    return JSON.parse(JSON.stringify({
      x: w.x, y: w.y, vx: w.vx, vy: w.vy, h: w.h, grounded: w.grounded, crouch: w.crouch,
      anchor: w.anchor ? { id: w.anchor.id, x: w.anchor.x, y: w.anchor.y } : null,
      ropeLen: w.ropeLen, climbing: !!w.climb, aiming: w.aiming, time: w.time,
      target: w.target ? w.target.id : null, phase: w.phase, room: w.level.name,
      scale: Number(canvas.dataset.scale), view: canvas.dataset.view, letterbox: params.has('letterbox'),
      paused: shell.paused, portrait: shell.portrait,
      running: shell.running, clears: shell.clears, device: input.device,
      prompt: w.prompt ? promptText(w.prompt.text, input.device) : null,
      touchShown: touch.shown, held: shell.lastHeld, climbingFlag: !!w.climb, motes: w.motes ? w.motes.size : 0,
      // M2 stealth
      feathers: w.feathers, meter: w.meter, alert: !!w.alert, hidden: w.hidden, lit: w.lit,
      alerts: w.alerts, escapes: w.escapes, catches: w.catches, overT: w.overT, nights: shell.nights,
      guards: w.level.guards.map((g) => ({ x: g.x, floorY: g.floorY, dir: g.dir, state: g.state, sees: g.sees, dazed: !!g.dazed })),
      searchlights: (w.level.searchlights || []).map((s) => ({ angle: s.angle, state: s.state, sees: s.sees })),
      items: w.level.items.length,
      // set pieces (setpiece.js): ids, state, where, the grip, light, rubble; Glimmer Sight cues
      setpieces: (w.level.setpieces || []).map((sp) => ({ id: sp.id, type: sp.type, state: sp.state, x: sp.x, y: sp.y, grip: sp.state === 'intact' ? { x: sp.anchor.x, y: sp.anchor.y } : null,
        lit: !!sp.lamp && w.level.lamps.includes(sp.lamp), lamp: sp.lamp ? { x: sp.lamp.x, y: sp.lamp.y } : null, hits: sp.hits.length, wreck: sp.wreck.length, how: sp.how })),
      lamps: w.level.lamps.length, glimmer: (w.glimmer || []).map((c) => c.id), warmBuff: !!w.warmBuff,
      warmGlow: fx.warmGlow, // the buff glow on her, 0..1 (fx.js)
      restore: { t: fx.restore.t, sparks: fx.restore.n, count: fx.stats.restores }, // the restore swell (fx.js)
      // nl-lark: the layout and Lark Mode (active, tags, meter, executing, cancelled / aborted)
      controls: SETTINGS.controlsLayout, layout: w.layout, lark: larkView(w), dodge: !!w.dodge, smoke: w.smoke, smokes: w.smokes.length, cam: cameraFor(w),
      note: !!w.note, abilities: { pullGrapple: !!w.abilities?.pullGrapple },
      balloon: balloons.view(), larkButton: larkLabelShown,
    }));
  };
}
}

function bootGame() {
  const seedParam = Number(params.get('seed'));
  const storage = scopedStorage();
  let touch = null;
  const game = createGame({
    storage, needsRender: true, systemReducedMotion: reducedMotion,
    seed: Number.isInteger(seedParam) && seedParam > 0 ? seedParam : undefined,
    cutscenes: !params.has('nocut'), artReady: () => sheets !== null,
    level: params.get('level'), openAll: params.get('unlock') === '1', // round 3: ?level=2-1 opens on that level, ?unlock=1 opens LEVEL SELECT for this visit
    touchEnv: () => ({
      coarse: typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches,
      sawTouch: !!(touch && touch.sawTouch),
      padConnected: input.pads.size > 0,
    }),
  });
  // nl-lark: the saved layout (title LAYOUT), unless the URL says one. No world exists yet.
  applyControls(controlsParam || game.save.settings.controls || 'compact');
  titleBalloonCtl = game.titleBalloon;
  const audio = createAudio(game.save.settings);
  if (params.get('probe')) {
    window.__nlSfx = (name) => audio.sfx(name);
    window.__nlSfxReady = () => audio.sfxReady;
    window.__nlSetMute = (m) => audio.setMute(m);
  }
  let portrait = false;
  const rotate = document.getElementById('rotate');
  function onViewport() { portrait = blockedByPortrait(); rotate.hidden = !portrait; if (portrait) game.pause(); }
  addEventListener('resize', onViewport);
  addEventListener('orientationchange', onViewport);
  onViewport();
  document.addEventListener('visibilitychange', () => { if (document.hidden) game.pause(); });
  SETTINGS.touch = game.save.settings.touch || 'auto';
  touch = bindTouch(input, document.getElementById('touch'), {
    forceShow: forceTouch,
    getMode: () => game.save.settings.touch || SETTINGS.touch,
    hasPad: () => input.pads.size > 0,
    onRecover: () => game.recoverTouchOff({ sawTouch: true, padConnected: input.pads.size > 0, forceShow: forceTouch }),
  });
  const wake = () => audio.start();
  bindPads(touch, { wake, onLost: () => game.pause() });
  addEventListener('keydown', (e) => {
    wake();
    if (e.code === 'KeyM') { game.setMute(!game.save.settings.mute); audio.setMute(game.save.settings.mute); }
  });
  canvas.addEventListener('pointerdown', (e) => {
    wake();
    if (game.tapNext()) { touch.show(); return; } // a cutscene, or a page of the reveal
    // Title and pause stay tappable on the canvas even if the on-screen pad is hidden.
    if (game.screen === 'title' || game.screen === 'settings' || game.screen === 'story' || game.screen === 'pause' || game.screen === 'roost' || game.screen === 'levels') {
      const v = toView(e);
      if (game.screen === 'roost') { const i = roostHit(v.x, v.y, game.roostMenu().length); if (i >= 0) game.tapRoost(i); touch.show(); return; }
      if (game.screen === 'levels') { const i = levelsHit(v.x, v.y, game.levelsMenu().length); if (i >= 0) game.tapLevels(i); touch.show(); return; }
      if (game.screen === 'title' || game.screen === 'settings' || game.screen === 'story') { // SETTINGS, STORY uses the title's rows and pitch
        const n = game.menu().length; // the drawn pitch (fits the compact rows)
        const i = game.screen === 'title' ? mainMenuHit(v.y, n, sheets) : titleMenuHit(v.y, n);
        if (i >= 0) { game.pickMenu(i); touch.show(); return; }
      } else {
        // compact: a tap on RESUME / QUIT TO TITLE; both layouts: the bottom hint band
        const rows = game.pauseMenu();
        const k = pauseMenuIndexAt(v.x, v.y, rows.length);
        const act = k >= 0 ? (rows[k] === 'RESUME' ? 'resume' : rows[k] === 'SETTINGS' ? 'settings' : 'quit') : pauseActionAt(v.x, v.y);
        if (act) { game.tapPause(act); touch.show(); return; }
      }
    }
    const point = () => {
      if (!(game.world && game.screen === 'play')) return null;
      return pointerToWorld(game.world, e);
    };
    if (e.pointerType === 'touch') {
      const p = point();
      if (p) input.beginTouch(e.clientX, e.clientY, p.x, p.y);
      touch.show();
      return;
    }
    const p = point();
    if (p) input.pointAt(p.x, p.y, 'key');
  });
  bindTouchTail();
  let lastHeld = []; let onTitle = false;
  const renderMs = [];
  // ?probe=1 only: a copy of this step's events, taken before game.js clears them. Read-only.
  let probeEvents = []; const tally = {}; // tally: how often each event has happened since the page opened
  const loop = createLoop({
    step(dt) {
      const inp = input.sample();
      touch.notePad(input.padUsed);
      if (blockedByPortrait() !== portrait) onViewport(); // the pad was picked up, or put down
      lastHeld = Object.keys(inp.held).filter((k) => inp.held[k]);
      if (portrait) return;
      game.step(dt, inp);
      if ((game.screen === 'title') !== onTitle) { onTitle = !onTitle; document.body.classList.toggle('on-title', onTitle); } // index.html: fewer touch buttons there
      document.body.classList.toggle('on-cut', game.screen === 'cut' || game.screen === 'reveal'); // only START
      if (game.world) notePullButton(game.world);
      noteLarkButton(game.screen === 'play' || game.screen === 'pause' ? game.world : null);
      noteBalloon(game.world);
      balloons.step(dt, game.world, game.world ? cameraFor(game.world) : null, game.screen === 'play' && !game.story.cur); // a story voice has the air to itself
      if (params.has('probe')) {
        probeEvents = game.events.map((e) => ({ type: e.type, x: e.x, y: e.y, from: e.from, to: e.to, fromX: e.fromX, fromY: e.fromY, gap: e.gap, bossX: e.bossX }));
        for (const e of probeEvents) tally[e.type] = (tally[e.type] || 0) + 1;
      }
      fx.setReduced(fxOff || game.reducedMotion());
      if (game.screen === 'play') fx.step(dt, game.world, game.events);
      for (const s of game.sfx) audio.play(s);
      game.sfx.length = 0;
      for (const e of game.events) {
        if (e.type === 'training') { const q = new URLSearchParams(location.search); q.set('room', 'training'); location.search = q.toString(); }
        if (e.type === 'attach' && input.device === 'touch' && navigator.vibrate) navigator.vibrate(12);
        if (e.type === 'screen' && e.screen === 'title') audio.setMute(game.save.settings.mute);
        if (e.type === 'mute-setting') audio.setMute(e.mute);
        if (e.type === 'touch-setting') { SETTINGS.touch = e.touch; touch.refresh(); }
        if (e.type === 'controls-setting') applyControls(e.controls); // nl-lark: title LAYOUT (game.js already set SETTINGS)
      }
      game.events.length = 0;
      audio.setMoon(game.screen === 'play' && !!game.world?.moonrise); // round 3: Moonrise's own music
    },
    render(alpha) {
      const t0 = performance.now();
      const room = game.world && (game.screen === 'play' || game.screen === 'pause' || game.screen === 'perch') ? game.world : null;
      present(room, alpha, (c) => drawGame(c, game, sheets, { debug, feel, tune, reducedMotion: fx.reduced, fx, device: input.device, touchShown: touch.shown, balloon: game.screen === 'play' ? balloons : null }));
      if (game.screen === 'card') game.noteRendered();
      renderMs.push(performance.now() - t0); if (renderMs.length > 240) renderMs.shift(); // probe: frame cost (walkthrough 5)
    },
  });
  loop.start();
  if (params.has('probe')) {
    window.__nlProbe = () => {
      const w = game.world; const r = game.run;
      return JSON.parse(JSON.stringify({
        screen: game.screen, t: game.t, steps: game.steps, seed: game.seed, sel: game.sel, ready: !!game.tower, genMs: game.genMs,
        menu: game.menu(), quitArmed: !!game.quitArmed,
        offer: game.offer, reveal: game.reveal, cut: game.cut, cut16: hasCut16(sheets), held: lastHeld, device: input.device, portrait,
        // view size (logical px, from canvas.js) so the walkthrough maps clicks without assuming 480x270
        scale: Number(canvas.dataset.scale), view: canvas.dataset.view, letterbox: params.has('letterbox'),
        zoom: Number(canvas.dataset.zoom || 1), physics: SETTINGS.feel, commit: COMMIT, storageNs: STORAGE_NS || null,
        run: r ? { index: r.index, rooms: r.rooms.length, held: r.held, smokeLeft: r.smokeLeft, feathers: r.feathers,
          catches: r.catches, alerts: r.alerts, motes: r.motes, totalMotes: r.totalMotes, time: r.time,
          target: r.target ? r.target.id : null, level: r.level, stolen: r.stolen, cleared: r.cleared, over: r.over } : null,
        world: w ? {
          x: w.x, y: w.y, vx: w.vx, vy: w.vy, h: w.h, grounded: w.grounded, crouch: w.crouch, face: w.face,
          anchor: w.anchor ? { id: w.anchor.id, x: w.anchor.x, y: w.anchor.y } : null,
          ropeLen: w.ropeLen, climb: !!w.climb, anchorClimbed: !!w.anchorClimbed, roll: w.roll, peakY: w.peakY,
          lineCoyote: w.lineCoyote, phase: w.phase, chain: w.chain, airCap: w.airCap, room: w.level.name, feathers: w.feathers, catches: w.catches,
          alerts: w.alerts, time: w.time, motes: w.motes ? w.motes.size : 0, smoke: w.smoke, cloaked: w.cloaked,
          cam: cameraFor(w), cols: w.level.cols, rows: w.level.rows,
          lineKind: w.lineKind || null,
          abilities: { pullGrapple: !!w.abilities?.pullGrapple },
          layout: w.layout, lark: larkView(w), // nl-lark: Lark Mode state
          moonrise: moonView(w), shards: w.shards, fin: !!w.fin, launch: !!w.launch, finMark: !!w.finMark, upgrades: w.upgrades || {}, // round 3
        } : null,
        level: game.level, levels: game.levelsMenu().map((id) => ({ id, open: ['OPEN', 'BACK'].includes(id) || game.isOpen(id) })), story: game.story.view(), zone: w ? w.level.zone : null, hub: !!(w && w.level.hub), // round 3 pass 2
        controls: SETTINGS.controlsLayout, title16: hasTitle16(sheets),
        // read-only intro/event telemetry (js/shaft-intro.js probeIntro). The probe never writes
        // the world, abilities, save, camera or input. Query: ?probe=1 (existing walkthrough hook).
        intro: w ? probeIntro(w) : null,
        events: probeEvents, tally, guards: w ? w.level.guards.map((q) => ({ x: q.x, floor: q.floorY, state: q.state })) : [],
        boot: 'game',
        loop: 'createLoop',
        main: 'js/main.js',
        probe: { readOnly: true, query: 'probe', writes: false },
        hasStoryHost: typeof window.__story === 'object',
        save: game.save,
        mute: game.save.settings.mute, audio: audio.started, music: audio.musicInfo ? audio.musicInfo() : null, sfx: audio.sfxInfo ? audio.sfxInfo() : null,
        fx: { reduced: fx.reduced, parts: fx.parts.length, spawned: fx.stats.spawned, shake: fx.shake.t, flash: fx.flash,
          cloak: fx.cloak ? fx.cloak.pts.length : 0, rope: !!fx.rope, build: document.documentElement.dataset.build || 'dev' },
        renderMs, balloon: balloons.view(), titleBalloon: game.titleBalloon ? game.titleBalloon.view() : null, larkButton: larkLabelShown, quitArmed: game.quitArmed, settingsFrom: game.settingsFrom,
      }));
    };
  }
}
