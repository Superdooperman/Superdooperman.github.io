// Agua Mala on foot. Everything here teaches one thing you will want to know by the end of the day.
import * as THREE from 'three';
import { audio } from '../audio.js';
import { M } from '../models/materials.js';
import { xf } from '../world/kit.js';

const PI = Math.PI;

export class TownScene {
  static level = 'town';
  static sky = 'golden';
  static card(G) { return G.save.step === 'return' ? ['Agua Mala', 'Six lighter'] : null; }
  constructor(G, opts) { this.G = G; this.opts = opts; this.pausable = true; this.play = true; this.t = 0; this.idle = 0; this.props = []; }

  enter() {
    const { G, opts } = this;
    const S = G.save;
    const L = G.level;
    const back = S.step === 'return' || S.step === 'paid';
    // the horse, where he left it
    G.horse.root.position.set(-4.55, 0, 49.2);
    G.horse.root.rotation.set(0, PI, 0);
    G.horse.headDrop = 0.75;
    this.tie = L.solids.push({ x0: -5.0, x1: -4.1, z0: 48.0, z1: 50.6, y0: 0, y1: 1.9, wood: false, ghost: false });
    if (back) G.player.place(-11.6, -34.6, 0.5); else if (opts.fresh) G.player.place(-3.6, 49.25, PI * 0.9, PI); else G.player.place(-1.0, 44, PI);
    if (S.step === 'arrive' || S.step === 'writ') S.health = 100;
    if (back) S.health = Math.max(S.health, 80);

    this.marisol = G.spawn('marisol', -19.45, 13.4, PI / 2, 'idle');
    this.crane = G.spawn('undertaker', -3.5, -8.4, -PI / 2, 'arms');
    this.nito = G.spawn('ringer', 3.3, -29.38, 0, 'sit');
    this.peon = G.spawn('peon', 6.9, 28.9, -PI / 2, 'lean');
    this.boone = G.spawn('sheriff', back ? 6.9 : 10.2, 9.0, -PI / 2, 'arms');
    for (const p of [this.nito, this.peon, this.marisol]) p.turns = p === this.marisol;
    this.boone.brave = true;
    this.boone.person.root.visible = back;
    L.doorOpen = back || S.step === 'writ' ? 1 : 0;
    this.items();
    this.spots();
    for (let i = 0; i < 2; i++) G.fx.tumbleweed(-14 + i * 6, 34 - i * 40, L.ground, 24);
    G.fx.birds(4, 34, -46, 4, 17);
    audio.music('town', { fade: 2.5 });
    audio.wind(0.55);
    G.hud.mode('calm');
    G.hud.play(true);
    G.input.playing = true;
    G.R.look.heat = 0.7;
    if (S.step === 'arrive') { G.setGoal(''); G.checkpoint('arrive'); }
    if (S.step === 'writ') { this.bell = true; this.openWest(); }
    if (S.step === 'return') G.setGoal('Boone owes you a thousand dollars.');
    if (S.step === 'paid') this.openEast();
    if (opts.fresh) {
      G.hud.wide(true, true);
      G.dir.active = true;
      G.dir.dolly(7, { p: [2.6, 0.7, 53.4], t: [-1.4, 2.0, 40], fov: 40 }, { p: [1.4, 1.1, 52.8], t: [-1, 2.4, 36] });
    }
  }

  start() {
    const { G } = this;
    const d = G.dir;
    if (!this.opts.fresh) return;
    d.run(async () => {
      audio.play('crow', { pos: { x: 6, y: 8, z: 30 }, gain: 0.8, wet: 0.6 });
      await d.wait(3.6);
      audio.play('creak', { pos: { x: -8, y: 3, z: 20 }, gain: 0.7, wet: 0.4 });
      await d.wait(1.8);
      d.free();
      G.player.camYaw = PI;
      G.hud.wide(false);
      d.active = false;
    });
  }

  exit() { for (const p of this.props) p.removeFromParent(); const s = this.G.level.solids; s.length = Math.min(s.length, this.tie - 1); }

  // ---------------------------------------------------------------- small things left lying about
  items() {
    const { G } = this;
    const S = G.save;
    const thing = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.applyMatrix4(xf(x, y, z, rx, ry, rz)); m.castShadow = m.receiveShadow = true; G.R.scene.add(m); this.props.push(m); return m; };
    const std = (c, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    const cache = (key, x, y, z, label, parts, give) => {
      if (S.took[key]) return;
      G.spot({ x, z, r: 1.75, label, glint: { x, y: y + 0.12, z }, act: (s) => { s.gone = true; S.took[key] = true; for (const p of parts) p.visible = false; audio.play('coin', { gain: 0.35 }); give(); } });
    };
    // a stove door on the smith's bench. It stops one bullet, and it does not say so
    const iron = std(0x2c2826, 0.55, 0.85);
    cache('plate', -15.4, 0.9, 28.75, 'Take the stove door', [
      thing(new THREE.BoxGeometry(0.40, 0.035, 0.30), iron, -15.4, 0.93, 28.6, 0, 0.3), thing(new THREE.TorusGeometry(0.05, 0.009, 8, 20), iron, -15.36, 0.955, 28.62, PI / 2)], () => {
      S.plate = true;
      G.hud.toast('<b>Iron stove door.</b> Fits under a poncho');
    });
    const brass = std(0xb98a3e, 0.35, 1);
    const box = std(0x7a3a24, 0.9);
    const glass = new THREE.MeshStandardMaterial({ color: 0x6a3d14, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.86, envMapIntensity: 1.6 });
    const bottle = new THREE.LatheGeometry([[0, 0], [0.036, 0], [0.038, 0.02], [0.038, 0.15], [0.014, 0.20], [0.013, 0.26], [0, 0.26]].map((v) => new THREE.Vector2(...v)), 18);
    cache('yard', -23.4, 0.85, 3.9, 'Take what is on the crate', [
      thing(new THREE.BoxGeometry(0.15, 0.07, 0.10), box, -23.55, 1.44, 3.95, 0, 0.4), thing(bottle, glass, -23.28, 1.405, 3.85),
      ...[0, 1, 2].map((i) => thing(new THREE.CylinderGeometry(0.006, 0.006, 0.032, 8), brass, -23.44 + i * 0.03, 1.415, 4.06 + i * 0.02, PI / 2, i))], () => {
      S.flask++;
      S.spare += 12;
      G.hud.toast('<b>Whiskey</b> and <b>12 cartridges</b>');
    });
    cache('oil', -19.9, 0.8, -15.8, 'Take the tin', [thing(new THREE.CylinderGeometry(0.045, 0.045, 0.09, 18), std(0x8a6a2c, 0.4, 0.8), -19.9, 0.845, -15.7), thing(new THREE.CylinderGeometry(0.010, 0.016, 0.05, 10), std(0x8a6a2c, 0.4, 0.8), -19.9, 0.91, -15.7)], () => {
      S.oil = true;
      G.hud.toast('<b>Neatsfoot oil.</b> The holster lets go a little sooner');
    });
    cache('bar', -17.95, 1.4, 17.2, 'Take the cartridges', [thing(new THREE.BoxGeometry(0.15, 0.07, 0.10), box, -17.95, 1.437, 17.25, 0, 0.9)], () => { S.spare += 6; G.hud.toast('<b>6 cartridges,</b> left for a bar bill'); });
    void M;
  }

  // ---------------------------------------------------------------- who and what answers
  talk(who, f) {
    const { G } = this;
    const d = G.dir;
    G.player.enabled = false;
    d.active = true;
    who.facing = who.talking = true;
    d.run(async () => {
      G.hud.wide(true);
      await d.wait(0.15);
      await f();
      this.release(who);
    });
  }

  release(who) {
    const { G } = this;
    if (who) who.facing = who.talking = false;
    G.dir.free();
    G.hud.wide(false);
    G.player.enabled = true;
    G.dir.active = false;
    G.input.flush();
  }

  /** Over a shoulder onto a face; the oldest set-up there is. */
  on(who, { me = false, side = 1, fov = 26 } = {}) {
    const { G } = this;
    const a = (me ? G.hero : who.person).headPos();
    const b = (me ? who.person : G.hero).headPos();
    const dir = a.clone().sub(b).setY(0);
    const L = Math.max(1.6, dir.length());
    dir.normalize();
    const rt = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(side);
    const p = a.clone().addScaledVector(dir, -Math.min(L * 0.80, 1.75)).addScaledVector(rt, 0.52);
    p.y = a.y + 0.02;
    G.dir.shot(7, (k, t, c) => { c.p.copy(p).addScaledVector(dir, k * 0.10); c.t.copy(a).addScaledVector(rt, -0.05); c.t.y -= 0.05; }, { fov, dof: 0.55, focus: p.distanceTo(a), shake: 0.35, fill: 0.5 });
  }

  spots() {
    const { G } = this;
    const S = G.save;
    const d = G.dir;
    const H = G.hero;
    const st = () => S.step;
    const line = async (who, name, text, side) => { this.on(who, { side }); await d.say(name, text, { person: who.person }); };
    const me = async (who, text, side = -1) => { this.on(who, { me: true, side }); await d.say('STRANGER', text, { person: H }); };

    // --- the paper on the wall
    G.spot({ x: 8.0, z: 6.5, r: 2.0, label: 'Read the bill', when: () => st() === 'arrive' || st() === 'writ', act: () => this.talk(this.boone, async () => {
      d.dolly(6, { p: [7.15, 1.78, 6.5], t: [8.3, 1.78, 6.55], fov: 42 }, { p: [7.3, 1.80, 6.52] }, { fill: 0.5 });
      audio.play('paper', { gain: 0.5 });
      await d.say('', 'Six men. One thousand dollars.');
      if (!S.met.bill) await d.say('STRANGER', 'Somebody can count.', { person: H });
      S.met.bill = true;
      if (!this.bell) G.setGoal('The sheriff is paying. Find the sheriff.');
    }) });
    G.spot({ x: 8.3, z: 9.0, r: 1.7, label: 'Knock', when: () => !this.bell, act: () => this.talk(this.boone, async () => {
      for (const t of [0, 0.16, 0.34]) audio.play('wood', { gain: 0.7, delay: t, pos: { x: 8.4, y: 1.4, z: 9 } });
      await d.wait(0.9);
      await d.say('', 'Nothing. A card in the window: RING BELL FOR SHERIFF.');
      if (!S.met.card) { d.dolly(5, { p: [3.6, 1.5, 0], t: [0, 8.5, -42.2], fov: 26 }, { fov: 20 }); await d.say('STRANGER', 'That would be the bell.'); }
      S.met.card = true;
      G.setGoal('Ring for the sheriff.');
    }) });

    // --- Nito, who used to ring it
    G.spot({ who: this.nito, r: 2.5, label: 'Talk', when: () => st() === 'arrive' && !this.bell, act: () => this.talk(this.nito, async () => {
      if (!S.met.nito) {
        await line(this.nito, 'NITO', 'You want the sheriff? He comes when the bell comes.');
        await me(this.nito, 'So ring it.');
        await line(this.nito, 'NITO', 'The rope rotted in the spring. Now she hangs up there and I sit down here.', -1);
        d.dolly(7, { p: [1.6, 1.2, -31.5], t: [0, 10.6, -42.2], fov: 36 }, { fov: 27 });
        await d.say('NITO', 'She would still sing, if anything touched her. My arm is too old to throw that high.');
        S.met.nito = true;
      } else await line(this.nito, 'NITO', 'Stones do not reach her. Something faster might.');
      G.setGoal('The bell only needs touching.');
      G.hud.hint('Hold {aim} to aim, {fire} to fire', 9);
    }) });
    G.spot({ who: this.nito, r: 2.5, label: 'Talk', when: () => this.bell || st() === 'return' || st() === 'paid', act: () => this.talk(this.nito, async () => {
      if (st() === 'return' || st() === 'paid') {
        await line(this.nito, 'NITO', 'At Sad Hollow there is a bell too. Men draw on the third toll. The ones who draw on the second, I dig for.');
        S.met.toll = true;
      } else await line(this.nito, 'NITO', 'Forty years I rang her with a rope. Forty years, like an idiot.');
    }) });

    // --- Crane, who measures
    G.spot({ who: this.crane, r: 2.4, label: 'Talk', act: () => this.talk(this.crane, async () => {
      const c = this.crane;
      if (st() === 'paid' || st() === 'return') {
        await line(c, 'CRANE', 'Six boxes, six fits. I have started on two more. And a long one, no offence.');
        await me(c, 'Who fires first?');
        await line(c, 'CRANE', 'The Colonel. Always the Colonel. Salas waits to see who is left, then shoots him.', -1);
        S.met.order = true;
      } else if (!S.met.crane) {
        await line(c, 'CRANE', 'Six foot two. Pine or oak?');
        await me(c, 'Passing through.');
        await line(c, 'CRANE', 'They all are. I will say this: I have never once measured a man who kept rolling.', -1);
        await line(c, 'CRANE', 'Their shotgun, big Gordo, fires twice and then breaks her open to feed her. Two customers told me so. Briefly.');
        S.met.crane = true;
      } else await line(c, 'CRANE', 'Roll when they cock. Shoot Gordo while he is loading. I am ahead on boxes as it is.');
    }) });

    // --- Marisol, who keeps the bar
    G.spot({ x: -17.6, z: 13.4, r: 2.3, label: 'Talk', act: () => this.talk(this.marisol, async () => {
      const m = this.marisol;
      if (!S.met.marisol) {
        await line(m, 'MARISOL', 'The water is bad. The whiskey is honest.');
        await me(m, 'Whiskey.');
        audio.play('drink', { gain: 0.35 });
        await line(m, 'MARISOL', 'Salas owns the sign. The Colonel owns the men who drink under it. I own the broom.', -1);
        await line(m, 'MARISOL', 'They took all my lamp oil up to San Judas. Red barrels, stacked by the chapel wall. And they smoke, up there. Not bright men.');
        S.met.marisol = true;
        S.flask++;
        G.hud.toast('<b>Whiskey.</b> On the house, if you come back');
      } else if (st() === 'return' || st() === 'paid') await line(m, 'MARISOL', 'You came back. I will have to start charging you.');
      else await line(m, 'MARISOL', 'Red barrels, by the chapel wall. I would not stand near them.');
    }) });

    G.spot({ who: this.peon, r: 2.3, label: 'Talk', act: () => this.talk(this.peon, async () => {
      if (st() === 'return' || st() === 'paid') { await line(this.peon, 'MAN BY THE STORE', 'Six fewer to be afraid of. It takes some getting used to.'); return; }
      await line(this.peon, 'MAN BY THE STORE', 'Closed. They are all at the funeral.');
      await me(this.peon, 'Whose?');
      await line(this.peon, 'MAN BY THE STORE', S.met.peon ? 'Today? Take your pick.' : 'Take your pick. If you want paid work, the wall by the jail does the talking.', -1);
      S.met.peon = true;
    }) });

    // --- Boone, who pays
    G.spot({ who: this.boone, r: 2.7, label: 'Talk to Boone', when: () => this.out || st() === 'writ' || st() === 'return' || st() === 'paid', act: () => (st() === 'return' ? this.payday(line, me) : st() === 'arrive' ? this.writ(line, me) : this.talk(this.boone, async () => {
      await line(this.boone, 'BOONE', st() === 'paid' ? 'East gate. Noon. Try not to be early.' : 'West gate. San Judas is up the canyon. Do your loading behind something.');
    })) });
    G.spot({ x: 13 * -1, z: -37.2, r: 2.6, label: 'Ride to San Judas', when: () => st() === 'writ', act: () => { G.checkpoint('mission'); G.go('mission'); } });
    G.spot({ x: 13, z: -37.2, r: 2.6, label: 'Walk to Sad Hollow', when: () => st() === 'paid', act: () => { G.checkpoint('duel'); G.go('duel'); } });
    for (const [x, open] of [[-13, () => st() === 'writ'], [13, () => st() === 'paid']]) G.spot({ x, z: -37.3, r: 2.0, label: 'Try the gate', when: () => !open(), act: () => { audio.play('metal', { gain: 0.5 }); G.hud.toast(x < 0 ? 'Chained. The lock has a <b>star</b> on it' : 'Chained from the inside. <b>Nobody visiting today</b>'); } });
  }

  // ---------------------------------------------------------------- the turns of the story
  onBell() {
    const { G } = this;
    if (this.bell) return;
    this.bell = true;
    G.save.met.bell = true;
    const d = G.dir;
    audio.duck(0.25, 0.1);
    G.dir.active = true;
    G.player.enabled = false;
    G.hud.hint(null);
    d.run(async () => {
      G.slowWant = 0.35;
      await d.wait(0.12);
      G.hud.wide(true);
      d.dolly(4, { p: [0.9, 9.3, -36.4], t: [0, 10.5, -42.2], fov: 34 }, { p: [0.6, 9.4, -37.2] }, { shake: 0.1 });
      for (let i = 0; i < 6; i++) G.fx.dust({ x: (Math.random() - 0.5) * 2, y: 9.2, z: -41 }, 1, 2, 1);
      audio.play('crow', { gain: 0.7, wet: 0.7, delay: 0.5 });
      await d.wait(0.7);
      G.slowWant = 1;
      await d.wait(1.7);
      this.nito.talking = true;
      this.on(this.nito, { fov: 30 });
      await d.say('NITO', 'Forty years. And he does it from down here.', { person: this.nito.person });
      this.nito.talking = false;
      // and the door finally opens
      const b = this.boone;
      b.person.root.visible = true;
      d.dolly(5, { p: [3.4, 1.35, 11.4], t: [8.0, 1.65, 9.0], fov: 34 }, { p: [3.1, 1.35, 11.0] });
      audio.play('creak', { pos: b.pos, gain: 1, wet: 0.3 });
      G.level.doorOpen = 1;
      await d.wait(0.5);
      b.walkTo(6.9, 9.0, -PI / 2);
      await d.wait(2.6);
      this.out = true;
      audio.duck(1, 0.8);
      G.setGoal('The sheriff is out. Talk to him.');
      this.release();
    });
  }

  writ(line, me) {
    const { G } = this;
    const S = G.save;
    const b = this.boone;
    this.talk(b, async () => {
      await line(b, 'BOONE', 'That bell is church property.');
      await me(b, 'Send me the bill.');
      await line(b, 'BOONE', 'El Tuerto and five more, up at San Judas. Six men. Your gun holds six. Do the sum.', -1);
      await me(b, 'I came out even.', 1);
      await line(b, 'BOONE', 'Not if you miss. Load behind something. The last fellow loaded standing up.');
      await line(b, 'BOONE', 'I need a name for the writ.', -1);
      await me(b, 'Leave it blank.');
      await line(b, 'BOONE', 'I will put Stranger.');
      await me(b, 'There are a lot of those.', 1);
      await line(b, 'BOONE', 'Then they will never find you.', -1);
      audio.play('paper', { gain: 0.6 });
      S.step = 'writ';
      S.spare += 6;
      G.hud.toast('<b>The writ,</b> and 6 cartridges');
      this.openWest(true);
      G.checkpoint('writ');
    });
  }

  openWest(show) {
    const { G } = this;
    G.level.openGate('mission');
    if (show) audio.play('creak', { pos: { x: -13, y: 1, z: -38 }, gain: 1, ref: 30, wet: 0.5 });
    G.setGoal('San Judas. Out by the west gate, past the church.');
  }

  openEast() { this.G.level.openGate('graves'); this.G.setGoal('Sad Hollow. Out by the east gate, past the church.'); }

  payday(line, me) {
    const { G } = this;
    const S = G.save;
    const b = this.boone;
    const d = G.dir;
    this.talk(b, async () => {
      await line(b, 'BOONE', 'I heard it from here. Sounded like arithmetic.');
      await me(b, 'Six.');
      audio.play('coin', { gain: 0.8 });
      S.money += 1000;
      await line(b, 'BOONE', 'One thousand. Count it if you like. I would.', -1);
      await me(b, 'Read this first.', 1);
      audio.play('paper', { gain: 0.6 });
      await line(b, 'BOONE', '"Clear the town by Sunday. I pay by the grave. Vane."');
      await line(b, 'BOONE', 'He fouled one well so we would sell him the rest. Now he and Cuervo Salas meet at Sad Hollow, noon, to split the deed.', -1);
      await me(b, 'Split it.');
      await line(b, 'BOONE', 'Each of them brought a shovel.');
      await me(b, 'Then there is room for a third.', 1);
      await line(b, 'BOONE', 'Three thousand for the pair. Dead men do not own wells.', -1);
      audio.play('creak', { pos: { x: 13, y: 1, z: -38 }, gain: 1, ref: 30, wet: 0.5 });
      S.step = 'paid';
      S.spare = Math.max(S.spare, 12);
      this.openEast();
      G.checkpoint('paid');
    });
    void d;
  }

  update(dt) {
    const { G } = this;
    const S = G.save;
    this.t += dt;
    G.player.control(dt, G.dir.active ? { ...G.input, hit: {}, held: {}, look: { x: 0, y: 0 }, move: { x: 0, y: 0 } } : G.input);
    if (G.dir.active) return;
    // leave him alone for a while; only then offer a word
    const moving = Math.hypot(G.input.move.x, G.input.move.y) > 0.2 || Math.abs(G.input.look.x) > 0.002;
    this.idle = moving ? 0 : this.idle + dt;
    if (S.step === 'arrive') {
      if (!this.told && this.idle > 4) { this.told = true; G.hud.hint('{move} to walk, {look} to look around', 7); }
      if (!G.goal && this.t > 26) G.setGoal('Somebody here is paying. Find out who.');
      if (!this.useTold && G.near()) { this.useTold = true; G.hud.hint('{use} when something looks back at you', 5); }
      if (S.met.nito && !this.bell && this.t > 90 && !this.aimTold) { this.aimTold = true; G.hud.hint('Hold {aim} to aim, {fire} to fire', 9); }
    }
    // a glint on anything worth having
    this.gl = (this.gl || 0) - dt;
    if (this.gl < 0) {
      this.gl = 1.7;
      for (const s of G.spots) if (s.glint && !s.gone && Math.hypot(s.x - G.player.pos.x, s.z - G.player.pos.z) < 16) G.fx.puff({ x: s.glint.x, y: s.glint.y, z: s.glint.z, s0: 0.01, s1: 0.10, r: 3, g: 2.3, b: 1.2, a: 0.8, life: 0.5, kind: 1, fadeIn: 0.4 });
    }
    if (Math.random() < dt * 0.03) audio.play('crow', { pos: { x: G.player.pos.x + 20, y: 12, z: G.player.pos.z - 20 }, gain: 0.6, wet: 0.6 });
  }

  camera(dt) { this.G.player.camera(dt); }
}
