// The man himself: movement, the camera at his shoulder, and what his right hand does.
import * as THREE from 'three';
import { clamp, lerp, damp, smooth, angDelta } from '../engine/noise.js';
import { collide, groundAt, rayWorld, rayPerson } from './physics.js';
import { audio } from '../audio.js';
import { rumble } from '../settings.js';

const F = new THREE.Vector3();
const RT = new THREE.Vector3();
const O = new THREE.Vector3();
const D = new THREE.Vector3();
const T = new THREE.Vector3();
const PV = new THREE.Vector3();
export const ROLL = 0.66;

export class Player {
  constructor(G, person) {
    this.G = G;
    this.person = person;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.reset();
    person.actor.step = () => {
      const f = this.wood();
      audio.step(this.pos, f, true, this.vel.length() > 3 ? 1.3 : 0.8);
      if (!f) G.fx.dust(this.pos, this.vel.length() > 3 ? 0.42 : 0.2, this.vel.length() > 3 ? 3 : 1, 0.12);
    };
  }

  reset() {
    Object.assign(this, { yaw: 0, camYaw: 0, camPitch: 0.02, aimK: 0, aiming: false, hip: 0, want: false, cool: 0, rollT: -1, rollCd: 0, reloadT: -1, reloadN: 0, reloadDone: 0, spread: 0, kick: 0, sinceHurt: 9, sinceShot: 9, alive: true, combat: false, back: 2.5, shake: 0, enabled: true, sway: 0 });
    this.vel.set(0, 0, 0);
    const a = this.person.actor;
    Object.assign(a, { dead: -1, roll: -1, reload: 0, aim: 0, crouch: 0, stance: 'idle', headYaw: 0, headPitch: 0, vx: 0, vz: 0, gun: 0 });
    this.person.head.squint = this.person.head.rest;
    this.person.draw(false);
    this.person.throwWant = 0;
  }

  place(x, z, yaw = 0, cam = yaw) {
    this.pos.set(x, 0, z);
    this.pos.y = groundAt(this.G.level, x, z, 0.4);
    this.yaw = yaw;
    this.camYaw = cam;
    this.camPitch = 0.0;
    this.vel.set(0, 0, 0);
    this.sync();
  }

  wood() { const p = this.pos; return this.G.level.floors.some((f) => p.x > f.x0 && p.x < f.x1 && p.z > f.z0 && p.z < f.z1); }
  sync() { this.person.root.position.copy(this.pos); this.person.root.rotation.y = this.yaw; }
  get rolling() { return this.rollT >= 0; }
  get reloading() { return this.reloadT >= 0; }

  forward(out = new THREE.Vector3()) { const c = Math.cos(this.camPitch); return out.set(Math.sin(this.camYaw) * c, Math.sin(this.camPitch), Math.cos(this.camYaw) * c); }

  control(dt, inp) {
    const S = this.G.save;
    const act = this.person.actor;
    if (!this.alive || !this.enabled) { this.vel.multiplyScalar(Math.exp(-dt * 10)); this.aiming = false; this.want = false; this.move(dt, 0, 0); return; }
    this.sinceHurt += dt;
    this.sinceShot += dt;
    this.cool -= dt;
    this.rollCd -= dt;
    this.hip -= dt;

    // --- looking
    let sx = inp.look.x;
    let sy = inp.look.y;
    const assist = inp.device !== 'kbm' ? this.nearest(this.aiming ? 0.16 : 0.07) : null;
    if (assist && this.aiming) {
      sx *= 0.62;
      sy *= 0.62;
      const pull = damp(this.justAimed > 0 ? 13 : 2.1, dt);
      this.camYaw += assist.dy * pull;
      this.camPitch += assist.dp * pull;
    }
    this.justAimed = (this.justAimed || 0) - dt;
    this.camYaw -= sx;
    this.camPitch = clamp(this.camPitch + sy, -1.0, 0.95);

    // --- moving
    const mx = inp.move.x;
    const mz = -inp.move.y;
    const mag = Math.min(1, Math.hypot(mx, mz));
    const s = Math.sin(this.camYaw);
    const c = Math.cos(this.camYaw);
    const wx = -c * mx + s * mz;
    const wz = s * mx + c * mz;

    if (inp.hit.roll && this.rollT < 0 && this.rollCd <= 0) {
      this.rollYaw = mag > 0.2 ? Math.atan2(wx, wz) : this.yaw;
      this.rollT = 0;
      this.reloadT = -1;
      act.reload = 0;
      audio.play('roll', { gain: 0.55 });
      audio.play('cloth', { gain: 0.4, delay: 0.05 });
      rumble(12);
    }
    if (this.rollT >= 0) {
      this.rollT += dt;
      const k = this.rollT / ROLL;
      this.yaw += angDelta(this.yaw, this.rollYaw) * damp(30, dt);
      act.roll = Math.min(1, k);
      act.aim = 0;
      const v = 6.4 * (1 - smooth(0.7, 1, k) * 0.6);
      this.vel.set(Math.sin(this.rollYaw) * v, 0, Math.cos(this.rollYaw) * v);
      if (Math.random() < dt * 26) this.G.fx.dust(this.pos, 0.6, 1, 0.3);
      if (k >= 1) { this.rollT = -1; act.roll = -1; this.rollCd = 0.22; }
      this.move(dt);
      return;
    }

    // --- the gun
    const aimHeld = inp.held.aim && !this.noGun;
    const was = this.aiming;
    this.aiming = (aimHeld || this.hip > 0) && !this.noGun;
    if (this.aiming && !was) { this.justAimed = 0.32; if (!this.person.armed) { this.person.draw(true); audio.play('leather', { gain: 0.5 }); } audio.play('cock', { gain: 0.4, delay: 0.08 }); }
    if (inp.hit.fire && !this.noGun) { this.want = true; if (!aimHeld) this.hip = Math.max(this.hip, 0.95); }
    if (inp.hit.reload && !this.noGun) this.reload();
    if (this.reloadT >= 0) this.reloading_(dt);
    if (this.want && this.cool <= 0 && act.aimK > 0.72) this.fire();
    if (this.want && this.reloadT >= 0 && S.ammo > 0) { this.reloadT = -1; act.reload = 0; }

    // walking, running, or stalking with the gun up
    const top = this.aiming ? 2.0 : this.reloadT >= 0 ? 2.6 : inp.walk || mag < 0.55 ? 1.75 : 4.6;
    const sp = mag > 0.08 ? top * (top > 3 ? Math.max(0.75, mag) : Math.max(0.7, mag)) : 0;
    const dirl = Math.hypot(wx, wz) || 1;
    T.set((wx / dirl) * sp, 0, (wz / dirl) * sp);
    this.vel.lerp(T, damp(sp > 0 ? 9 : 12, dt));
    if (this.aiming) this.yaw += angDelta(this.yaw, this.camYaw) * damp(18, dt);
    else if (sp > 0.1) this.yaw += angDelta(this.yaw, Math.atan2(this.vel.x, this.vel.z)) * damp(10, dt);

    act.aim = this.aiming ? 1 : 0;
    act.gun = this.person.armed && !this.aiming ? 1 : 0;
    this.person.throwWant = this.aiming || this.reloadT >= 0 ? 1 : this.person.armed ? 0.6 : 0;
    if (this.person.armed && !this.aiming && !this.combat && this.sinceShot > 2.4 && this.reloadT < 0 && act.aimK < 0.05) { this.person.draw(false); audio.play('leather', { gain: 0.35, rate: 0.8 }); }
    const rel = angDelta(this.yaw, this.camYaw);
    act.aimYaw = clamp(rel, -1.2, 1.2);
    act.aimPitch = this.camPitch;
    act.headYaw = clamp(rel, -0.9, 0.9) * (sp > 0.2 ? 0.35 : 0.85);
    act.headPitch = -this.camPitch * 0.5;
    this.move(dt);

    // --- the body mends a little; whiskey does the rest
    if (S.health < 45 && this.sinceHurt > 5) S.health = Math.min(45, S.health + dt * 7);
    if (S.health <= 38 && this.sinceHurt > 1.6 && S.flask > 0) {
      S.flask--;
      S.health = Math.min(100, S.health + 60);
      audio.play('drink', { gain: 0.6 });
      this.G.hud.toast('<b>Whiskey.</b> For medicinal purposes');
    }
  }

  move(dt) {
    const p = this.pos;
    p.x += this.vel.x * dt;
    p.z += this.vel.z * dt;
    collide(this.G.level, p, 0.32, p.y);
    const g = groundAt(this.G.level, p.x, p.z, p.y);
    p.y = g > p.y ? lerp(p.y, g, damp(22, dt)) : Math.max(g, p.y - Math.max(1.5, (p.y - g) * 12) * dt);
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    const a = this.person.actor;
    a.vz = this.vel.x * s + this.vel.z * c;
    a.vx = this.vel.x * c - this.vel.z * s;
    this.sync();
  }

  reload() {
    const S = this.G.save;
    if (this.reloadT >= 0 || S.ammo >= 6) return;
    if (S.spare <= 0) { audio.play('dry', { gain: 0.5 }); this.G.hud.toast('No cartridges left'); return; }
    this.reloadT = 0;
    this.reloadN = Math.min(6 - S.ammo, S.spare);
    this.reloadDone = 0;
    if (!this.person.armed) this.person.draw(true);
    audio.play('gate', { gain: 0.5 });
  }

  reloading_(dt) {
    const S = this.G.save;
    const each = 0.25;
    const total = 0.38 + this.reloadN * each + 0.24;
    this.reloadT += dt;
    this.person.actor.reload = clamp(this.reloadT / total, 0.001, 1);
    const n = Math.min(this.reloadN, Math.floor((this.reloadT - 0.38) / each + 1));
    while (this.reloadDone < n) { this.reloadDone++; S.ammo++; S.spare--; audio.play('shell', { gain: 0.42, vary: 0.12 }); }
    if (this.reloadT >= total) { this.reloadT = -1; this.person.actor.reload = 0; audio.play('cock', { gain: 0.45 }); }
  }

  /** Closest living target to the line of sight, as angles still to turn. */
  nearest(cone) {
    const cam = this.G.R.camera.position;
    let best = null;
    for (const e of this.G.targets()) {
      e.person.chestPos(T);
      T.y += 0.08;
      D.subVectors(T, cam);
      const d = D.length();
      if (d > 60) continue;
      const dy = angDelta(this.camYaw, Math.atan2(D.x, D.z));
      const dp = Math.asin(D.y / d) - this.camPitch;
      const off = Math.hypot(dy, dp);
      if (off < cone && (!best || off < best.off)) {
        D.normalize();
        const w = rayWorld(this.G.level, cam, D, d - 0.4, { ground: false });
        if (!w) best = { off, dy, dp, e, d };
      }
    }
    return best;
  }

  fire() {
    const { G } = this;
    const S = G.save;
    this.want = false;
    this.cool = 0.34;
    if (S.ammo <= 0) { audio.play('dry', { gain: 0.6 }); this.cool = 0.25; if (S.spare > 0) this.reload(); return; }
    S.ammo--;
    this.sinceShot = 0;
    if (this.hip > 0) this.hip = 0.9;
    const cam = G.R.camera;
    cam.updateMatrixWorld();
    this.forward(F);
    const sp = 0.0035 + this.spread * 0.016;
    D.copy(F);
    const near = G.input.device !== 'kbm' ? this.nearest(0.035) : null;
    if (near) { near.e.person.chestPos(T); T.y += 0.06; D.subVectors(T, cam.position).normalize(); }
    D.x += (Math.random() - 0.5) * sp;
    D.y += (Math.random() - 0.5) * sp;
    D.z += (Math.random() - 0.5) * sp;
    D.normalize();
    // the eye picks the spot; the barrel has to reach it
    PV.copy(this.pos).setY(this.pos.y + 1.45);
    O.copy(cam.position).addScaledVector(D, Math.max(0, T.subVectors(PV, cam.position).dot(D)));
    const seen = G.bullet(O, D, 140, this.person);
    const spot = seen ? seen.p : O.clone().addScaledVector(D, 140);
    const m = this.person.muzzle();
    const dir = spot.clone().sub(m).normalize();
    let hit = seen;
    const block = rayWorld(G.level, PV, T.subVectors(spot, PV).normalize(), spot.distanceTo(PV) - 0.12, { ground: false });
    if (block) hit = block;
    G.fx.muzzle(m, dir);
    G.fx.tracer(m, hit ? hit.p : spot);
    audio.play('shot', { gain: 0.95, wet: 0.5, vary: 0.03 });
    audio.play('cock', { gain: 0.25, delay: 0.17 });
    this.person.actor.recoil = 1;
    this.kick = 1;
    this.camPitch += 0.014;
    this.camYaw += (Math.random() - 0.5) * 0.008;
    this.spread = Math.min(1.4, this.spread + 0.55);
    rumble(18);
    G.input.vibrate(90, 0.55);
    G.strike(hit, dir, 'player');
    G.scene.onShot?.(hit, dir);
    G.noise(this.pos);
    if (S.ammo === 0 && S.spare > 0 && this.combat) this.autoReload = 0.5;
  }

  hurt(dmg, from) {
    const { G } = this;
    if (!this.alive || !this.enabled) return false;
    if (this.rollT >= 0 && this.rollT < ROLL * 0.82) return false;
    const S = G.save;
    const dx = from.x - this.pos.x;
    const dz = from.z - this.pos.z;
    G.hud.hurtFrom(-angDelta(this.camYaw, Math.atan2(dx, dz)));
    if (S.plate && S.health - dmg <= 0) {
      S.plate = false;
      audio.play('metal', { gain: 1, wet: 0.3 });
      G.hud.toast('The stove door took it. <b>Good stove.</b>');
      G.R.look.flash = 0.2;
      this.sinceHurt = 0;
      return false;
    }
    S.health = Math.max(0, S.health - dmg);
    this.sinceHurt = 0;
    this.shake = 1;
    this.person.actor.hit = 1;
    G.R.look.hurt = Math.min(1, G.R.look.hurt + 0.5);
    audio.play('flesh', { gain: 0.8 });
    rumble(45);
    G.input.vibrate(160, 0.9);
    G.fx.hit(this.person.chestPos(T), D.set(-dx, 0, -dz).normalize());
    if (S.health <= 0) this.die();
    return true;
  }

  die() {
    this.alive = false;
    this.aiming = false;
    const a = this.person.actor;
    a.aim = 0;
    a.roll = -1;
    a.reload = 0;
    a.dead = 0;
    a.deathStyle = 0;
    audio.play('fall', { gain: 0.8, delay: 0.55 });
    this.G.scene.onDeath?.();
  }

  camera(dt) {
    const cam = this.G.R.camera;
    const L = this.G.R.look;
    if (this.autoReload > 0 && (this.autoReload -= dt) <= 0 && this.alive && this.G.save.ammo === 0) this.reload();
    this.spread = Math.max(0, this.spread - dt * 1.9);
    this.kick *= Math.exp(-dt * 9);
    this.shake *= Math.exp(-dt * 7);
    this.aimK = lerp(this.aimK, this.aiming ? 1 : 0, damp(this.aiming ? 14 : 7, dt));
    const k = this.aimK;
    const low = this.rollT >= 0 ? Math.sin(clamp(this.rollT / ROLL) * Math.PI) * 0.45 : 0;
    const run = clamp((this.vel.length() - 2.5) / 2);
    this.forward(F);
    RT.set(-Math.cos(this.camYaw), 0, Math.sin(this.camYaw));
    PV.copy(this.pos);
    this.eyeY = lerp(this.eyeY ?? PV.y, PV.y, damp(14, dt));
    if (Math.abs(this.eyeY - PV.y) > 1.5) this.eyeY = PV.y;
    PV.y = this.eyeY + 1.56 - low - (this.alive ? 0 : 0.5);
    const inside = this.G.level.inside?.(this.pos) ? 1 : 0;
    const want = lerp(lerp(2.55, 1.75, inside), 1.62, k);
    // step out to the shoulder first, then back, stopping short of walls
    const side = lerp(0.54, 0.66, k);
    let w = rayWorld(this.G.level, PV, RT, side + 0.2, { ground: false });
    const so = w ? Math.max(0, w.t - 0.2) : side;
    PV.addScaledVector(RT, so);
    D.copy(F).negate();
    D.y += 0.05;
    D.normalize();
    w = rayWorld(this.G.level, PV, D, want + 0.25, { ground: false });
    const room = w ? Math.max(0.25, w.t - 0.22) : want;
    this.back = room < this.back ? room : lerp(this.back, room, damp(7, dt));
    cam.position.copy(PV).addScaledVector(D, this.back);
    cam.position.y = Math.max(cam.position.y, this.G.level.ground(cam.position.x, cam.position.z) + 0.25);
    const T0 = this.G.time;
    const sh = this.shake * 0.02 + run * 0.0012;
    cam.up.set(0, 1, 0);
    const br = (1 - k * 0.6) * 0.0016;
    T.copy(cam.position).add(F);
    T.x += Math.sin(T0 * 47) * sh + Math.sin(T0 * 0.8) * br;
    T.y += Math.sin(T0 * 39) * sh + Math.sin(T0 * 1.1) * br + this.kick * 0.012;
    cam.lookAt(T);
    const fov = lerp(lerp(55, 58.5, run), 41, k);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    this.person.root.visible = this.back > 0.42;
    L.dof = 0;
    L.focus = 14;
    L.fill = 0;
  }
}
void rayPerson;
