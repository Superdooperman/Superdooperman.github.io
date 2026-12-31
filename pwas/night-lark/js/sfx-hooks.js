// Post-sim sound hooks: zip, latch, creak and step. Brook's four extra stealth sounds have no engine
// event of their own, so this reads what the sim already says (this step's events and the world's
// flags) AFTER the step and names a sound. It is presentation only, like fx.js and wren.js:
//  - it never writes the world, never emits a sim event, and never touches hearing (a sound made
//    here is cosmetic: guards do not hear it, noiseKind / noiseRadius in stealth.js are the only
//    hearing);
//  - it keeps its own little timers (sidecar state), reset when the world changes.
// game.js stepPlay and the dev-room loop in main.js call step() once per fixed step, then play the
// returned { name, volume } list through audio.sfx.
//
//   zip    the sim's 'yank' (ZIP toward a hook, sim.js startYank) and 'tline-attach' (the second rope
//          that reels her onto a taut line). Never 'attach': sfx-attach already holds the zip rasp.
//          A set piece tear-off ('setpiece-tug') is the crack, not a zip.
//   latch  the sim's 'exit' (the exit hatch). Nothing else: no door-close exists in the sim.
//   creak  while she swings on a taut, moving line: a sparse timer, not an event.
//   step   a foot plant on the run cycle's contact frames, on the same phase wren.js advances;
//          quieter crouched or hidden, silent in the air, on a hook, a climb, a roll, a dodge and on
//          the taut line.
import { TUNING, WALK } from './config.js';
import { isRunning, isSwinging } from './wren.js';

export const SFX_HOOKS = Object.freeze({
  zipGap: 0.34, // s between zips (the file's length)
  // creak: only while swinging taut at speed (tiles/s); the interval tightens with speed
  creakMinSpeed: 2, creakFullSpeed: 12, creakSlow: 1.4, creakFast: 0.8, // s between creaks at the slow and the fast end
  creakVolLow: 0.6, creakVolHigh: 1,
  // step: the lark-run strip has 8 frames, 3 and 7 are flight frames, so the feet land on 4 and 0
  stepFrames: Object.freeze([0, 4]),
  stepGap: 0.1, // s: a floor under two plants
  stepVol: 1, stepVolCrouch: 0.55, stepVolHidden: 0.35,
});

/** True while her feet are the thing making the sound: on the ground, not on a hook or the taut
 *  line, not climbing, rolling or dodging, and the night is in play. (isRunning covers the rest.) */
export function canStep(w) {
  return !!w && w.phase === 'play' && !w.tl && !w.anchor && isRunning(w);
}

/** The level of a step: hidden is the quietest, then crouched, then a walk or run. */
export function stepVolume(w) {
  if (w.hidden) return SFX_HOOKS.stepVolHidden;
  if (w.crouch) return SFX_HOOKS.stepVolCrouch;
  return SFX_HOOKS.stepVol;
}

/** Can she creak: swinging on a line that is taut, not being zipped or warp-pulled, not on the taut line. */
export function canCreak(w) {
  return !!w && w.phase === 'play' && !w.tl && !!w.taut && !w.yank && !w.pull && isSwinging(w);
}

export function createSfxHooks() {
  const H = SFX_HOOKS;
  const s = { world: null, t: 0, zipAt: -Infinity, stepAt: -Infinity, walk: 0, seg: 0, creakT: 0, stats: { zip: 0, latch: 0, creak: 0, step: 0 } };

  function reset(w) { s.world = w; s.walk = 0; s.seg = 0; s.creakT = 0; s.zipAt = -Infinity; s.stepAt = -Infinity; s.t = 0; }

  /** One fixed step after the sim step. events: that step's world events (read only). Returns the
   *  sounds to play, as [{ name, volume }] (usually none). */
  function step(w, events, dt) {
    const out = [];
    if (!w) return out;
    if (w !== s.world) reset(w);
    dt = dt > 0 ? dt : 0;
    s.t += dt;
    const emit = (name, volume = 1) => { s.stats[name]++; out.push({ name, volume }); };

    // events the sim already emitted
    for (const e of events || []) {
      if ((e.type === 'yank' || e.type === 'tline-attach') && s.t - s.zipAt >= H.zipGap) { s.zipAt = s.t; emit('zip'); }
      else if (e.type === 'exit') emit('latch');
      else if (e.type === 'room-reset' || e.type === 'respawn') { s.walk = 0; s.seg = 0; s.creakT = 0; }
    }

    // creak: a sparse timer while she swings taut and moving
    if (canCreak(w)) {
      const sp = Math.hypot(w.vx, w.vy);
      if (sp >= H.creakMinSpeed) {
        const k = Math.min(1, (sp - H.creakMinSpeed) / (H.creakFullSpeed - H.creakMinSpeed));
        s.creakT += dt;
        if (s.creakT >= H.creakSlow + (H.creakFast - H.creakSlow) * k) { s.creakT = 0; emit('creak', H.creakVolLow + (H.creakVolHigh - H.creakVolLow) * k); }
      }
    } else s.creakT = 0;

    // step: the same run phase wren.js stepWrenAnim advances (16 fps at walk speed, scaled by |vx|),
    // with a plant each time it crosses a contact frame
    if (canStep(w)) {
      s.walk = (s.walk + dt * WALK.fps * Math.abs(w.vx) / TUNING.walkSpeed) % WALK.frames;
      const seg = Math.floor(s.walk / 4); // 0: frames 0-3, 1: frames 4-7; a new segment is a contact frame
      if (seg !== s.seg) {
        s.seg = seg;
        if (s.t - s.stepAt >= H.stepGap) { s.stepAt = s.t; emit('step', stepVolume(w)); }
      }
    } else { s.walk = 0; s.seg = 0; }
    return out;
  }
  return { step, reset, state: s, stats: s.stats };
}
