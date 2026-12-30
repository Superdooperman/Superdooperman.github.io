// The ride in. Three hundred metres of nothing, on purpose.
import * as THREE from 'three';
import { trailX, groundHeight } from '../world/town.js';
import { audio } from '../audio.js';
import { lerp, damp, clamp, angDelta, smooth } from '../engine/noise.js';

const START = 322;
const RAIL = { x: -4.55, z: 49.2 };
const F = new THREE.Vector3();
const T = new THREE.Vector3();

export class RideScene {
  static level = 'town';
  static sky = 'golden';
  static card() { return ['Three days out', 'and the water gone since yesterday']; }
  constructor(G) { this.G = G; this.pausable = true; this.play = true; this.off = 0; this.camYaw = 0; this.camPitch = 0; this.lines = 0; }

  enter() {
    const { G } = this;
    G.checkpoint('ride');
    G.mount();
    const h = G.horse;
    this.z = START;
    this.yaw = Math.PI;
    h.speed = 2.4;
    this.seat(0);
    for (let i = 0; i < 4; i++) G.fx.tumbleweed(trailX(290 - i * 55) - 20, 290 - i * 55, groundHeight, 40);
    G.fx.birds(-10, 40, 180, 5, 28);
    audio.music('ride');
    audio.wind(0.5);
    G.hud.mode('riding');
    G.hud.play(true);
    G.input.playing = true;
    G.R.look.heat = 1;
    G.setGoal('');
    G.hud.wide(true, true);
    G.dir.active = true;
    const x = trailX(300);
    const y = groundHeight(x - 2.6, 300);
    G.dir.dolly(7.5, { p: [x - 2.6, y + 0.45, 300], t: [trailX(START) + 0.3, y + 2.1, START], fov: 34 }, { p: [x - 2.6, y + 0.65, 300], t: [trailX(302) + 0.4, y + 1.7, 303] }, { ease: false });
  }

  start() {
    const { G } = this;
    const d = G.dir;
    d.active = true;
    d.run(async () => {
      await d.wait(1.4);
      await d.say('', 'The map called it Agua Mala.', { hold: true, sec: 2.4 });
      await d.say('', 'The horse had other names for it.', { hold: true, sec: 2.4 });
      d.free();
      d.active = false;
      G.hud.wide(false);
      G.hud.hint('{move} to ride', 7);
    });
  }

  seat(dt) {
    const h = this.G.horse;
    const x = trailX(this.z) + this.off;
    h.root.position.set(x, groundHeight(x, this.z), this.z);
    const ahead = 1.6;
    const fx = x + Math.sin(this.yaw) * ahead;
    const fz = this.z + Math.cos(this.yaw) * ahead;
    const slope = Math.atan2(groundHeight(fx, fz) - h.root.position.y, ahead);
    this.slope = lerp(this.slope ?? 0, slope, damp(6, dt || 1));
    h.root.rotation.set(-this.slope, this.yaw, 0, 'YXZ');
    this.G.player.pos.copy(h.root.position);
  }

  update(dt) {
    const { G } = this;
    const h = G.horse;
    const m = G.input.move;
    const free = !G.dir.active;
    if (this.parking) return this.park(dt);
    const near = smooth(92, 60, this.z);
    let want = free ? lerp(4.2, 8.8, clamp(-m.y)) - clamp(m.y) * 2.6 : 3.4;
    want = Math.min(want, lerp(9, 2.1, near));
    h.speed = lerp(h.speed, want, damp(1.3, dt));
    const steer = free ? m.x : 0;
    h.turn = lerp(h.turn, -steer, damp(4, dt));
    const wide = lerp(5.2, 1.6, near);
    // trail bearing, plus wherever he is leaning
    const slope = (trailX(this.z - 3) - trailX(this.z)) / -3;
    const base = Math.atan2(-slope, -1);
    this.off = clamp(this.off + steer * -1 * -h.speed * 0.38 * dt * 1, -wide, wide);
    this.yaw += angDelta(this.yaw, base - steer * 0.42) * damp(5, dt);
    this.z -= h.speed * dt;
    this.seat(dt);
    this.camYaw = lerp(this.camYaw - G.input.look.x, 0, damp(0.5, dt));
    this.camPitch = clamp(lerp(this.camPitch + G.input.look.y, 0, damp(0.6, dt)), -0.4, 0.5);
    if (Math.random() < dt * 0.25) audio.play('snort', { pos: h.root.position, gain: 0.3, wet: 0.1 });
    const say = (n, z, text, sec) => { if (this.lines === n && this.z < z && free) { this.lines++; G.dir.run(() => G.dir.say('', text, { hold: true, sec })); } };
    say(0, 212, 'Four crosses. One wagon. Nobody had taken the wheels.', 3.6);
    say(1, 126, 'Two hundred fourteen. Ninety-six. Thirty-one. Somebody kept correcting the sign.', 4.8);
    say(2, 78, 'Thirty-one people, and not one of them making noise.', 3.6);
    if (this.z < 57) { this.parking = 0.001; G.hud.goal(''); }
  }

  /** The last few steps he does himself. */
  park(dt) {
    const { G } = this;
    const h = G.horse;
    const p = h.root.position;
    const dx = RAIL.x - p.x;
    const dz = RAIL.z - p.z;
    const L = Math.hypot(dx, dz);
    if (this.parking < 1) {
      h.speed = lerp(h.speed, clamp(L * 0.9, 0.5, 1.9), damp(3, dt));
      this.yaw += angDelta(this.yaw, L > 0.8 ? Math.atan2(dx, dz) : Math.PI) * damp(3, dt);
      p.x += (dx / L) * h.speed * dt;
      p.z += (dz / L) * h.speed * dt;
      p.y = groundHeight(p.x, p.z);
      h.root.rotation.set(0, this.yaw, 0);
      G.player.pos.copy(p);
      if (L < 0.25) { this.parking = 1; h.speed = 0; G.player.camYaw = this.yaw; G.spot({ x: p.x, z: p.z, r: 5, label: 'Dismount', act: () => this.down() }); G.hud.hint('{use} to dismount', 12); }
    } else {
      h.speed = 0;
      this.yaw += angDelta(this.yaw, Math.PI) * damp(3, dt);
      h.root.rotation.set(0, this.yaw, 0);
      this.camYaw = clamp(this.camYaw - G.input.look.x, -2.2, 2.2);
      G.player.camYaw = this.yaw;
    }
  }

  down() {
    const { G } = this;
    const d = G.dir;
    G.spots.length = 0;
    G.hud.hint(null);
    d.active = true;
    d.run(async () => {
      G.hud.wide(true);
      const p = G.horse.root.position;
      d.dolly(3, { p: [p.x + 2.5, 0.32, p.z + 0.5], t: [p.x + 0.7, 0.55, p.z + 0.1], fov: 34 }, { p: [p.x + 2.4, 0.36, p.z + 0.3] }, { shake: 0.1 });
      await d.wait(0.7);
      audio.play('leather', { gain: 0.8 });
      audio.play('cloth', { gain: 0.6, delay: 0.1 });
      // boots first; that is all the introduction the town gets
      G.dismount();
      const x = p.x + 0.95;
      G.player.place(x, p.z + 0.05, Math.PI / 2);
      G.hero.poncho && (G.hero.actor.crouch = 0.6);
      audio.play('step0', { gain: 1 });
      audio.play('spur', { gain: 0.55, delay: 0.04, wet: 0.4 });
      G.fx.dust(G.player.pos, 1.0, 9, 0.5);
      await d.wait(0.25);
      G.hero.actor.crouch = 0;
      await d.wait(1.7);
      G.save.step = 'arrive';
      G.go('town', { fresh: true });
    });
  }

  camera(dt) {
    const { G } = this;
    const cam = G.R.camera;
    const h = G.horse.root.position;
    const k = clamp(G.horse.speed / 9);
    this.cy = this.cy === undefined ? this.yaw : this.cy + angDelta(this.cy, this.yaw) * damp(2.6, dt);
    const y = this.cy + this.camYaw;
    F.set(Math.sin(y), 0, Math.cos(y));
    const back = lerp(4.3, 5.4, k);
    cam.position.set(h.x - F.x * back - F.z * 1.05, h.y + 2.45 - this.camPitch * 2.6 + Math.sin(G.horse.phase * 6.28) * 0.03 * k, h.z - F.z * back + F.x * 1.05);
    cam.position.y = Math.max(cam.position.y, groundHeight(cam.position.x, cam.position.z) + 0.4);
    cam.up.set(0, 1, 0);
    cam.lookAt(T.set(h.x + F.x * 7, h.y + 2.0 + this.camPitch * 5, h.z + F.z * 7));
    const fov = lerp(50, 60, k);
    if (Math.abs(cam.fov - fov) > 0.02) { cam.fov = fov; cam.updateProjectionMatrix(); }
    G.R.look.dof = 0;
    G.R.look.fill = 0;
  }
}
