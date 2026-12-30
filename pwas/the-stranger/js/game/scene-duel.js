// Sad Hollow. Three men, three tolls, and a great deal of looking.
import * as THREE from 'three';
import { audio } from '../audio.js';
import { lerp, damp, clamp, smooth } from '../engine/noise.js';
import { rumble } from '../settings.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const T1 = 50.53; // the tolls sit on the score: beats 64, 80 and 96 at 76 to the minute
const T2 = 63.16;
const T3 = 75.6;
const SKIP = 43.5;
const BACK = 60.2; // a second try starts here
const W1 = V();
const W2 = V();

export class DuelScene {
  static level = 'graveyard';
  static sky = 'bleach';
  static card() { return ['Sad Hollow', 'Noon']; }
  constructor(G, opts) { this.G = G; this.opts = opts; this.pausable = true; this.play = false; this.phase = 'intro'; this.gaze = 0; this.gang = []; this.foes = {}; this.draw = -1; this.next = 0; this.shotAt = null; }

  enter() {
    const { G, opts } = this;
    const S = G.save;
    const mk = G.level.marks;
    G.horse.root.visible = false;
    S.health = 100;
    S.ammo = 6;
    G.player.noGun = true;
    G.player.enabled = false;
    G.player.place(mk.stranger.x, mk.stranger.z, Math.PI);
    G.hero.actor.stance = 'duel';
    for (const k of ['vane', 'cuervo']) {
      const m = mk[k];
      const n = G.spawn(k, m.x, m.z, Math.atan2(-m.x, -m.z), 'duel');
      n.brave = true;
      n.pos.y = 0.075;
      this.foes[k] = { n, k, alive: true, hp: 1 };
    }
    for (const p of G.people) { p.turns = false; p.update(0.5); }
    G.fx.birds(0, 30, -20, 5, 24);
    G.fx.tumbleweed(-18, 4, G.level.ground, 26);
    G.R.look.heat = 1;
    audio.wind(0.8);
    G.hud.mode('dueling');
    G.hud.play(false);
    G.input.playing = true;
    G.setGoal('');
    G.hud.wide(true, true);
    G.dir.active = true;
    G.dir.dolly(8, { p: [0.9, 0.42, 20.4], t: [-0.2, 1.7, 0], fov: 40 }, { p: [0.6, 1.5, 19.6] });
    void opts;
  }

  start() {
    const { G, opts } = this;
    this.clock = 0;
    if (opts.retry) this.jump(BACK);
    else { audio.music('duel', { fade: 0.1 }); this.intro(); }
  }

  exit() { this.G.hud.duel(false); }

  jump(t) {
    const { G } = this;
    G.dir.cancel();
    G.dir.active = true;
    this.clock = t;
    audio.music('duel', { fade: 0.3, offset: t });
    this.standoff();
  }

  // ---------------------------------------------------------------- talk is cheap, so there is not much of it
  intro() {
    const { G } = this;
    const d = G.dir;
    const { vane, cuervo } = this.foes;
    const S = G.hero;
    const A = vane.n.person;
    const C = cuervo.n.person;
    this.phase = 'intro';
    const near = (n, side, fov = 22) => { const p = n.pos; const y = n.yaw; d.dolly(7, { p: [p.x + Math.sin(y + side) * 1.9, 1.62, p.z + Math.cos(y + side) * 1.9], t: [p.x, 1.66, p.z], fov }, { p: [p.x + Math.sin(y + side * 0.8) * 1.7, 1.63, p.z + Math.cos(y + side * 0.8) * 1.7] }, { dof: 0.6, fill: 0.5 }); };
    const me = { pos: G.player.pos, get yaw() { return G.player.yaw; } };
    d.run(async () => {
      // he walks in through the south gate
      const P = G.player;
      P.place(0, 17.5, Math.PI);
      S.actor.stance = 'idle';
      this.walk = 1.5;
      await d.wait(5.6);
      this.walk = 0;
      P.place(G.level.marks.stranger.x, G.level.marks.stranger.z, Math.PI);
      S.actor.stance = 'duel';
      near(vane.n, 0.4);
      await d.say('COLONEL VANE', 'This is a private matter.', { person: A });
      near(me, -0.45);
      await d.say('STRANGER', 'It is a public graveyard.', { person: S });
      near(cuervo.n, -0.4);
      await d.say('CUERVO SALAS', 'I like him. Shoot him second.', { person: C });
      this.wide(9);
      await d.wait(2.4);
      near(vane.n, -0.35, 19);
      await d.say('COLONEL VANE', 'State your price and go.', { person: A });
      near(me, 0.4, 19);
      await d.say('STRANGER', 'The deed. I was going to stay for the bell.', { person: S });
      near(cuervo.n, 0.4, 19);
      await d.say('CUERVO SALAS', 'Three tolls, Colonel. Then we divide.', { person: C });
      near(vane.n, 0.3, 16);
      await d.say('COLONEL VANE', 'By one, I should think.', { person: A });
      this.standoff();
    });
  }

  wide(sec = 6) { this.G.dir.dolly(sec, { p: [15.5, 7.4, 17.5], t: [-0.5, 0.6, -1.5], fov: 40 }, { p: [13.6, 5.6, 18.4], t: [-0.5, 0.9, -1.5] }, { shake: 0.06 }); }

  /** Eyes, hands, hats, crosses. Every cut shorter than the last. */
  standoff() {
    const { G } = this;
    const d = G.dir;
    const v = this.foes.vane.n.person;
    const c = this.foes.cuervo.n.person;
    const s = G.hero;
    this.phase = 'stare';
    this.walk = 0; // the talk may have been cut short mid-stride
    G.player.place(G.level.marks.stranger.x, G.level.marks.stranger.z, Math.PI);
    s.actor.stance = 'duel';
    G.hud.duel(true);
    G.hud.wide(true);
    this.told = false;
    d.run(async () => {
      const at = (t) => d.until(() => this.clock >= t);
      const cuts = [
        [0, () => this.wide(8)], [31, () => d.eyes(s, { sec: 4, side: 0.2 })], [34.5, () => d.eyes(v, { sec: 4, side: -0.2 })], [38, () => d.eyes(c, { sec: 4, side: 0.2 })], [41.5, () => d.hand(s, { sec: 3.5 })], [44.5, () => d.hand(v)], [46.5, () => d.hand(c)], [48.4, () => this.wide(4)],
        [T1 + 0.9, () => d.eyes(v, { sec: 3, side: 0.16, fov: 12.5 })], [53.6, () => d.eyes(s, { sec: 3, side: -0.16, fov: 12.5 })], [55.6, () => d.eyes(c, { sec: 3, side: -0.18, fov: 12.5 })], [57.4, () => d.hand(v, { fov: 18 })], [58.7, () => d.hand(c, { fov: 18 })], [59.9, () => d.hand(s, { fov: 18 })],
        [61.1, () => d.eyes(v, { sec: 2, fov: 10.5 })], [61.9, () => d.eyes(c, { sec: 2, fov: 10.5 })], [62.6, () => d.eyes(s, { sec: 2, fov: 10.5 })],
      ];
      for (const [t, f] of cuts) {
        const nxt = cuts[cuts.findIndex((x) => x[0] === t) + 1]?.[0] ?? T2 + 1;
        if (this.clock > nxt) continue;
        await at(t);
        f();
      }
      await at(T2 + 1.15);
      // now it is yours
      d.free();
      this.phase = 'ready';
      this.gaze = 0;
      G.hud.wide(false);
      G.input.flush();
      G.hud.hint(G.save.met.order ? 'Look left for <b>Vane</b>, right for <b>Salas</b>. {fire} on the <b>third</b> toll' : 'Pick your man. {fire} on the <b>third</b> toll, not before', 9);
    });
  }

  toll(n) {
    const { G } = this;
    audio.play('bell', { pos: G.level.BELL, gain: 1.5, wet: 0.6, ref: 30, vary: 0 });
    G.level.ringBell(1.8);
    G.hud.tolls(n);
    rumble(30);
  }

  // ---------------------------------------------------------------- the draw
  begin() {
    const { G } = this;
    this.phase = 'draw';
    this.draw = 0;
    audio.cut();
    G.hud.hint(null);
    G.hud.call('DRAW');
    const ease = Math.min(0.36, G.save.duels * 0.09 || 0) + (G.save.oil ? 0.22 : 0);
    const f = this.foes;
    f.vane.at = 1.0 + ease;
    f.cuervo.at = 1.95 + ease * 1.5;
    f.vane.n.person.throwWant = 1;
  }

  fire() {
    const { G } = this;
    if (this.phase === 'ready') return this.foul();
    if (this.phase !== 'draw' || !G.player.alive) return null;
    if (this.next > this.draw) { this.queued = true; return null; } // pressed early: it goes the moment the hammer is back
    const first = !G.hero.armed;
    if (first) { G.hero.draw(true); audio.play('leather', { gain: 0.8 }); G.hero.throwWant = 1; }
    const k = this.pick();
    this.next = this.draw + (first ? 0.42 : 0.34);
    this.shotAt = { t: first ? 0.15 : 0.08, k };
    this.aimAt = this.foes[k];
    G.hero.actor.aim = 1;
    return k;
  }

  pick() {
    const f = this.foes;
    const k = this.gaze < 0 ? 'vane' : 'cuervo';
    return f[k].alive ? k : f[k === 'vane' ? 'cuervo' : 'vane'].alive ? (Math.abs(this.gaze) < 0.15 ? (k === 'vane' ? 'cuervo' : 'vane') : k) : k;
  }

  land(k) {
    const { G } = this;
    const f = this.foes[k];
    const m = G.hero.muzzle(V());
    const to = f.n.person.chestPos(V());
    to.y += 0.06;
    if (!f.alive) to.x += 0.8;
    const dir = to.clone().sub(m).normalize();
    this.bang(G.hero, m, dir, to, 'shot');
    G.save.ammo--;
    if (!f.alive) return;
    f.alive = false;
    G.fx.hit(to, dir);
    audio.play('flesh', { pos: to, gain: 1.1, ref: 16 });
    const a = f.n.person.actor;
    a.aim = 0;
    a.dead = 0;
    a.deathStyle = k === 'vane' ? 0 : 2;
    f.n.person.throwWant = 0;
    audio.play('fall', { pos: f.n.pos, gain: 1.2, delay: 0.5, ref: 14 });
    if (!this.foes.vane.alive && !this.foes.cuervo.alive) this.won();
    else { G.slowWant = 0.55; this.slowT = 0.35; }
  }

  bang(who, m, dir, to, snd) {
    const { G } = this;
    who.actor.recoil = 1;
    G.fx.muzzle(m, dir, 1.1);
    G.fx.tracer(m, to);
    audio.play(snd, { pos: m, gain: 1.25, wet: 0.9, ref: 16, vary: 0.02 });
    G.R.look.flash = 0.10;
    rumble(35);
    G.input.vibrate(140, 0.9);
  }

  /** One of them gets his shot off. */
  answer(f) {
    const { G } = this;
    const m = f.n.person.muzzle(V());
    const to = G.hero.chestPos(V());
    const dir = to.clone().sub(m).normalize();
    this.bang(f.n.person, m, dir, to, 'shotE');
    if (G.save.plate) {
      G.save.plate = false;
      audio.play('metal', { gain: 1.2, wet: 0.5 });
      G.fx.impact(to, dir.clone().negate(), 'metal');
      G.hero.actor.hit = 1;
      G.R.look.hurt = 0.6;
      this.shake = 1;
      G.hud.call('The stove door held', true);
      f.at = this.draw + 0.95;
      return;
    }
    this.lose(f.k === 'vane' ? 'The Colonel was first. He always is.' : 'Salas waited. It paid.');
  }

  foul() {
    const { G } = this;
    this.phase = 'over';
    audio.cut();
    audio.play('dry', { gain: 1, wet: 0.5 });
    G.hero.draw(true);
    G.hero.actor.aim = 0.6;
    for (const k of ['vane', 'cuervo']) { const p = this.foes[k].n.person; p.draw(true); p.actor.aim = 1; this.point(this.foes[k]); }
    G.dir.run(async () => {
      G.hud.call('Too soon', true);
      await G.dir.wait(0.5);
      const f = this.foes.vane;
      const m = f.n.person.muzzle(V());
      const to = G.hero.chestPos(V());
      this.bang(f.n.person, m, to.clone().sub(m).normalize(), to, 'shotE');
      this.lose('Two tolls. Nito digs for those.');
    });
    return null;
  }

  lose(why) {
    const { G } = this;
    this.phase = 'over';
    G.save.deaths++;
    G.save.duels = (G.save.duels || 0) + 1;
    G.player.alive = false;
    const a = G.hero.actor;
    a.aim = 0;
    a.dead = 0;
    G.fx.hit(G.hero.chestPos(V()), V(0, 0, 1));
    audio.play('flesh', { gain: 1 });
    audio.play('fall', { gain: 1, delay: 0.5 });
    G.R.look.hurt = 1;
    G.slowWant = 0.4;
    G.hud.foe(null);
    const keep = { d: G.save.deaths, n: G.save.duels };
    G.dir.run(async () => {
      await G.dir.wait(1.1);
      G.slowWant = 1;
      G.hud.duel(false);
      G.hud.card('Dead', why);
      await G.dir.wait(2.3);
      G.restore();
      G.save.deaths = keep.d;
      G.save.duels = keep.n;
      G.go('duel', { retry: true });
    });
  }

  won() {
    const { G } = this;
    const d = G.dir;
    this.phase = 'won';
    this.result = 'won';
    G.slowWant = 0.2;
    G.hud.foe(null);
    d.run(async () => {
      await d.wait(0.38);
      G.slowWant = 1;
      d.active = true;
      G.hud.duel(false);
      G.hud.wide(true);
      this.wide(9);
      await d.wait(2.6);
      audio.play('bell', { pos: G.level.BELL, gain: 0.35, wet: 0.8, rate: 1, vary: 0 });
      d.eyes(G.hero, { sec: 4, side: 0.2, fov: 17 });
      await d.wait(1.6);
      const him = G.hero;
      him.actor.aim = 0;
      him.draw(false);
      audio.play('leather', { gain: 0.9 });
      him.throwWant = 0;
      await d.say('STRANGER', 'Divided.', { person: him, sec: 2.2 });
      const v = this.foes.vane.n.pos;
      d.dolly(6, { p: [v.x + 2.3, 0.5, v.z + 2.2], t: [v.x, 0.35, v.z], fov: 36 }, { p: [v.x + 2.0, 0.8, v.z + 2.0] }, { fill: 0.4 });
      audio.play('paper', { gain: 0.6 });
      G.save.money += 3000;
      await d.say('', 'The deed to four good wells and a bad one.');
      G.checkpoint('ending');
      G.go('ending');
    });
  }

  point(f) {
    const a = f.n.person.actor;
    const p = this.G.player.pos;
    const yaw = Math.atan2(p.x - f.n.pos.x, p.z - f.n.pos.z);
    f.n.home = yaw;
    a.aimYaw = clamp(yaw - f.n.yaw, -1, 1);
    a.aimPitch = 0;
  }

  update(dt, raw) {
    const { G } = this;
    const I = G.input;
    const P = G.player;
    if (this.clock !== undefined && !['won', 'over', 'draw'].includes(this.phase)) {
      const was = this.clock;
      this.clock += raw;
      if (was < T1 && this.clock >= T1) this.toll(1);
      if (was < T2 && this.clock >= T2) this.toll(2);
      if (was < T3 && this.clock >= T3) { this.toll(3); if (this.phase === 'stare') { G.dir.free(); G.hud.wide(false); } this.begin(); }
      // tap through the talk
      if (this.phase === 'intro' && I.hit.pause === false && I.hit.back) this.jump(SKIP);
    }
    if (this.walk) { P.pos.z -= this.walk * dt; P.sync(); P.pos.y = G.level.ground(P.pos.x, P.pos.z); G.hero.actor.vz = this.walk; } else G.hero.actor.vz = 0;
    if (this.phase === 'ready' || this.phase === 'draw') {
      // looking is choosing
      this.gaze = clamp(this.gaze + I.look.x * 2.6 + I.move.x * dt * 6, -1, 1);
      const rest = this.gaze < 0 ? -0.75 : 0.75;
      if (Math.abs(I.look.x) < 0.001 && Math.abs(I.move.x) < 0.2 && Math.abs(this.gaze) > 0.12) this.gaze = lerp(this.gaze, rest, damp(5, raw));
      if (I.hit.left) this.gaze = -0.75;
      if (I.hit.right) this.gaze = 0.75;
      if (I.hit.fire || I.hit.use) this.fire();
      const k = this.pick();
      this.foes[k].n.person.headPos(W1);
      W1.y += 0.42;
      W1.project(G.R.camera);
      G.hud.foe(Math.abs(this.gaze) > 0.12 || this.phase === 'draw' ? k : null, (W1.x * 0.5 + 0.5) * innerWidth, (-W1.y * 0.5 + 0.5) * innerHeight);
      this.beat = (this.beat || 0) - raw;
      if (this.beat < 0 && this.phase === 'ready') { this.beat = lerp(1.0, 0.55, smooth(T2, T3, this.clock)); audio.play('heart', { gain: 0.8, wet: 0 }); }
    }
    if (this.phase === 'draw') {
      this.draw += dt;
      if (this.queued && this.next <= this.draw) { this.queued = false; this.fire(); }
      for (const k of ['vane', 'cuervo']) {
        const f = this.foes[k];
        if (!f.alive) continue;
        const p = f.n.person;
        this.point(f);
        if (!p.armed && this.draw > f.at - 0.62) { p.draw(true); audio.play('leather', { pos: f.n.pos, gain: 0.8 }); }
        p.actor.aim = this.draw > f.at - 0.36 ? 1 : 0;
        if (this.draw >= f.at && this.phase === 'draw') this.answer(f);
      }
    }
    if (this.shotAt && (this.shotAt.t -= dt) <= 0) { const k = this.shotAt.k; this.shotAt = null; if (P.alive) this.land(k); }
    if (this.slowT > 0 && (this.slowT -= raw) <= 0 && this.phase === 'draw') G.slowWant = 1;
    if (this.aimAt) {
      const a = G.hero.actor;
      const q = this.aimAt.n.pos;
      const yaw = Math.atan2(q.x - P.pos.x, q.z - P.pos.z);
      a.aimYaw = clamp(Math.atan2(Math.sin(yaw - P.yaw), Math.cos(yaw - P.yaw)), -1, 1);
      a.aimPitch = -0.01;
    }
    this.shake = (this.shake || 0) * Math.exp(-raw * 6);
    // everybody watches everybody
    const t = G.time;
    for (const k of ['vane', 'cuervo']) { const h = this.foes[k].n.person.head; h.look.x = Math.sin(t * 0.9 + (k === 'vane' ? 0 : 2)) > 0.1 ? 0.12 : -0.22; h.look.y = 0; if (this.foes[k].alive) h.squint = lerp(h.squint, h.rest + (this.clock > T1 ? 0.10 : 0), damp(2, dt)); }
    G.hero.head.look.x = Math.sin(t * 0.7) > 0 ? 0.24 : -0.24;
    G.hero.head.squint = lerp(G.hero.head.squint, G.hero.head.rest + (this.clock > T1 && P.alive ? 0.08 : 0), damp(2, dt));
  }

  /** Low and behind the gun hand, both of them in the frame. */
  camera(dt) {
    const { G } = this;
    const cam = G.R.camera;
    const p = G.player.pos;
    this.g2 = lerp(this.g2 ?? 0, this.gaze, damp(9, dt));
    const tight = smooth(T2, T3, this.clock || 0);
    const s = (this.shake || 0) * 0.05;
    const T = G.time;
    W1.set(p.x - 0.10 + this.g2 * 0.25, 1.62 - tight * 0.08, p.z + 2.75 - tight * 0.35);
    if (!G.player.alive) W1.y = 1.0;
    cam.position.copy(W1);
    cam.up.set(0, 1, 0);
    W2.set(p.x + this.g2 * 2.7 + Math.sin(T * 40) * s, 1.38 + Math.sin(T * 0.8) * 0.02 + Math.sin(T * 47) * s, p.z - 10);
    cam.lookAt(W2);
    const fov = lerp(45, 39, tight);
    if (Math.abs(cam.fov - fov) > 0.02) { cam.fov = fov; cam.updateProjectionMatrix(); }
    G.R.look.dof = 0.03;
    G.R.look.focus = 13;
    G.R.look.fill = 0.25;
  }

  lights() { this.G.focus(V(0, 0, 3), 19); }
}
