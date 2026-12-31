// M4 the game around the sim (BUILD-PLAN M4): title, the start card (the night is generated
// behind it), the rooms, perch picks, pause, night over, the reveal, the end card, the Stash pick
// and AGAIN. A pure state machine (no DOM): main.js feeds it input and draws game.screen with
// screens.js; tests drive it directly.
//
// opts: { storage, generate(seed) -> tower, createWorld, seed, needsRender, touchEnv }
//   needsRender: the start card must be drawn once before the (blocking, ~2 s) generation runs.
//   touchEnv: { coarse, sawTouch, padConnected } or a function returning that. Used when cycling
//   TOUCH so a touch-only device cannot land on OFF.
import { TUNING, SETTINGS } from './config.js';
import { createWorld as defaultCreateWorld } from './sim.js';
import { generateTower } from './gen/generator.js';
import { loadSave, writeSave } from './save.js';
import { setpieceSfx } from './audio.js';
import { createSfxHooks } from './sfx-hooks.js';
import { cycleTouchMode, recoverTouchSetting } from './touch.js';
import { createTitleBalloons } from './balloon.js';
import { perchOffer, worldOpts, activeSynergies } from './powerups.js';
import {
  createRun, currentRoom, isPerch, isVault, floorOf, absorbWorld, takePowerup, stashChoices,
  finishNight, nextSeed,
} from './run.js';

export const ALERT_BARKS = Object.freeze(['BATGUY?!', 'I SAW A CAPE!', 'WHO GOES THERE?', 'WAS THAT A BAT?']);
export { CAUGHT_BARK } from './config.js'; // defined once there; the sim and the render use it too
/** The reveal (placeholder staging): the first cleared night only; UNMASKED on the title replays it. */
export const REVEAL = Object.freeze([
  { who: 'THE HARBORMASTER', lines: ['WHO ARE YOU, BATGUY?'] },
  { who: 'THE LARK', lines: ['NIGHT LARK.', 'AND IT WAS NEVER BATGUY.'] },
  { who: '', lines: ['WREN LARKIN.', 'THE NIGHT LARK.'], unmask: true },
  { who: 'A WATCHMAN', lines: ['...BATGUY WAS A GIRL?'], stinger: true },
  { who: 'ANOTHER WATCHMAN', lines: ['BATGAL.'], stinger: true },
]);

const anyOk = (P) => !!(P.jump || P.start);

export function createGame(opts = {}) {
  const storage = opts.storage ?? null;
  const generate = opts.generate ?? generateTower;
  const createWorld = opts.createWorld ?? defaultCreateWorld;
  const g = {
    screen: 'title', t: 0, sel: 0,
    save: loadSave(storage),
    seed: null, tower: null, run: null, world: null,
    offer: null, reveal: 0, revealFromMenu: false,
    bark: null, toast: null,
    cardRendered: !opts.needsRender, genMs: 0,
    steps: 0, events: [], sfx: [],
    /** zip, latch, creak, step: sounds read from the world after the step (sfx-hooks.js); presentation only. */
    sfxHooks: createSfxHooks(),
    /** The rows of the list on screen: the SETTINGS page's rows there, else the title's. */
    menu() { return g.screen === 'settings' ? g.settingsMenu() : g.titleMenu(); },
    /** nl-lark r3: the main title keeps the play rows and a SETTINGS row (the page below). */
    titleMenu() { return ['NEW NIGHT', 'RETURNED SHELF', 'TRAINING', ...(g.save.revealSeen ? ['UNMASKED'] : []), 'SETTINGS']; },
    /** nl-lark r3: the SETTINGS page: sound, motion, touch, CONTROLS (the help page), the layout,
     *  and in compact what Grapple fires once the warp-pull is earned; BACK returns to the title. */
    settingsMenu() {
      const touch = (g.save.settings.touch || 'auto').toUpperCase();
      const pullHad = !!(g.save.abilities?.pullGrapple || SETTINGS.abilities?.pullGrapple);
      const bMode = g.layout() === 'compact' && pullHad ? [`GRAPPLE: ${g.save.settings.grapple === 'pull' ? 'PULL' : 'SWING'}`] : [];
      return [`SOUND: ${g.save.settings.mute ? 'OFF' : 'ON'}`, `MOTION: ${g.reducedMotion() ? 'REDUCED' : 'FULL'}`, `TOUCH: ${touch}`,
        'CONTROLS', `LAYOUT: ${g.layout().toUpperCase()}`, ...bMode, 'BACK'];
    },
    /** nl-lark r3: a touch quit from pause is armed first (QUIT? TAP AGAIN); a 2nd quit tap quits. */
    quitArmed: false,
    /** r3b: 'title' | 'pause' — BACK from SETTINGS returns here. */
    settingsFrom: 'title',
    titleBalloon: createTitleBalloons({ seed: opts.balloonSeed }),
    /** nl-lark: 'compact' | 'classic' (SETTINGS.controlsLayout: ?controls= or the saved choice). */
    layout() { return SETTINGS.controlsLayout === 'classic' ? 'classic' : 'compact'; },
    /** The pause menu rows. SETTINGS sits between RESUME and QUIT (r3b). Both layouts use this list. */
    pauseMenu() { return ['RESUME', 'SETTINGS', 'QUIT TO TITLE']; },
    stashOptions() { return g.run ? [...stashChoices(g.run), null] : [null]; },
    step, setMute, recoverTouchOff, pickMenu, tapPause, forceTitleBalloon, noteRendered() { g.cardRendered = true; },
    /** M5: effects off? The saved MOTION choice, or the system's prefers-reduced-motion on 'auto'. */
    reducedMotion() { const m = g.save.settings.motion; return m === 'reduced' || (m !== 'full' && !!opts.systemReducedMotion); },
    pause() { if (g.screen === 'play') go('pause'); },
  };
  g.seed = opts.seed ?? g.save.nextSeed ?? 1;

  function go(screen, sel = 0) { g.screen = screen; g.t = 0; g.sel = sel; g.quitArmed = false; g.events.push({ type: 'screen', screen }); }
  function persist() { writeSave(storage, g.save); }
  function setMute(m) { g.save.settings.mute = !!m; persist(); g.events.push({ type: 'mute-setting', mute: !!m }); }
  function forceTitleBalloon(text) { g.titleBalloon.force(text); }
  function openSettings(from) { g.settingsFrom = from; go('settings', 0); }
  function backFromSettings() {
    if (g.settingsFrom === 'pause') go('pause', Math.max(0, g.pauseMenu().indexOf('SETTINGS')));
    else go('title', Math.max(0, g.titleMenu().indexOf('SETTINGS')));
  }

  function startCard(seed) {
    g.seed = seed; g.tower = null; g.run = null; g.world = null; g.cardRendered = !opts.needsRender;
    go('card');
  }
  function startRoom() {
    const r = g.run;
    // what B fires (G / pad Y) carries into the next room of the night (feel pass 1, H); a new night starts from the boot setting
    const grapple = g.world ? { grapple: g.world.grappleMode } : g.save.settings.grapple === 'pull' ? { grapple: 'pull' } : {};
    // the warp-pull: earned for good in the save (the shaft's mini boss), or the dev page's ?pull=1
    const abilities = { pullGrapple: !!(g.save.abilities?.pullGrapple || SETTINGS.abilities?.pullGrapple) };
    g.world = createWorld(structuredClone(currentRoom(r)), { ...worldOpts(r.held, r.smokeLeft), ...grapple, abilities, feathers: r.feathers, reducedMotion: g.reducedMotion() });
    g.bark = null;
    go('play');
  }
  function afterRoom(def) {
    const r = g.run;
    if (isVault(def)) { r.stolen = true; g.toast = { text: `GOT IT: ${r.target.name}`, t: 3 }; g.sfx.push('steal'); }
    r.index += 1;
    if (isPerch(def)) {
      g.offer = perchOffer(r.seed, floorOf(def), r.held);
      if (g.offer.length) { go('perch'); return; }
    }
    if (r.index >= r.rooms.length) {
      r.cleared = true;
      const first = !g.save.revealSeen;
      g.save = finishNight(g.save, r);
      g.save.nextSeed = nextSeed(r.seed);
      persist();
      g.sfx.push('clear');
      if (first) { g.reveal = 0; g.revealFromMenu = false; go('reveal'); } else go('end');
      return;
    }
    startRoom();
  }

  function stepPlay(dt, input) {
    const w = g.world;
    if (input.pressed.start) { go('pause'); g.sfx.push('pause'); return; }
    w.reducedMotion = g.reducedMotion();
    w.step(dt, input);
    for (const q of g.sfxHooks.step(w, w.events, dt)) g.sfx.push(q); // after the sim step, read only
    if (g.bark) { g.bark.t -= dt; if (g.bark.t <= 0) g.bark = null; }
    if (g.toast) { g.toast.t -= dt; if (g.toast.t <= 0) g.toast = null; }
    for (const e of w.events) {
      g.events.push(e);
      if (e.type === 'alert') {
        g.bark = { text: ALERT_BARKS[(g.run.alerts + w.alerts - 1) % ALERT_BARKS.length], t: 1.4, src: w.alert ? w.alert.src : null };
        g.sfx.push('alert');
      } else if (e.type === 'caught') g.sfx.push('caught');
      else if (e.type === 'tie') { g.bark = { text: 'MMPH!', t: 1, src: null, at: e.x }; g.sfx.push('tie'); }
      else if (e.type === 'attach') g.sfx.push('attach');
      else if (e.type === 'pickup') g.sfx.push('pickup');
      else if (e.type === 'pull-earned') {
        // his gear, picked up at the bottom of the shaft: the warp-pull is hers for good. Saved now
        // (not at the end of the night), so a later catch, a quit or a reload keeps it.
        g.save.abilities = { ...(g.save.abilities || {}), pullGrapple: true };
        persist();
        g.toast = { text: 'WARP-PULL! HIS GEAR IS YOURS', t: 3.5 };
        g.sfx.push('powerup');
      } else if (e.type === 'boss-intro') g.sfx.push('alert'); // (render.js draws his plate and line)
      else if (e.type === 'snuff' || e.type === 'smoke') g.sfx.push(e.type);
      else if (setpieceSfx(e)) g.sfx.push(setpieceSfx(e)); // set pieces: crack, crash / smash, knockout
      else if (e.type === 'room-done') {
        absorbWorld(g.run, w);
        w.events.length = 0;
        afterRoom(currentRoom(g.run));
        return;
      } else if (e.type === 'night-over') {
        absorbWorld(g.run, w);
        g.run.over = true;
        g.save = finishNight(g.save, g.run);
        g.save.nextSeed = nextSeed(g.run.seed);
        persist();
        w.events.length = 0;
        g.sfx.push('over');
        go('over');
        return;
      }
    }
    w.events.length = 0;
  }

  function touchEnv() {
    const env = typeof opts.touchEnv === 'function' ? opts.touchEnv() : (opts.touchEnv || {});
    return env || {};
  }
  /** Saved OFF + a touch (no pad) or ?touch: persist AUTO and tell the shell to show the pad. */
  function recoverTouchOff(recoverOpts = {}) {
    if (!recoverTouchSetting(g.save.settings, recoverOpts)) return false;
    persist();
    g.events.push({ type: 'touch-setting', touch: 'auto' });
    return true;
  }
  /** Title / SETTINGS canvas tap: first tap on a row selects it; a tap on the already-selected row activates it. */
  function pickMenu(i) {
    if (g.screen !== 'title' && g.screen !== 'settings') return null;
    const m = g.menu();
    if (i < 0 || i >= m.length) return null;
    if (i !== g.sel) { g.sel = i; return 'select'; }
    step(0, { held: {}, pressed: { jump: true }, released: {}, aimAt: null });
    return 'activate';
  }
  /** Pause canvas tap (touch / mouse). Resume is one tap. Quit (the hint band's right half, the
   *  QUIT TO TITLE row) is two: the first arms QUIT? TAP AGAIN, the second quits. That band sits by
   *  the A / B buttons, so one stray tap no longer ends the run (Chopper, Nov 11 3:38 PM).
   *  Returns true when it acted ('armed' counts). */
  function tapPause(action) {
    if (g.screen !== 'pause') return false;
    if (action === 'resume') { go('play'); g.sfx.push('pause'); return true; }
    if (action === 'settings') { openSettings('pause'); return true; }
    if (action === 'quit') {
      if (!g.quitArmed) { g.quitArmed = true; g.sfx.push('select'); g.events.push({ type: 'quit-armed' }); return true; }
      quitRun(); return true;
    }
    return false;
  }
  function quitRun() { g.save.nights += 1; persist(); go('title'); }

  function step(dt, input) {
    try {
    g.steps += 1;
    g.t += dt;
    const P = input.pressed;
    switch (g.screen) {
      case 'title': {
        const m = g.menu();
        if (P.up) g.sel = (g.sel + m.length - 1) % m.length;
        if (P.down) g.sel = (g.sel + 1) % m.length;
        if (anyOk(P)) {
          const it = m[g.sel];
          g.sfx.push('select');
          if (it === 'NEW NIGHT') startCard(g.seed);
          else if (it === 'RETURNED SHELF') go('shelf');
          else if (it === 'TRAINING') g.events.push({ type: 'training' }); // feel fix 2: the page opens ?room=training
          else if (it === 'UNMASKED') { g.reveal = 0; g.revealFromMenu = true; go('reveal'); }
          else if (it === 'SETTINGS') openSettings('title');
        }
        return;
      }
      case 'settings': { // nl-lark r3: the settings rows moved off the title
        const m = g.menu();
        const back = () => backFromSettings();
        if (P.up) g.sel = (g.sel + m.length - 1) % m.length;
        if (P.down) g.sel = (g.sel + 1) % m.length;
        if (g.t > 0.1 && (P.fire || P.select) && !anyOk(P)) { g.sfx.push('select'); back(); return; } // B / Select: back
        if (anyOk(P)) {
          const it = m[g.sel];
          g.sfx.push('select');
          if (it === 'BACK') back();
          else if (it.startsWith('MOTION')) { g.save.settings.motion = g.reducedMotion() ? 'full' : 'reduced'; persist(); }
          else if (it === 'CONTROLS') go('controls');
          else if (it.startsWith('LAYOUT')) {
            const next = g.layout() === 'compact' ? 'classic' : 'compact';
            SETTINGS.controlsLayout = next; g.save.settings.controls = next; persist();
            g.events.push({ type: 'controls-setting', controls: next });
          } else if (it.startsWith('GRAPPLE')) {
            g.save.settings.grapple = g.save.settings.grapple === 'pull' ? 'classic' : 'pull'; persist();
          }
          else if (it.startsWith('TOUCH')) {
            g.save.settings.touch = cycleTouchMode(g.save.settings.touch || 'auto', touchEnv());
            persist();
            g.events.push({ type: 'touch-setting', touch: g.save.settings.touch });
          }
          else if (it.startsWith('SOUND')) setMute(!g.save.settings.mute);
        }
        return;
      }
      case 'shelf':
        if (anyOk(P) || P.fire) go('title', 1);
        return;
      case 'controls': // nl-lark: the controls / help page from SETTINGS; back lands on CONTROLS there
        if (g.t > 0.2 && (anyOk(P) || P.fire || P.select)) go('settings', Math.max(0, g.settingsMenu().indexOf('CONTROLS')));
        return;
      case 'card':
        if (!g.tower) {
          if (!g.cardRendered) return;
          const t0 = performance.now();
          g.tower = generate(g.seed);
          g.genMs = performance.now() - t0;
          g.run = createRun(g.seed, g.save, g.tower);
          g.t = 0;
          return;
        }
        if (g.t > 0.3 && anyOk(P)) startRoom();
        return;
      case 'play':
        stepPlay(dt, input);
        return;
      case 'pause': {
        // Start always resumes. The menu is RESUME / SETTINGS / QUIT TO TITLE (arrows + Jump).
        // Touch quit (SELECT / MENU, or A on QUIT TO TITLE) is armed first (QUIT? TAP AGAIN);
        // keyboard and pad Select still quit in one press. Resume is always one press.
        const T = input.touchPressed || {};
        const quit = (byTouch) => (byTouch ? tapPause('quit') : quitRun());
        const rows = g.pauseMenu();
        if (P.up || P.down) g.quitArmed = false;
        if (P.up) g.sel = (g.sel + rows.length - 1) % rows.length;
        if (P.down) g.sel = (g.sel + 1) % rows.length;
        if (P.start || (P.jump && rows[g.sel] === 'RESUME')) { go('play'); g.sfx.push('pause'); }
        else if (P.jump && rows[g.sel] === 'SETTINGS') { openSettings('pause'); g.sfx.push('select'); }
        else if (P.fire) { go('play'); g.sfx.push('pause'); } // B: back to the game
        else if (P.select) quit(!!T.select);
        else if (P.jump && rows[g.sel] === 'QUIT TO TITLE') quit(!!T.jump);
        return;
      }
      case 'perch': {
        const n = g.offer.length;
        if (P.left || P.up) g.sel = (g.sel + n - 1) % n;
        if (P.right || P.down) g.sel = (g.sel + 1) % n;
        if (g.t > 0.3 && anyOk(P)) {
          const id = g.offer[g.sel];
          const before = activeSynergies(g.run.held).map((s) => s.id);
          takePowerup(g.run, id);
          const fresh = activeSynergies(g.run.held).filter((s) => !before.includes(s.id));
          g.events.push({ type: 'powerup', id });
          g.sfx.push('powerup');
          if (fresh.length) g.toast = { text: `SYNERGY: ${fresh.map((s) => s.name).join(' + ')}`, t: 3 };
          g.offer = null;
          startRoom();
        }
        return;
      }
      case 'over':
        if (g.t >= TUNING.nightOverDelay && anyOk(P)) startCard(g.save.nextSeed);
        else if (g.t >= TUNING.nightOverDelay && P.select) go('title');
        return;
      case 'reveal':
        if (g.t > 0.4 && (anyOk(P) || P.fire)) {
          g.reveal += 1; g.t = 0;
          if (g.reveal >= REVEAL.length) {
            g.save.unmasked = true; persist();
            if (g.revealFromMenu) go('title', 2); else go('end');
          }
        }
        return;
      case 'end':
        if (g.t > 0.6 && anyOk(P)) {
          const opts2 = g.stashOptions();
          go('stash', g.save.stash ? Math.max(0, opts2.indexOf(g.save.stash)) : 0); // feel call: default to keeping something
        }
        return;
      case 'stash': {
        const o = g.stashOptions();
        if (P.up || P.left) g.sel = (g.sel + o.length - 1) % o.length;
        if (P.down || P.right) g.sel = (g.sel + 1) % o.length;
        if (g.t > 0.3 && anyOk(P)) {
          g.save.stash = o[g.sel];
          persist();
          g.events.push({ type: 'stash', id: o[g.sel] });
          startCard(g.save.nextSeed);
        }
        return;
      }
      default:
    }
  
    } finally {
      g.titleBalloon.step(dt, g.screen === 'title');
    }
  }
  return g;
}
