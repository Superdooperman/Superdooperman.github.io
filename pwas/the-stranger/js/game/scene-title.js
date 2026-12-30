// First light and last: the title vista, and the ride out under the credits.
import * as THREE from 'three';
import { trailX, groundHeight } from '../world/town.js';
import { audio } from '../audio.js';
import { lerp, damp } from '../engine/noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const HZ = 303;

export class TitleScene {
  static level = 'town';
  static sky = 'sunset';
  constructor(G) { this.G = G; }
  enter() {
    const { G } = this;
    G.setGoal('');
    G.mount();
    const h = G.horse;
    const x = trailX(HZ) + 2.4;
    h.root.position.set(x, groundHeight(x, HZ), HZ);
    h.root.rotation.y = Math.PI + 1.0;
    h.speed = 0;
    h.headDrop = 0;
    for (let i = 0; i < 3; i++) G.fx.tumbleweed(x - 26 + i * 13, HZ - 9 - i * 11, groundHeight, 32);
    G.fx.birds(x - 24, 44, HZ - 120, 4, 26);
    G.R.look.heat = 0.8;
    audio.music('title');
    audio.wind(0.45);
    this.menu();
  }

  menu() {
    const { G } = this;
    const { hud } = G;
    const back = () => this.menu();
    const saved = G.canContinue();
    hud.creditsStop();
    hud.titleScreen([
      ...(saved ? [{ label: 'Ride on', go: () => G.resumeSave() }] : []),
      { label: saved ? 'Begin again' : 'Ride in', go: () => G.newGame() },
      { label: 'Controls', go: () => hud.controls(back) }, { label: 'Settings', go: () => hud.settings(back) },
      { label: 'Credits', go: () => { hud.panel('Credits', '', [{ label: 'Done', go: back }], back); hud.closeMenu(); hud.credits(34, back); this.rolling = true; } },
    ]);
  }

  update() {
    const { G } = this;
    if (this.rolling && (G.input.hit.use || G.input.hit.back || G.input.hit.pause || G.input.hit.fire || G.input.hit.ok)) { this.rolling = false; this.menu(); }
    const a = G.hero.actor;
    a.headYaw = Math.sin(G.time * 0.21) * 0.35;
    G.horse.headDrop = Math.max(0, Math.sin(G.time * 0.13 - 1)) * 0.5;
  }

  camera() {
    const { G } = this;
    const cam = G.R.camera;
    const t = G.time;
    const h = G.horse.root.position;
    const off = 3.3 * Math.min(1.1, cam.aspect / 1.78); // keep man and horse whole on any screen
    cam.position.set(h.x - off + Math.sin(t * 0.07) * 0.3, h.y + 1.05 + Math.sin(t * 0.09) * 0.08, h.z + 8.1);
    cam.up.set(0, 1, 0);
    cam.lookAt(h.x - off + 0.1 + Math.sin(t * 0.05) * 0.2, h.y + 1.95, h.z - 8);
    if (cam.fov !== 38) { cam.fov = 38; cam.updateProjectionMatrix(); }
    G.R.look.dof = 0;
  }

  lights() { this.G.focus(this.G.horse.root.position, 14); }
}

export class EndingScene {
  static level = 'town';
  static sky = 'dusk';
  static card() { return ['Agua Mala', 'The well ran clear by Thursday']; }
  constructor(G) { this.G = G; this.pausable = true; }
  enter() {
    const { G } = this;
    G.save.health = 100;
    G.setGoal('');
    const h = G.horse;
    h.root.position.set(-1.5, 0, 50);
    h.root.rotation.y = 0.05;
    h.speed = 0;
    G.mount();
    this.mar = G.spawn('marisol', 1.35, 49.4, -Math.PI / 2, 'idle');
    this.boone = G.spawn('sheriff', 2.3, 50.6, -Math.PI / 2 - 0.3, 'lean');
    this.nito = G.spawn('ringer', 1.9, 48.2, -Math.PI / 2 + 0.4, 'idle');
    for (const p of G.people) p.turns = false;
    G.level.doorOpen = 1;
    G.level.openGate('mission');
    G.level.openGate('graves');
    audio.wind(0.35);
    G.hud.wide(true, true);
    G.dir.active = true;
    G.dir.dolly(9, { p: [4.6, 1.3, 45.2], t: [-0.4, 1.9, 50.2], fov: 38 }, { p: [4.2, 1.45, 45.8] });
  }

  start() {
    const { G } = this;
    const d = G.dir;
    d.active = true;
    d.run(async () => {
      const { mar, boone } = this;
      const him = G.hero;
      him.actor.headYaw = -0.9;
      await d.wait(1.2);
      await d.say('BOONE', 'Three thousand. As promised.', { person: boone.person });
      d.dolly(6, { p: [0.55, 1.75, 50.9], t: [-1.5, 2.45, 50.0], fov: 30 });
      await d.say('STRANGER', 'Take out what a well costs.', { person: him });
      d.dolly(6, { p: [-0.35, 1.75, 50.3], t: [1.5, 1.45, 49.5], fov: 32 });
      await d.say('MARISOL', 'You have a name, Stranger?', { person: mar.person });
      d.dolly(7, { p: [0.35, 1.9, 51.3], t: [-1.5, 2.5, 50.05], fov: 24 });
      await d.say('STRANGER', 'Had one. Traded it for the horse.', { person: him });
      him.actor.headYaw = 0;
      audio.music('ending', { fade: 0.4 });
      this.away = true;
      const h = G.horse;
      G.save.money = 0;
      d.shot(8, (k, t, c) => { const q = h.root.position; c.p.set(3.4, 0.6, 58.5); c.t.set(q.x, q.y + 1.75, q.z + 0.4); }, { fov: 36, shake: 0.12 });
      await d.wait(8);
      h.root.position.set(trailX(128), 0, 128);
      const s0 = V(trailX(120) - 1.8, groundHeight(trailX(120) - 1.8, 120) + 1.1, 119);
      d.shot(60, (k, t, c) => { c.p.copy(s0); c.p.y += Math.min(5, t * 0.10); c.t.set(lerp(h.root.position.x, trailX(200), 0.4), h.root.position.y + 2.6 + t * 0.03, h.root.position.z + 6); }, { fov: 34, shake: 0.12, ease: false });
      G.hud.credits(48, () => { G.go('title'); });
      this.credits = true;
    });
  }

  update(dt) {
    const { G } = this;
    const h = G.horse;
    if (this.away) {
      h.speed = lerp(h.speed, this.credits ? 2.1 : 1.7, damp(0.8, dt));
      const p = h.root.position;
      p.z += h.speed * dt;
      const want = p.z < 60 ? p.x * Math.exp(-dt * 0.3) : trailX(p.z);
      h.root.rotation.y = Math.atan2(want - p.x, h.speed * dt + 1e-6) * 0.5 + h.root.rotation.y * 0.5;
      p.x = want;
      p.y = groundHeight(p.x, p.z);
    }
    if (this.credits && (G.input.hit.use || G.input.hit.ok)) { this.credits = false; G.go('title'); }
  }

  camera() {}
  lights() { this.G.focus(this.G.horse.root.position, 16); }
}
