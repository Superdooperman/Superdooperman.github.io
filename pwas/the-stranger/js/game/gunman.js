// Hired men. They hide, they count, they lean out to shoot, and they give you just enough warning.
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, angDelta } from '../engine/noise.js';
import { Person } from '../models/people.js';
import { collide, groundAt, rayWorld } from './physics.js';
import { audio } from '../audio.js';

const A = new THREE.Vector3();
const B = new THREE.Vector3();
const D = new THREE.Vector3();
const KIT = {
  colt: { dmg: 13, burst: [1, 3], gap: 0.62, warn: 0.75, aimF: 1, sound: 'shotE' },
  rifle: { dmg: 24, burst: [1, 1], gap: 1.2, warn: 1.25, aimF: 1.25, sound: 'rifle' },
  shotgun: { dmg: 40, burst: [2, 2], gap: 0.75, warn: 0.85, aimF: 1.3, sound: 'shotgun' },
};

export class Gunman {
  constructor(G, spec) {
    this.G = G;
    this.spec = spec;
    this.person = new Person(spec.kind, { q: G.R.quality.foliage > 0.5 ? 0.6 : 0.42, quality: G.settings.quality, lod: G.R.quality.foliage > 0.5 ? 1 : 2 });
    this.gunKind = this.person.o.gun;
    this.kit = KIT[this.gunKind];
    this.pos = new THREE.Vector3(spec.x, spec.y || 0, spec.z);
    if (!spec.y) this.pos.y = groundAt(G.level, spec.x, spec.z, 0.5);
    this.yaw = spec.yaw ?? 0;
    this.hp = spec.boss ? 165 : 100;
    this.state = 'idle';
    this.t = 1 + Math.random();
    this.cover = 0;
    this.shots = 0;
    this.gap = 0;
    this.alive = true;
    this.stuck = 0;
    this.see = 0;
    this.vel = 0;
    const a = this.person.actor;
    a.stance = spec.stance || (Math.random() < 0.5 ? 'arms' : 'lean');
    if (this.person.long) a.stance = 'idle';
    a.step = () => audio.step(this.pos, false, false, 0.7);
    G.R.scene.add(this.person.root);
    this.sync();
  }

  sync() { this.person.root.position.copy(this.pos); this.person.root.rotation.y = this.yaw; }

  alarm(delay = 0) {
    if (!this.alive || this.state !== 'idle') return;
    this.state = 'wake';
    this.t = 0.25 + delay + Math.random() * 0.4;
  }

  sees() {
    const p = this.G.player;
    this.person.headPos(A);
    B.copy(p.pos).setY(p.pos.y + (p.rolling ? 0.6 : 1.35));
    D.subVectors(B, A);
    const d = D.length();
    this.dist = d;
    return !rayWorld(this.G.level, A, D.normalize(), d - 0.3, { ground: false });
  }

  face(x, z, dt, rate = 8) { this.yaw += angDelta(this.yaw, Math.atan2(x - this.pos.x, z - this.pos.z)) * damp(rate, dt); }

  pick(away) {
    const list = this.spec.cover;
    if (list.length < 2) return;
    const p = this.G.player.pos;
    const taken = this.G.scene.gang.filter((g) => g !== this && g.alive).map((g) => g.spec.cover[g.cover]);
    let best = -1;
    let bs = -1e9;
    list.forEach(([x, z], i) => {
      if (i === this.cover && away) return;
      if (taken.some((c) => Math.hypot(c[0] - x, c[1] - z) < 1.5)) return;
      const d = Math.hypot(x - p.x, z - p.z);
      const s = -Math.abs(d - 11) + Math.random() * 6 - (d < 4 ? 20 : 0);
      if (s > bs) { bs = s; best = i; }
    });
    if (best >= 0) { this.cover = best; this.state = 'move'; this.t = 5; this.stuck = 0; }
  }

  update(dt) {
    const { G, person, kit } = this;
    const a = person.actor;
    if (!this.alive) { person.update(dt); return; }
    const p = G.player;
    this.t -= dt;
    this.see -= dt;
    if (this.see <= 0) { this.see = 0.18; this.los = this.sees(); }
    let go = null;
    let speed = 0;
    a.aim = 0;
    a.crouch = 0;
    if (this.state !== 'idle') a.stance = 'idle';
    switch (this.state) {
      case 'idle':
        if (this.los && this.dist < 15 && p.alive) { audio.play('leather', { pos: this.pos, gain: 0.5 }); this.alarm(0.1); G.scene.alarm?.(); }
        break;
      case 'wake':
        this.face(p.pos.x, p.pos.z, dt);
        a.gun = 1;
        if (!person.armed) person.draw(true);
        if (this.t <= 0) { if (this.spec.hold) { this.state = 'hide'; this.t = 0.8; } else { this.pick(false); if (this.state === 'wake') { this.state = 'hide'; this.t = 0.8; } } }
        break;
      case 'move': {
        const [x, z] = this.spec.cover[this.cover];
        go = [x, z];
        speed = 3.9;
        const d = Math.hypot(x - this.pos.x, z - this.pos.z);
        if (d < 0.35 || this.t <= 0) { this.state = 'hide'; this.t = 0.5 + Math.random() * 0.9; go = null; }
        break;
      }
      case 'hide':
        a.crouch = 1;
        this.face(p.pos.x, p.pos.z, dt);
        if (this.t <= 0 && p.alive) {
          if (this.gunKind === 'shotgun' && this.dist > 11 && Math.random() < 0.75) { this.state = 'rush'; this.t = 3.2; break; }
          if (!this.los && !this.spec.hold && Math.random() < 0.45) { this.pick(true); break; }
          if (G.scene.token(this)) {
            this.state = 'aim';
            this.t = kit.warn * (this.spec.boss ? 0.85 : 1) + Math.random() * 0.25;
            this.shots = kit.burst[0] + Math.floor(Math.random() * (kit.burst[1] - kit.burst[0] + 1));
            audio.play('cock', { pos: this.pos, gain: 0.9, wet: 0.15 });
          } else this.t = 0.4 + Math.random() * 0.5;
        }
        break;
      case 'rush':
        // he has to get close, so he does
        go = [p.pos.x, p.pos.z];
        speed = 3.3;
        if (this.los && this.dist < 7.5) { this.state = 'aim'; this.t = kit.warn; this.shots = 2; audio.play('cock', { pos: this.pos, gain: 1, wet: 0.15 }); } else if (this.t <= 0) { this.pick(true); if (this.state === 'rush') { this.state = 'hide'; this.t = 1; } }
        break;
      case 'aim':
      case 'fire':
        a.aim = 1;
        this.face(p.pos.x, p.pos.z, dt, 11);
        this.gap -= dt;
        if (this.state === 'aim' && this.t <= 0) { this.state = 'fire'; this.gap = 0; }
        if (this.state === 'fire' && this.gap <= 0 && a.aimK > 0.8) {
          if (this.shots > 0 && p.alive) { this.shoot(); this.shots--; this.gap = kit.gap * (0.85 + Math.random() * 0.4); } else {
            G.scene.release(this);
            if (this.gunKind === 'shotgun') { this.state = 'break'; this.t = 2.5; audio.play('gate', { pos: this.pos, gain: 1 }); } else if (Math.random() < 0.38 && !this.spec.hold) this.pick(true);
            else { this.state = 'hide'; this.t = 1.0 + Math.random() * 1.5; }
            if (this.state === 'fire') { this.state = 'hide'; this.t = 1.2; }
          }
        }
        break;
      case 'break': {
        // both barrels empty: the undertaker told you about this
        const k = 1 - this.t / 2.5;
        a.reload = clamp(k, 0.001, 1);
        if (this.t < 1.2 && !this.fed) { this.fed = true; audio.play('shell', { pos: this.pos, gain: 0.9 }); audio.play('shell', { pos: this.pos, gain: 0.9, delay: 0.35 }); }
        if (this.t <= 0) { a.reload = 0; this.fed = false; this.pick(true); if (this.state === 'break') { this.state = 'hide'; this.t = 0.8; } }
        break;
      }
      default:
    }
    let vx = 0;
    let vz = 0;
    this.vel = lerp(this.vel, go ? speed : 0, damp(8, dt));
    if (go) {
      this.face(go[0], go[1], dt, 9);
      const L = Math.hypot(go[0] - this.pos.x, go[1] - this.pos.z) || 1;
      vx = ((go[0] - this.pos.x) / L) * this.vel;
      vz = ((go[1] - this.pos.z) / L) * this.vel;
      const x0 = this.pos.x;
      const z0 = this.pos.z;
      if (this.side) { vx += -((go[1] - z0) / L) * this.side * 3; vz += ((go[0] - x0) / L) * this.side * 3; }
      this.pos.x += vx * dt;
      this.pos.z += vz * dt;
      collide(G.level, this.pos, 0.3, this.pos.y);
      const moved = Math.hypot(this.pos.x - x0, this.pos.z - z0);
      if (moved < this.vel * dt * 0.35) { this.stuck += dt; if (this.stuck > 0.25) { this.side = (this.side || (Math.random() < 0.5 ? 1 : -1)) * (this.stuck > 1.1 ? -1 : 1); if (this.stuck > 1.1) this.stuck = 0.3; } } else { this.stuck = Math.max(0, this.stuck - dt * 0.5); if (!this.stuck) this.side = 0; }
      this.pos.y = groundAt(G.level, this.pos.x, this.pos.z, this.pos.y);
    }
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    a.vz = go ? vx * s + vz * c : 0;
    a.vx = go ? vx * c - vz * s : 0;
    if (a.aim) {
      const m = person.chestPos(A);
      B.copy(p.pos).setY(p.pos.y + (p.rolling ? 0.5 : 1.25));
      D.subVectors(B, m);
      a.aimYaw = clamp(angDelta(this.yaw, Math.atan2(D.x, D.z)), -1, 1);
      a.aimPitch = Math.atan2(D.y - 0.12, Math.hypot(D.x, D.z));
    }
    a.headYaw = this.state === 'idle' ? Math.sin(G.time * 0.4 + this.spec.x) * 0.5 : clamp(angDelta(this.yaw, Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z)), -0.9, 0.9);
    this.sync();
    person.update(dt);
  }

  shoot() {
    const { G, person, kit } = this;
    const p = G.player;
    const m = person.muzzle(new THREE.Vector3());
    B.copy(p.pos).setY(p.pos.y + (p.rolling ? 0.45 : 1.25));
    const d = m.distanceTo(B);
    const sp = p.vel.length();
    let odds = clamp(0.86 - d * 0.017, 0.12, 0.9) * kit.aimF * (p.rolling ? 0 : 1) * lerp(1, 0.42, smooth(1.5, 4.4, sp)) * (this.spec.boss ? 1.1 : 1) * G.mercy();
    if (this.gunKind === 'shotgun') odds *= d < 9 ? 1.2 : 0.7;
    const dir = B.clone().sub(m).normalize();
    const clear = !rayWorld(G.level, m, dir, d - 0.35, { ground: false });
    const hits = clear && Math.random() < odds;
    if (!hits && clear) {
      // near enough to hear, never by accident
      const off = 0.45 + Math.random() * 0.9;
      const an = Math.random() * 6.28;
      B.x += Math.cos(an) * off;
      B.y += Math.abs(Math.sin(an)) * off * 0.9;
      B.z += Math.sin(an + 1) * off;
      dir.copy(B).sub(m).normalize();
    }
    person.actor.recoil = 1;
    G.fx.muzzle(m, dir, this.gunKind === 'colt' ? 1 : 1.5);
    audio.play(kit.sound, { pos: m, gain: 1.15, wet: 0.45, ref: 12 });
    if (hits) {
      G.fx.tracer(m, B.clone());
      let dmg = kit.dmg;
      if (this.gunKind === 'shotgun') dmg *= clamp(1.25 - d * 0.075, 0.25, 1);
      p.hurt(Math.round(dmg * G.mercy()), this.pos);
    } else {
      const w = rayWorld(G.level, m, dir, 90);
      G.fx.tracer(m, w ? w.p : m.clone().addScaledVector(dir, 90));
      G.strike(w, dir, 'gang');
      if (clear) audio.play('whizz', { gain: 0.6, rate: 0.9 + Math.random() * 0.4, wet: 0.05 });
    }
  }

  hurt(part, dir, dmg = 0) {
    if (!this.alive) return false;
    this.alarm();
    const n = dmg || { head: 200, body: 55, leg: 34 }[part];
    this.hp -= n;
    this.person.actor.hit = 1;
    if (this.hp > 0) {
      if (this.state === 'aim') this.t += 0.35;
      if (Math.random() < 0.5 && this.state !== 'break') { this.G.scene.release(this); this.state = 'hide'; this.t = 0.7 + Math.random(); }
      return false;
    }
    this.alive = false;
    this.G.scene.release(this);
    const a = this.person.actor;
    a.aim = 0;
    a.reload = 0;
    a.crouch = 0;
    a.dead = 0;
    const back = Math.cos(angDelta(this.yaw, Math.atan2(dir.x, dir.z))) < 0;
    a.deathStyle = back ? (Math.random() < 0.6 ? 0 : 2) : 1;
    audio.play('fall', { pos: this.pos, gain: 0.9, delay: 0.55 });
    this.G.scene.onKill?.(this);
    return true;
  }

  dispose() { this.person.dispose(); }
}
