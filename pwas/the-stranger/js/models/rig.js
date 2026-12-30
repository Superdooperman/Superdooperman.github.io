// The human skeleton, its solver, and every procedural pose in the game.
// The figure faces +Z; his right (gun) side is -X. All bones are world-aligned in the bind pose.
import * as THREE from 'three';
import { clamp, lerp, smooth, damp } from '../engine/noise.js';

const D = 0.5; // sin 30: arms are bound 30 degrees out from the body
const K = 0.8660254;
export const ARM_A = 0.29;
export const ARM_B = 0.265;
export const LEG_A = 0.44;
export const LEG_B = 0.41;

const side = (s) => {
  const S = s > 0 ? 'L' : 'R';
  const sx = 0.195 * s;
  return [
    [`clav${S}`, 'chest', [0.03 * s, 1.49, -0.01]],
    [`arm${S}`, `clav${S}`, [sx, 1.468, -0.02]],
    [`fore${S}`, `arm${S}`, [sx + ARM_A * D * s, 1.468 - ARM_A * K, -0.02]],
    [`hand${S}`, `fore${S}`, [sx + (ARM_A + ARM_B) * D * s, 1.468 - (ARM_A + ARM_B) * K, -0.02]],
    [`thigh${S}`, 'hips', [0.095 * s, 0.94, 0]],
    [`shin${S}`, `thigh${S}`, [0.095 * s, 0.50, 0]],
    [`foot${S}`, `shin${S}`, [0.095 * s, 0.09, 0]],
    [`toe${S}`, `foot${S}`, [0.095 * s, 0.035, 0.115]],
  ];
};
export const BONES = [
  ['hips', null, [0, 0.98, 0]], ['spine', 'hips', [0, 1.10, 0]], ['chest', 'spine', [0, 1.28, 0]], ['neck', 'chest', [0, 1.53, -0.02]], ['head', 'neck', [0, 1.63, -0.015]],
  ...side(1), ...side(-1),
];
export const BI = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
export const BP = Object.fromEntries(BONES.map((b) => [b[0], new THREE.Vector3(...b[2])]));

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const t1 = V();
const t2 = V();
const t3 = V();
const t4 = V();
const t5 = V();
const t6 = V();
const m1 = new THREE.Matrix4();
const m2 = new THREE.Matrix4();
const q1 = new THREE.Quaternion();
const e1 = new THREE.Euler();
const Y = V(0, 1, 0);

/** Rotation that carries the bind frame (d0, u0) onto (d, u). */
function frameQuat(out, d0, u0, d, u) {
  t4.crossVectors(d0, u0).normalize();
  t5.crossVectors(t4, d0).normalize();
  m1.makeBasis(d0, t5, t4);
  t4.crossVectors(d, u);
  if (t4.lengthSq() < 1e-8) t4.crossVectors(d, Y);
  t4.normalize();
  t5.crossVectors(t4, d).normalize();
  m2.makeBasis(d, t5, t4);
  return out.setFromRotationMatrix(m2.multiply(m1.transpose()));
}

const DOWN = V(0, -1, 0);
const FWD = V(0, 0, 1);
const ARM_D = { L: V(D, -K, 0), R: V(-D, -K, 0) };

export class Rig {
  constructor(scale = 1) {
    this.root = new THREE.Group(); // stands on the ground, turns with the character
    this.tilt = new THREE.Group(); // falls, rolls and lying down
    this.root.add(this.tilt);
    this.bones = [];
    this.q = []; // model-space rotations
    this.p = []; // model-space positions
    this.local = [];
    for (const [name, parent, pos] of BONES) {
      const b = new THREE.Bone();
      b.name = name;
      const i = this.bones.length;
      if (parent) {
        const j = BI[parent];
        b.position.set(...pos).sub(BP[parent]);
        this.bones[j].add(b);
        b.userData.parent = j;
      } else {
        b.position.set(...pos);
        b.userData.parent = -1;
        this.tilt.add(b);
      }
      this.bones.push(b);
      this.q.push(new THREE.Quaternion());
      this.p.push(V(...pos));
      this.local.push(b.position.clone());
      this[name] = i;
    }
    this.hipsOff = V();
    this.tilt.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(this.bones); // bind pose at natural size, then scale the whole man
    this.tilt.scale.setScalar(scale);
  }

  bone(name) { return this.bones[BI[name]]; }

  /** Set a bone's local rotation and refresh its model-space transform. Parents first. */
  rot(name, x, y, z) {
    const i = BI[name];
    this.bones[i].quaternion.setFromEuler(e1.set(x, y, z, 'YXZ'));
    this.fk(i);
  }

  fk(i) {
    const b = this.bones[i];
    const j = b.userData.parent;
    if (j < 0) {
      b.position.copy(this.local[i]).add(this.hipsOff);
      this.q[i].copy(b.quaternion);
      this.p[i].copy(b.position);
    } else {
      this.q[i].copy(this.q[j]).multiply(b.quaternion);
      this.p[i].copy(this.local[i]).applyQuaternion(this.q[j]).add(this.p[j]);
    }
  }

  /** Give a bone an absolute model-space rotation. */
  setModel(name, q) {
    const i = BI[name];
    const j = this.bones[i].userData.parent;
    this.bones[i].quaternion.copy(this.q[j]).invert().multiply(q);
    this.fk(i);
  }

  /** Two-bone solve. pole is the direction the joint should point. */
  limb(up, lo, target, pole, la, lb, d0, knee) {
    const iu = BI[up];
    this.bones[iu].quaternion.identity();
    this.fk(iu);
    const o = this.p[iu];
    t1.copy(target).sub(o);
    const dist = clamp(t1.length(), Math.abs(la - lb) + 0.02, la + lb - 0.0015);
    t1.normalize();
    const a = (la * la - lb * lb + dist * dist) / (2 * dist);
    const h = Math.sqrt(Math.max(0, la * la - a * a));
    t2.copy(pole).addScaledVector(t1, -pole.dot(t1));
    if (t2.lengthSq() < 1e-6) t2.set(0, 0, 1).addScaledVector(t1, -t1.z);
    t2.normalize();
    t3.copy(t1).multiplyScalar(a).addScaledVector(t2, h); // joint relative to the root of the limb
    t6.copy(t1).multiplyScalar(dist).sub(t3).normalize(); // lower direction
    t3.normalize();
    if (!knee) t2.negate();
    this.setModel(up, frameQuat(q1, d0, FWD, t3, t2));
    this.setModel(lo, frameQuat(q1, d0, FWD, t6, t2));
  }

  arm(S, target, pole) { this.limb(`arm${S}`, `fore${S}`, target, pole, ARM_A, ARM_B, ARM_D[S], false); }
  leg(S, target, pole) { this.limb(`thigh${S}`, `shin${S}`, target, pole, LEG_A, LEG_B, DOWN, true); }

  /** Point the fingers along dir with the thumb side toward up. */
  hand(S, dir, up) { this.setModel(`hand${S}`, frameQuat(q1, ARM_D[S], FWD, dir, up)); }
  handRelax(S, bend = 0.12) {
    this.bone(`hand${S}`).quaternion.setFromEuler(e1.set(-bend, 0, 0, 'YXZ'));
    this.fk(BI[`hand${S}`]);
  }
  foot(S, pitch, yaw, toe = 0) {
    const i = BI[`foot${S}`];
    q1.setFromEuler(e1.set(pitch, yaw, 0, 'YXZ'));
    this.setModel(`foot${S}`, q1);
    this.rot(`toe${S}`, toe, 0, 0);
    return i;
  }
}

// ---------------------------------------------------------------- animation

const hipQ = new THREE.Quaternion();
const footT = { L: V(), R: V() };
const handT = { L: V(), R: V() };
const pole = V();
const aimV = V();
const tmp = V();
const up = V();

/**
 * One performer. Callers set the public fields and call update(dt); everything eases on its own.
 */
export class Actor {
  constructor(rig) {
    this.rig = rig;
    this.t = Math.random() * 10;
    this.phase = 0;
    this.vx = 0; // velocity in the character's own frame, m/s
    this.vz = 0;
    this.speed = 0;
    this.aim = 0; // wanted 0/1
    this.aimK = 0;
    this.aimYaw = 0; // relative to facing
    this.aimPitch = 0;
    this.twoHand = false;
    this.recoil = 0;
    this.crouch = 0;
    this.crouchK = 0;
    this.reload = 0; // 0..1 while reloading
    this.roll = -1; // 0..1 while rolling
    this.hit = 0;
    this.dead = -1; // seconds since death
    this.deathStyle = 0;
    this.stance = 'idle'; // idle, duel, ride, sit, lean, talk, arms, hatTip
    this.stanceK = {};
    this.headYaw = 0;
    this.headPitch = 0;
    this.talk = 0;
    this.lean = 0;
    this.gun = 0; // 1 when a pistol is out but lowered
    this.breath = 1;
    this.female = false;
    this.step = null; // called on every footfall
    this.lastPhase = 0;
    this.ground = null; // optional (x, z) => height in root space
    this.saddle = { y: 0, pitch: 0 };
  }

  k(name) { return this.stanceK[name] || 0; }

  update(dt) {
    const R = this.rig;
    this.t += dt;
    const t = this.t;
    for (const s of ['duel', 'ride', 'sit', 'lean', 'talk', 'arms', 'hatTip', 'cower', 'drink']) {
      this.stanceK[s] = lerp(this.stanceK[s] || 0, this.stance === s ? 1 : 0, damp(s === 'duel' ? 5 : 7, dt));
    }
    this.aimK = lerp(this.aimK, this.aim, damp(this.aim ? 20 : 9, dt));
    this.crouchK = lerp(this.crouchK, this.crouch, damp(10, dt));
    this.recoil *= Math.exp(-dt * 11);
    this.hit *= Math.exp(-dt * 6);
    this.lean = lerp(this.lean, clamp(this.vx * 0.03, -0.14, 0.14), damp(6, dt));
    const sp = Math.hypot(this.vx, this.vz);
    this.speed = lerp(this.speed, sp, damp(12, dt));
    if (this.dead >= 0) return this.fall(dt);
    if (this.roll >= 0) return this.tumble();
    R.tilt.rotation.set(0, 0, 0);
    R.tilt.position.set(0, 0, 0);

    const v = this.speed;
    const run = smooth(2.2, 4.0, v);
    const go = smooth(0.05, 0.6, v);
    const stride = lerp(1.35, 2.75, run) * (this.female ? 0.85 : 1);
    this.phase = (this.phase + (sp * dt) / stride) % 1;
    const ph = this.phase;
    if (this.step && go > 0.5) {
      if ((this.lastPhase < 0.02 || this.lastPhase > ph) && ph >= 0 && this.lastPhase > ph) this.step(1);
      else if (this.lastPhase < 0.5 && ph >= 0.5) this.step(-1);
    }
    this.lastPhase = ph;
    const ride = this.k('ride');
    const sit = this.k('sit');
    const duel = this.k('duel');
    const seated = Math.max(ride, sit);
    const a = this.aimK;

    // --- pelvis
    const bob = go * (Math.sin(ph * Math.PI * 4 + (run > 0.5 ? 2.4 : 0.6)) * lerp(0.016, 0.042, run));
    const br = Math.sin(t * 1.5) * 0.5 + 0.5;
    const shift = Math.sin(t * 0.43) * (1 - go) * (1 - seated) * (1 - duel);
    const cr = Math.max(this.crouchK, this.k('cower'));
    R.hipsOff.set(shift * 0.022 + go * Math.sin(ph * Math.PI * 2) * 0.016, bob - 0.012 - run * 0.055 - cr * 0.36 - duel * 0.025 - a * go * 0.02, -cr * 0.05);
    if (ride) R.hipsOff.lerp(tmp.set(0, 0.0, 0), ride);
    if (sit) R.hipsOff.lerp(tmp.set(0, -0.43, -0.02), sit);
    const hipYaw = go * Math.sin(ph * Math.PI * 2) * lerp(0.10, 0.20, run) * Math.sign(this.vz || 1) * (1 - a * 0.7);
    const fwd = clamp(this.vz * 0.045, -0.08, 0.24) * go;
    R.rot('hips', fwd * 0.55 + cr * 0.22 + this.saddle.pitch * ride, hipYaw + a * 0.22, shift * 0.035 - this.lean + go * Math.cos(ph * Math.PI * 2) * 0.035);
    // --- trunk: faces the aim, counter-swings when walking
    const ay = clamp(this.aimYaw, -1.2, 1.2) * a;
    const ap = clamp(this.aimPitch, -0.9, 0.9) * a;
    const counter = -hipYaw * 1.5;
    const slouch = this.k('lean') * 0.05 + 0.02;
    R.rot('spine', fwd * 0.35 + cr * 0.26 + slouch + sit * 0.05 - ap * 0.2 - this.hit * 0.25, counter * 0.4 + ay * 0.35 - a * 0.10, -shift * 0.03 + this.hit * 0.1);
    R.rot('chest', fwd * 0.1 - br * 0.012 * this.breath + cr * 0.14 - ap * 0.35 + this.talk * Math.sin(t * 3.1) * 0.015 - this.hit * 0.25, counter * 0.6 + ay * 0.45 - a * 0.12 + duel * 0.06, -shift * 0.02);
    const hy = clamp(this.headYaw, -1.1, 1.1);
    const trunkYaw = hipYaw + a * 0.22 + counter + ay * 0.8 - a * 0.22 + duel * 0.06;
    const headYaw = lerp(hy, this.aimYaw, a) - trunkYaw;
    const headPitch = lerp(this.headPitch, -this.aimPitch, a) - (fwd + cr * 0.62 + slouch - ap * 0.55) * 0.8;
    const nod = this.talk * (Math.sin(t * 5.3) * 0.03 + Math.sin(t * 2.1) * 0.03);
    R.rot('neck', headPitch * 0.4, headYaw * 0.45, 0);
    R.rot('head', headPitch * 0.6 + nod - this.hit * 0.2, headYaw * 0.55 + this.talk * Math.sin(t * 1.7) * 0.05, a * 0.05 + shift * 0.02);

    // --- legs
    hipQ.copy(R.q[0]);
    for (const S of ['L', 'R']) {
      const s = S === 'L' ? 1 : -1;
      const p = (ph + (S === 'L' ? 0 : 0.5)) % 1;
      const st = lerp(0.60, 0.36, run);
      const A = (stride * st) / 2;
      let along;
      let lift = 0;
      let pitch = 0;
      let toe = 0;
      if (p < st) {
        const q = p / st;
        along = lerp(A, -A, q);
        pitch = lerp(-0.30, 0, smooth(0, 0.18, q)) + smooth(0.68, 1, q) * 0.55;
        lift = smooth(0.68, 1, q) * 0.055;
        toe = -smooth(0.68, 1, q) * 0.45;
      } else {
        const q = (p - st) / (1 - st);
        const e = q * q * (3 - 2 * q);
        along = lerp(-A, A, e);
        lift = lerp(0.055, 0, q) + Math.sin(q * Math.PI) * lerp(0.07, 0.30, run) * (1 - 0.35 * q);
        pitch = lerp(0.55 + run * 0.7, -0.30, smooth(0, 0.75, q));
        toe = lerp(-0.45, 0, smooth(0, 0.4, q));
      }
      const dx = v > 0.01 ? this.vx / Math.max(sp, 0.01) : 0;
      const dz = v > 0.01 ? this.vz / Math.max(sp, 0.01) : 1;
      const wide = lerp(lerp(0.115, 0.06, go), 0.17, duel) + cr * 0.05 + a * (1 - go) * 0.05;
      const stag = (duel * 0.05 + a * 0.12 + cr * 0.16) * (1 - go) * s; // left foot leads
      const back = dz < -0.2 ? -1 : 1;
      const f = footT[S].set(s * wide + dx * along * go, 0.09 + lift * go, dz * along * go + stag - cr * 0.02);
      if (this.ground) f.y += this.ground(f.x, f.z);
      pole.set(s * (0.10 + duel * 0.12 + cr * 0.35), 0, 1);
      let fp = pitch * go * back;
      let yaw = s * (0.16 + duel * 0.12) * (1 - go);
      if (seated) {
        if (ride) {
          f.lerp(tmp.set(s * 0.345, 0.985 - 0.68, 0.10), ride);
          pole.lerp(tmp.set(s * 0.75, 0.1, 1), ride);
          fp = lerp(fp, -0.12, ride);
          yaw = lerp(yaw, s * 0.25, ride);
        }
        if (sit) {
          f.lerp(tmp.set(s * 0.14, 0.09, 0.40 + s * 0.05), sit);
          pole.lerp(tmp.set(s * 0.2, 1, 1), sit);
        }
      }
      R.leg(S, f, pole);
      R.foot(S, fp, yaw, toe * go);
    }

    // --- arms
    const sw = Math.sin(ph * Math.PI * 2) * go;
    const chest = R.q[BI.chest];
    for (const S of ['L', 'R']) {
      const s = S === 'L' ? 1 : -1;
      R.rot(`clav${S}`, 0, 0, s * (a * 0.05 + run * 0.04 + cr * 0.06));
      const swing = -s * sw * lerp(0.17, this.cloaked ? 0.15 : 0.27, run) // a man in a poncho keeps his elbows in
        * Math.sign(this.vz || 1);
      const bend = run * (this.cloaked ? 0.13 : 0.19);
      const h = handT[S];
      // relaxed: just off the hip
      h.set(s * lerp(0.275, 0.25, run), 0.925 + bend + Math.abs(swing) * 0.12 + bob, 0.055 + swing + run * 0.07);
      pole.set(s * 0.75, -0.1 - (this.cloaked ? run * 0.9 : 0), this.cloaked ? run * 0.45 - 1 : -1);
      if (S === 'R') {
        if (duel) h.lerp(tmp.set(-0.335, 0.985, 0.075), duel); // the hand hangs beside the gun
        if (this.gun && !a) h.lerp(tmp.set(-0.27, 1.02 + bend * 0.5, 0.20 + swing * 0.6), this.gun * (1 - go * 0.3));
      } else if (duel) h.lerp(tmp.set(0.30, 0.95, 0.10), duel);
      this.special(S, s, h, pole, t);
      if (sit) { h.lerp(tmp.set(s * 0.165, 0.625, 0.27), sit * (1 - 0.6 * this.talk * (S === 'R' ? 1 : 0))); pole.lerp(tmp.set(s, -0.15, -0.7), sit); }
      if (ride) {
        h.lerp(S === 'L' ? tmp.set(0.06, 1.10 + bob, 0.34) : tmp.set(-0.215, 1.045 + bob, 0.21), ride);
        pole.lerp(tmp.set(s * 0.8, -0.4, -0.6), ride);
      }
      let handSet = false;
      if (a > 0.01 || this.reload > 0) {
        const yaw = this.aimYaw;
        const pit = this.aimPitch + this.recoil * 0.15;
        aimV.set(Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit));
        const sh = R.p[BI[`arm${S}`]];
        if (S === 'R') {
          const reach = (this.twoHand ? 0.36 : 0.515) - this.recoil * 0.03;
          const g = tmp.copy(R.p[BI.armR]).lerp(up.copy(R.p[BI.head]).setY(R.p[BI.head].y - 0.01), 0.40).setY(lerp(R.p[BI.armR].y, R.p[BI.head].y, 0.35));
          g.addScaledVector(aimV, reach);
          if (this.twoHand) g.y -= 0.12;
          const rl = this.reload > 0 ? smooth(0, 0.12, this.reload) * (1 - smooth(0.88, 1, this.reload)) : 0;
          if (rl) g.lerp(t1.set(-0.10, 1.20, 0.30).applyQuaternion(chest).setY(1.18), rl);
          h.lerp(g, Math.max(a, rl));
          pole.lerp(t1.set(-0.5, -1, -0.25), Math.max(a, rl));
          R.arm(S, h, pole);
          if (Math.max(a, rl) > 0.02) {
            const dir = t6.copy(aimV); // the barrel climbs more than the arm does
            if (this.recoil > 0.01) { const m = this.aimPitch + this.recoil * 0.55; dir.set(Math.sin(yaw) * Math.cos(m), Math.sin(m), Math.cos(yaw) * Math.cos(m)); }
            if (rl) dir.lerp(t1.set(0.35, 0.75, 0.6).normalize(), rl).normalize();
            const natural = t3.copy(ARM_D.R).applyQuaternion(R.q[BI.foreR]);
            const w = Math.max(a, rl);
            const d = V().copy(natural).lerp(dir, w).normalize();
            R.hand(S, d, up.set(0, 1, 0).addScaledVector(d, -d.y));
            handSet = true;
          }
          if (handSet) continue;
        } else if (this.twoHand || this.reload > 0) {
          const rl = this.reload > 0 ? smooth(0, 0.12, this.reload) * (1 - smooth(0.88, 1, this.reload)) : 0;
          const w = Math.max(this.twoHand ? a : 0, rl);
          const gun = R.p[BI.handR];
          const g = tmp.copy(sh);
          if (this.twoHand && !rl) g.copy(handT.R).addScaledVector(aimV, 0.30).add(t1.set(0.03, -0.05, 0));
          else {
            const pick = Math.sin(this.reload * Math.PI * 12) * 0.5 + 0.5;
            g.set(gun.x + 0.09, gun.y + 0.04 - pick * 0.10, gun.z + 0.02 - pick * 0.08).lerp(t1.set(0.13, 1.0, 0.16), pick * 0.6);
          }
          h.lerp(g, w);
          pole.lerp(t1.set(0.6, -1, -0.2), w);
        } else {
          // off hand steadies him
          h.lerp(tmp.set(0.27, 1.02, 0.02), a * 0.7);
        }
      }
      R.arm(S, h, pole);
      if (S === 'R' && duel > 0.05 && !handSet) this.rig.handRelax(S, 0.10 + duel * 0.10 + Math.sin(t * 7) * duel * 0.03);
      else if (ride > 0.5) R.hand(S, t1.set(-s * 0.55, -0.1, 0.8).normalize(), up.set(0, 1, 0.1).normalize());
      else R.handRelax(S, 0.10 + run * 0.2);
    }
  }

  /** Bits of business: folded arms, a tipped hat, a drink, a talking hand. */
  special(S, s, h, pl, t) {
    const arms = this.k('arms');
    if (arms) {
      h.lerp(S === 'L' ? tmp.set(-0.13, 1.235, 0.225) : tmp.set(0.14, 1.20, 0.20), arms);
      pl.lerp(tmp.set(s, -0.55, 0.25), arms);
    }
    const talk = this.k('talk');
    if (talk && S === 'R') {
      const g = smooth(-0.2, 0.6, Math.sin(t * 1.3)) * talk;
      h.lerp(tmp.set(-0.20 + Math.sin(t * 2.3) * 0.05, 1.12 + Math.sin(t * 3.1) * 0.05, 0.33), g);
      pl.lerp(tmp.set(-0.6, -1, -0.1), g);
    }
    const tip = this.k('hatTip');
    if (tip && S === 'R') {
      h.lerp(tmp.set(-0.115, 1.76, 0.17), tip);
      pl.lerp(tmp.set(-1, -0.5, 0.2), tip);
    }
    const cow = this.k('cower');
    if (cow) {
      h.lerp(tmp.set(s * 0.13, 1.27, 0.12), cow);
      pl.lerp(tmp.set(s, -0.6, 0.6), cow);
    }
    const drink = this.k('drink');
    if (drink && S === 'L') {
      const up2 = smooth(0.75, 1, Math.sin(t * 0.5));
      h.lerp(tmp.set(lerp(0.16, 0.05, up2), lerp(1.06, 1.60, up2), lerp(0.36, 0.20, up2)), drink);
      pl.lerp(tmp.set(1, -0.8, 0), drink);
    }
    const lean = this.k('lean');
    if (lean) h.lerp(tmp.set(s * 0.21, 0.99, 0.10), lean * 0.8); // thumbs in the belt
  }

  curl(k, arms = 1) {
    const R = this.rig;
    R.hipsOff.set(0, -0.42 * k, 0);
    R.rot('hips', 0.5 * k, 0, 0);
    R.rot('spine', 0.6 * k, 0, 0);
    R.rot('chest', 0.5 * k, 0, 0);
    R.rot('neck', 0.4 * k, 0, 0);
    R.rot('head', 0.35 * k, 0, 0);
    for (const S of ['L', 'R']) {
      const s = S === 'L' ? 1 : -1;
      R.leg(S, footT[S].set(s * 0.11, lerp(0.09, 0.20, k), lerp(0, 0.10, k)), pole.set(s * 0.25, 0.3, 1));
      R.foot(S, 0.4 * k, 0);
      R.rot(`clav${S}`, 0, 0, 0);
      R.arm(S, handT[S].set(s * 0.22, lerp(0.95, 0.52, k), lerp(0.05, 0.42, k) * arms), pole.set(s, -0.3, -0.2));
      R.handRelax(S, 0.3);
    }
  }

  tumble() {
    const r = this.roll;
    const k = smooth(0, 0.16, r) * (1 - smooth(0.80, 1, r));
    this.curl(k);
    const spin = smooth(0.06, 0.86, r) * Math.PI * 2;
    const R = this.rig;
    const c = lerp(0.62, 0.36, k);
    R.tilt.rotation.set(spin, 0, 0);
    R.tilt.position.set(0, c - Math.cos(spin) * c * 1.0 + 0, -Math.sin(spin) * c);
  }

  fall(dt) {
    this.dead += dt;
    const R = this.rig;
    const d = this.dead;
    const style = this.deathStyle % 3;
    const buckle = smooth(0, 0.35, d);
    const go = clamp((d - 0.10) / 0.62);
    const drop = go * go * (1 + 0);
    const bounce = d > 0.72 ? Math.exp(-(d - 0.72) * 9) * Math.sin((d - 0.72) * 22) * 0.05 : 0;
    const dirn = style === 1 ? 1 : -1; // onto his face, or his back
    const ang = dirn * (drop * (Math.PI / 2) * 0.985 + bounce);
    const jolt = Math.exp(-d * 5);
    R.hipsOff.set(0, -0.16 * buckle * (1 - drop * 0.75), 0);
    R.rot('hips', 0, 0, style === 2 ? 0.25 * drop : 0);
    R.rot('spine', -dirn * 0.10 * drop - jolt * 0.35, style === 2 ? 0.5 * drop : 0.1, 0);
    R.rot('chest', -jolt * 0.35 - dirn * 0.05, style === 2 ? 0.4 * drop : -0.1, 0);
    R.rot('neck', -jolt * 0.2, 0, 0.1 * drop);
    R.rot('head', dirn < 0 ? 0.05 : -0.10, 0.75 * drop, 0.15 * drop);
    for (const S of ['L', 'R']) {
      const s = S === 'L' ? 1 : -1;
      const f = footT[S].set(s * lerp(0.10, 0.20, drop), 0.09 + (S === 'R' ? 0.20 * drop * (1 - drop * 0.3) : 0.02), (S === 'R' ? 0.20 : 0.04) * drop * -dirn);
      R.leg(S, f, pole.set(s * 0.5, 0, 1));
      R.foot(S, 0.5 * drop, s * 0.5 * drop);
      R.rot(`clav${S}`, 0, 0, 0);
      const fling = Math.sin(clamp(d / 0.8) * Math.PI);
      handT[S].set(s * lerp(0.3, S === 'L' ? 0.62 : 0.55, drop), lerp(1.0, S === 'L' ? 1.52 : 1.12, drop), -dirn * (0.05 + fling * 0.45) + dirn * drop * 0.0 + 0.02);
      R.arm(S, handT[S], pole.set(s, -0.2, -0.6 * dirn));
      R.handRelax(S, 0.2);
    }
    const lieY = 0.125 * drop;
    R.tilt.rotation.set(ang, 0, 0);
    R.tilt.position.set(0, lieY + 0, -dirn * 0.0);
  }
}
