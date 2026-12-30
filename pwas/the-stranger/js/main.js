// Boot: settings, renderer, assets, then the title.
import * as THREE from 'three';
import settings, { onSetting } from './settings.js';
import { createRenderer } from './engine/renderer.js';
import { createSky } from './world/sky.js';
import { createEffects } from './vfx/effects.js';
import { createInput } from './input.js';
import { createHud } from './hud/hud.js';
import { audio } from './audio.js';
import { createGame } from './game/game.js';
import { fontsReady } from './world/kit.js';
import { headFiles, faceMeshes, faceUrls, FACES } from './models/people.js';
import * as assets from './engine/assets.js';
import { installHook } from './hook.js';

const $ = (s) => document.querySelector(s);
const fail = (m) => { $('#bootmsg').textContent = m; $('.load').hidden = true; };

async function boot() {
  const canvas = $('#view');
  let R;
  try { R = createRenderer(canvas, settings); } catch (e) { console.warn(e.message); fail('This browser would not give us WebGL 2. Try another, or turn on hardware acceleration.'); return; }
  const sky = createSky(R);
  const fx = createEffects(R);
  const input = createInput(canvas, $('#touch'));
  const hud = createHud(input);
  input.onDevice = hud.device;
  input.gesture = () => audio.init();
  for (const t of ['pointerup', 'touchend', 'click']) addEventListener(t, () => audio.init(), { passive: true });
  input.onPad = (on) => hud.toast(on ? 'Controller <b>connected</b>' : 'Controller <b>disconnected</b>');
  const bar = $('.load i');
  assets.progress.on = (n, t) => { bar.style.width = `${Math.round((n / t) * 100)}%`; };
  const G = createGame(R, sky, fx, input, hud);
  installHook(G, THREE);
  const kinds = ['vane', 'cuervo', 'banditA', 'banditB', 'banditC', 'shotgunner', 'undertaker', 'sheriff', 'ringer', 'marisol', 'peon'];
  await Promise.all([fontsReady(), assets.loadMeshes([...headFiles(kinds), ...faceMeshes(settings.face), 'hand_open', 'hand_grip', 'hand_fist', 'hand_open_lo', 'hand_grip_lo', 'hand_fist_lo', 'horse', 'poncho'])]);
  G.boot();
  await G.go('title');
  $('#boot').classList.add('gone');
  setTimeout(() => $('#boot').remove(), 900);
  window.__DRIFTER__.ready = true;

  onSetting((k) => { if (k === 'quality') { R.applyQuality(); assets.setAnisotropy(settings.quality === 'low' ? 2 : 8); } });
  R.renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); G.held = true; hud.card('The light went', 'Reload the page to carry on from the last checkpoint'); });

  let last = performance.now();
  const loop = (now) => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (G.held || document.hidden) return;
    G.frame(Math.max(0.001, dt));
    if (!G.paused && !G.loading) R.governor(dt);
  };
  requestAnimationFrame(loop);
  if ('serviceWorker' in navigator && isSecureContext) {
    navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then((reg) => {
      // everything fetched before the worker woke up goes in the saddlebag too
      const urls = performance.getEntriesByType('resource').map((e) => e.name).filter((u) => u.startsWith(location.origin));
      // and the face he is not wearing, so it can be changed out of range
      const spare = Object.keys(FACES).flatMap(faceUrls).map((u) => new URL(u, location.href).href);
      reg.active?.postMessage({ keep: [location.href.split(/[?#]/)[0], ...new Set([...urls, ...spare])] });
    }).catch(() => {});
  }
}
boot().catch((e) => { console.error(e); fail('Something spooked the horse. Reload to try again.'); });
