// San Judas: three in the yard, three in the nave, and more lamp oil than sense.
import * as THREE from 'three';
import { audio } from '../audio.js';
import { Gunman } from './gunman.js';
import { M } from '../models/materials.js';

const PI = Math.PI;
const NAMES = ['They were short a box. Crane found one.', 'Crane had the length right.', 'Somebody else got the horse.', 'The sign said thirty. Then somebody fixed it.'];

export class MissionScene {
  static level = 'mission';
  static sky = 'ember';
  static card() { return ['San Judas', 'Patron of lost causes. Six of them, today']; }
  constructor(G, opts) { this.G = G; this.opts = opts; this.pausable = true; this.play = true; this.gang = []; this.shooters = new Set(); this.drops = []; this.down = 0; this.loud = false; }

  enter() {
    const { G, opts } = this;
    const S = G.save;
    const L = G.level;
    // a retry starts from a clean yard
    for (const b of L.barrels) { b.live = true; b.g.visible = true; b.solid.y0 = 0; b.solid.y1 = 0.9; }
    G.horse.root.position.set(-4.4, 0, 49.5);
    G.horse.root.rotation.set(0, PI - 0.5, 0);
    G.horse.headDrop = 0.8;
    const kinds = opts.nave ? ['nave'] : ['yard', 'nave'];
    for (const k of kinds) for (const p of L.posts[k]) this.gang.push(Object.assign(new Gunman(G, p), { wave: k }));
    this.down = 6 - this.gang.length;
    G.player.combat = false;
    if (opts.nave) G.player.place(0, 8.5, PI); else G.player.place(0, 46.5, PI);
    S.health = Math.max(S.health, 100);
    S.ammo = 6;
    S.spare = Math.max(S.spare, 24);
    audio.music(null);
    audio.wind(0.75);
    G.hud.mode('');
    G.hud.play(true);
    G.hud.men(6, this.down);
    G.input.playing = true;
    G.R.look.heat = 0.6;
    G.setGoal(opts.nave ? 'Three more, in the chapel.' : 'Six men at San Judas.');
    if (!opts.nave) {
      G.dir.active = true;
      G.hud.wide(true, true);
      G.dir.dolly(6.5, { p: [2.4, 0.5, 47.6], t: [0, 2.6, 20], fov: 44 }, { p: [1.5, 1.5, 47.2], t: [0, 3, 0] });
    }
    const bottle = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.036, 0], [0.038, 0.02], [0.038, 0.15], [0.014, 0.20], [0.013, 0.26], [0, 0.26]].map((v) => new THREE.Vector2(...v)), 18), new THREE.MeshStandardMaterial({ color: 0x6a3d14, roughness: 0.12, transparent: true, opacity: 0.86, envMapIntensity: 1.6 }));
    bottle.position.set(-15.2, 0, 8.2);
    G.R.scene.add(bottle);
    this.bottle = bottle;
    G.spot({ x: -15.2, z: 8.2, r: 1.7, label: 'Take the bottle', act: (s) => { s.gone = true; bottle.visible = false; S.flask++; audio.play('coin', { gain: 0.3 }); G.hud.toast('<b>Whiskey.</b> They had good taste in something'); } });
    void M;
  }

  start() {
    const { G } = this;
    const d = G.dir;
    if (this.opts.nave) { this.alarm(); return; }
    d.run(async () => {
      audio.play('crow', { pos: { x: 8, y: 10, z: 20 }, gain: 0.8, wet: 0.7 });
      await d.wait(1.6);
      await d.say('', 'Smoke. Coffee. Somebody laughing at his own joke.', { hold: true, sec: 3.2 });
      d.free();
      G.hud.wide(false);
      d.active = false;
      if (!G.save.met.fight) { G.save.met.fight = true; G.hud.hint('{aim} aim, {fire} fire, {reload} reload, {roll} roll', 9); }
    });
  }

  exit() { for (const g of this.gang) g.dispose(); this.bottle.removeFromParent(); }

  /** Two guns at a time may talk to you. The rest wait their turn. */
  token(g) { if (this.shooters.has(g)) return true; if (this.shooters.size >= 2) return false; this.shooters.add(g); return true; }
  release(g) { this.shooters.delete(g); }

  alarm() {
    if (this.loud) return;
    this.loud = true;
    this.G.player.combat = true;
    audio.music('shootout', { fade: 0.25 });
    audio.play('sting', { gain: 0.6, wet: 0.5 });
    for (const g of this.gang) if (g.wave === 'yard' || this.opts.nave) g.alarm(Math.random() * 0.8);
  }

  onKill(g) {
    const { G } = this;
    this.down++;
    G.hud.men(6, this.down);
    this.drops.push({ x: g.pos.x, z: g.pos.z });
    const left = this.gang.filter((x) => x.alive);
    if (!left.length) return this.last(g);
    if (!left.some((x) => x.wave === 'yard') && g.wave === 'yard') {
      G.setGoal('Three more, in the chapel.');
      G.checkpoint('nave');
      for (const x of left) x.alarm(1.5 + Math.random() * 2);
      G.dir.run(() => G.dir.say('EL TUERTO', 'Who is it? Who is out there?', { hold: true, sec: 2.6 }));
    } else if (left.length === 1 && left[0].spec.boss) G.dir.run(() => G.dir.say('EL TUERTO', 'Six men I had! What do they pay you?', { hold: true, sec: 2.8 }));
    return null;
  }

  last(g) {
    const { G } = this;
    const d = G.dir;
    G.slowWant = 0.22;
    audio.music(null, { fade: 0.6 });
    audio.play('stingHi', { gain: 0.8, wet: 0.6 });
    void g;
    d.run(async () => {
      await d.wait(0.42);
      G.slowWant = 1;
      await d.wait(1.6);
      G.player.combat = false;
      audio.wind(0.9);
      await d.say('STRANGER', 'By the job.', { person: G.hero, hold: true, sec: 2 });
      G.setGoal('There is a strongbox behind the altar.');
      G.spot({ x: 0, z: -28.0, r: 2.1, label: 'Open the strongbox', act: (s) => { s.gone = true; this.letter(); } });
    });
  }

  letter() {
    const { G } = this;
    const d = G.dir;
    d.active = true;
    G.player.enabled = false;
    d.run(async () => {
      G.hud.wide(true);
      d.dolly(9, { p: [1.0, 1.35, -26.95], t: [0, 0.62, -28.05], fov: 40 }, { p: [0.8, 1.15, -27.15] }, { fill: 0.5 });
      audio.play('creak', { gain: 0.6 });
      await d.wait(0.7);
      audio.play('paper', { gain: 0.6 });
      await d.say('', 'No gold. A letter, and thirty-one names. Six were crossed out.');
      await d.say('', '"Clear the town by Sunday. I pay by the grave. Vane."');
      const h = G.hero;
      d.eyes(h, { sec: 5, side: 0.25, fov: 18 });
      await d.say('STRANGER', 'Retail.', { person: h });
      G.checkpoint('return');
      G.go('town');
    });
  }

  onDeath() {
    const { G } = this;
    const d = G.dir;
    G.save.deaths++;
    G.slowWant = 0.4;
    audio.music(null, { fade: 1.2 });
    audio.play('bell', { gain: 0.8, wet: 0.8, rate: 0.7, vary: 0 });
    d.run(async () => {
      await d.wait(1.1);
      G.slowWant = 1;
      G.hud.card('Dead', NAMES[(G.save.deaths - 1) % NAMES.length]);
      await d.wait(2.4);
      G.restore();
      G.goStep(G.save.step);
    });
  }

  update(dt) {
    const { G } = this;
    const p = G.player;
    p.control(dt, G.dir.active ? { ...G.input, hit: {}, held: {}, look: { x: 0, y: 0 }, move: { x: 0, y: 0 } } : G.input);
    for (const g of this.gang) g.update(dt);
    // step into the nave early and the nave steps out to meet you
    if (this.loud && p.pos.z < 1.5) for (const g of this.gang) if (g.wave === 'nave') g.alarm();
    for (const c of this.drops) if (!c.gone && Math.hypot(c.x - p.pos.x, c.z - p.pos.z) < 1.5 && p.alive) { c.gone = true; G.save.spare += 6; audio.play('shell', { gain: 0.7 }); G.hud.toast('<b>6 cartridges.</b> He was finished with them'); }
  }

  camera(dt) { this.G.player.camera(dt); }
}
