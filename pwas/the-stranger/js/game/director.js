// Cutscenes as plain async functions, timed by the game clock so they pause, slow down and test cleanly.
import * as THREE from 'three';
import { clamp, smooth } from '../engine/noise.js';

export class Cut extends Error {}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function createDirector(G) {
  let waits = [];
  let shot = null;
  let speech = null;
  const d = {
    active: false, talking: false,
    wait(sec, skip = false) { return new Promise((ok, no) => waits.push({ t: sec, ok, no, skip })); },
    until(f) { return new Promise((ok, no) => waits.push({ f, ok, no })); },
    /** Stop every running script where it stands. */
    cancel() {
      const w = waits;
      waits = [];
      for (const x of w) x.no(new Cut());
      shot = speech = null;
      d.active = d.talking = false;
      G.hud.say();
      G.hud.skippable(false);
      G.hud.wide(false);
    },
    run(f) { return Promise.resolve().then(f).catch((e) => { if (!(e instanceof Cut)) { console.error(e); throw e; } }); },
    /** A line of dialogue: stays long enough to read, or until the player moves it along. */
    async say(who, text, { sec = 0, person = null, hold = false } = {}) {
      G.hud.say(who, text);
      d.last = text;
      if (person) { person.actor.talk = 1; speech = person; }
      d.talking = !hold;
      G.hud.skippable(!hold);
      try { await d.wait(sec || 1.25 + text.length * 0.052, !hold); } finally {
        if (person) person.actor.talk = 0;
        speech = null;
        d.talking = false;
        G.hud.skippable(false);
        G.hud.say();
      }
      await d.wait(0.12);
    },
    /** Take the camera. f(k, t, cam) fills p (where) and t (looking at); k eases 0..1 over sec. */
    shot(sec, f, { fov = 40, dof = 0, focus = null, shake = 0.25, fill = 0, ease = true } = {}) { shot = { f, sec, t: 0, fov, dof, focus, shake, fill, ease }; d.apply(0); },
    /** Straight move between two set-ups. */
    dolly(sec, a, b, o) {
      const [p0, t0, p1, t1] = [V(...a.p), V(...a.t), V(...(b?.p || a.p)), V(...(b?.t || a.t))];
      d.shot(sec, (k, _t, c) => { c.p.lerpVectors(p0, p1, k); c.t.lerpVectors(t0, t1, k); if (b?.fov) c.fov = a.fov + (b.fov - a.fov) * k; }, { fov: a.fov || 40, ...o });
    },
    /** The Leone close-up: eyes, brim to cheekbone, and nothing else. */
    eyes(person, { sec = 3, side = 0.18, fov = 14.5, dist = 0.62, push = 0.05, dy = 0.004 } = {}) {
      const h = V();
      const f = V();
      const r = V();
      d.shot(sec, (k, t, c) => {
        person.head.blinkAt = 1.5; // nobody blinks first
        person.head.blink = 0;
        const g = person.head.group;
        g.updateWorldMatrix(true, false);
        h.set(0, 0.002 + dy, 0.07).applyMatrix4(g.matrixWorld);
        f.set(Math.sin(side), 0.03, Math.cos(side)).transformDirection(g.matrixWorld);
        c.p.copy(h).addScaledVector(f, dist - push * k);
        c.t.copy(h);
        void r;
      }, { fov, dof: 1.1, focus: dist - 0.015, shake: 0.03, fill: 0.55, ease: false });
    },
    /** Hold on a gun hand. */
    hand(person, { sec = 2, fov = 22 } = {}) {
      const h = V();
      d.shot(sec, (k, t, c) => {
        person.hands.R.holder.getWorldPosition(h);
        const y = person.root.rotation.y;
        const s = Math.sin(y - 0.9);
        const q = Math.cos(y - 0.9);
        c.p.set(h.x + s * (0.98 - k * 0.1), h.y + 0.04, h.z + q * (0.98 - k * 0.1));
        c.t.set(h.x, h.y - 0.02, h.z);
      }, { fov, dof: 0.9, focus: 0.9, shake: 0.06, fill: 0.3 });
    },
    free() { shot = null; },
    get shooting() { return !!shot; },
    c: { p: V(), t: V(), fov: 40 },
    apply(dt) {
      if (!shot) return false;
      shot.t += dt;
      const s = shot;
      const c = d.c;
      c.fov = s.fov;
      const k = clamp(s.t / s.sec);
      s.f(s.ease ? smooth(0, 1, k) : k, s.t, c);
      const cam = G.R.camera;
      const n = s.shake * 0.0045 * c.p.distanceTo(c.t);
      const T = G.time;
      cam.position.copy(c.p);
      cam.up.set(0, 1, 0);
      cam.lookAt(c.t.x + Math.sin(T * 0.9) * n + Math.sin(T * 2.3) * n * 0.4, c.t.y + Math.sin(T * 1.13 + 2) * n, c.t.z + Math.sin(T * 0.7 + 1) * n);
      if (cam.fov !== c.fov) { cam.fov = c.fov; cam.updateProjectionMatrix(); }
      const L = G.R.look;
      L.dof = s.dof;
      L.focus = s.focus ?? c.p.distanceTo(c.t);
      L.fill = s.fill;
      return true;
    },
    update(dt) {
      const I = G.input.hit;
      const press = I.use || I.ok || (d.active && I.fire) || (G.input.device === 'pad' && (I.back || I.reload)); // A, B or X on a pad
      const now = waits;
      waits = [];
      for (const w of now) {
        if (w.f ? w.f() : ((w.t -= dt) <= 0 || (w.skip && press && d.talking))) w.ok();
        else waits.push(w);
      }
      if (press && d.talking) { I.use = I.fire = I.ok = false; if (G.input.device === 'pad') I.back = I.roll = I.reload = false; }
      if (speech) speech.actor.talk = 1;
    },
  };
  return d;
}
