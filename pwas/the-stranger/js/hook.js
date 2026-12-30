import { setSetting } from './settings.js';

// window.__DRIFTER__: lets tests and screenshots hold the clock, step it, and jump to any beat of the story.
export function installHook(G, THREE) {
  const { input } = G;
  const settle = async (n = 6) => { for (let i = 0; i < n; i++) await Promise.resolve(); };
  const H = {
    ready: false, G, THREE,
    hold(on = true) { G.held = on; G.fast = on; },
    /** Advance the clock by hand; draw only when asked, since drawing is the slow part. */
    async step(sec, { dt = 1 / 30, render = false } = {}) {
      const n = Math.max(1, Math.round(sec / dt));
      for (let i = 0; i < n; i++) { G.update(dt); await settle(); }
      if (render) G.R.render();
      return H.state();
    },
    async until(f, max = 60, dt = 1 / 30) { const n = Math.round(max / dt); for (let i = 0; i < n; i++) { if (f(H.state(), G)) return true; G.update(dt); await settle(); } return f(H.state(), G); },
    async idle() { while (G.loading) await new Promise((r) => setTimeout(r, 15)); await settle(); },
    /** Change the Stranger's face the way the settings screen does ('bearded' or 'classic'), and wait until he wears it. */
    async face(name) { setSetting('face', name); await G.facing; await settle(); return H.state().face; },
    /** Jump to a chapter: title ride town writ mission nave return paid duel ending */
    async goto(step, save = {}) {
      if (step === 'title') { await G.go('title'); return H.state(); }
      const base = { arrive: 0, writ: 1, mission: 1, nave: 1, return: 1, paid: 1, duel: 1, ending: 1 }[step] ? { met: { bill: true, card: true, nito: true, bell: true, fight: true }, spare: 30 } : {};
      G.save = { ...G.save, step: step === 'town' ? 'arrive' : step, money: ['paid', 'duel'].includes(step) ? 1000 : 0, ammo: 6, spare: 18, health: 100, flask: 0, plate: false, oil: false, deaths: 0, duels: 0, took: {}, met: {}, ...base, ...save };
      G.saved = structuredClone(G.save);
      await G.goStep(G.save.step);
      return H.state();
    },
    async press(b, sec = 0.07) { input.inject(b, true); await H.step(sec); input.inject(b, false); await H.step(0.04); return H.state(); },
    hold_(b, on) { input.inject(b, on); },
    stick: (...a) => input.stick(...a),
    /** Point the player's eye at a spot in the world. */
    aimAt(x, y, z) {
      const p = G.player;
      for (let i = 0; i < 4; i++) { p.camera(1); const c = G.R.camera.position; const dx = x - c.x; const dy = y - c.y; const dz = z - c.z; p.camYaw = Math.atan2(dx, dz); p.camPitch = Math.atan2(dy, Math.hypot(dx, dz)); }
    },
    async skipTalk(max = 60) { return H.until(() => { if (!G.dir.active) return true; if (G.dir.talking) { input.inject('use', !input.held.use); } else input.inject('use', false); return false; }, max).finally(() => input.inject('use', false)); },
    state() {
      const p = G.player;
      return { scene: G.sceneName, loading: G.loading, paused: G.paused, cut: G.dir.active, step: G.save.step, face: G.hero?.face, goal: G.goal, line: G.dir.last, save: structuredClone(G.save), device: input.device, menu: G.hud.menuState(), pos: p ? [p.pos.x, p.pos.y, p.pos.z].map((v) => +v.toFixed(2)) : null, alive: p?.alive, rolling: p?.rolling, aiming: p?.aiming,
        men: G.scene?.gang?.filter((g) => g.alive).length ?? 0, phase: G.scene?.phase, clock: G.scene?.clock, result: G.scene?.result, riding: !!G.riding, music: G.audio.playing, prompt: G.near()?.label ?? null, draws: G.R.renderer.info.render.calls, tris: G.R.renderer.info.render.triangles };
    },
  };
  window.__DRIFTER__ = H;
}
