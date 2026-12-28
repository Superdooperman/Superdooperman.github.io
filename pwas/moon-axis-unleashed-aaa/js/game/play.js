// The sortie engine: flight model, chase camera, combat, AI, bosses and scoring.
import * as THREE from 'three';
import { buildAircraft, flameTime, NAMES } from '../models/aircraft.js';
import { flakTower, wallGun, diamond, orb, debris, foundryCore } from '../models/structures.js';
import { createEnvironment } from '../world/environments.js';
import { Ribbon } from '../vfx/effects.js';
import { clamp, damp, lerp, smoothstep } from '../engine/noise.js';
import { SORTIES, SCRIPTS } from './sorties.js';
import audio from '../audio.js';
import vox from '../vox.js';
import { rumble } from '../settings.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const _a = V();
const _b = V();
const _c = V();
const _d = V();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const UP = V(0, 1, 0);

const CRUISE = { free: 98, corridor: 122 };
const BOOST = { free: 188, corridor: 206 };
const ROLL_TIME = 0.62;
const ROLL_CHARGES = 2;
const ROLL_RECHARGE = 1.7;
const BULLET = 760;
const BULLET_LIFE = 1.12;
const LIVES = 3;

const KINDS = {
  nachtschwalbe: { hp: 70, r: 9, scale: 1.45, speed: 112, turn: 0.95, score: 200, dmg: 6, burst: 4, cd: 2.1, bolt: [3.4, 0.55, 0.18], fighter: true },
  wuerger: { hp: 120, r: 9.5, scale: 1.45, speed: 105, turn: 0.85, score: 350, dmg: 8, burst: 5, cd: 2.0, bolt: [3.6, 1.1, 0.2], fighter: true },
  stuka: { hp: 105, r: 10, scale: 1.4, speed: 104, turn: 0.7, score: 350, dmg: 9, burst: 6, cd: 2.4, bolt: [3.4, 0.5, 1.8], fighter: true },
  silbergeist: { hp: 210, r: 10, scale: 1.45, speed: 150, turn: 1.1, score: 600, dmg: 8, burst: 6, cd: 1.7, bolt: [1.1, 3.2, 2.6], fighter: true },
  tower: { hp: 190, r: 15, scale: 1, score: 400, dmg: 9, burst: 4, cd: 2.7, bolt: [3.8, 1.4, 0.25], name: 'FLAK TOWER' },
  wallgun: { hp: 110, r: 10, scale: 1, score: 300, dmg: 8, burst: 2, cd: 2.2, bolt: [3.8, 1.2, 0.25], name: 'CASEMATE' },
  diamond: { hp: 230, r: 12, scale: 1, score: 400, dmg: 9, burst: 2, cd: 1.8, bolt: [3.6, 0.4, 0.4], name: 'LANCE PYLON' },
  orb: { hp: 130, r: 7, scale: 1.25, score: 300, dmg: 7, burst: 1, cd: 2.6, bolt: [3.2, 0.7, 2.2], name: 'EMITTER' },
  drone: { hp: 45, r: 6, scale: 1, score: 180, dmg: 6, burst: 1, cd: 3.0, bolt: [3.2, 0.7, 2.2], name: 'DRONE' },
  debris: { hp: 30, r: 10, scale: 1, score: 50, name: 'WRECKAGE' },
  mondsichel: { hp: 2900, r: 24, scale: 1.8, score: 5000, dmg: 9, bolt: [4, 0.4, 0.5] },
  eisenwurm: { hp: 4200, r: 20, scale: 1, score: 5000, dmg: 10, bolt: [3.8, 0.9, 0.3] },
  car: { hp: 420, r: 13, scale: 1, score: 350, dmg: 8, burst: 3, cd: 3.2, bolt: [3.8, 1.2, 0.3], name: 'STABZUG CAR' },
  doors: { hp: 1000, r: 40, scale: 1, score: 2500, name: 'YARD DOORS' },
  core: { hp: 4000, r: 34, scale: 1, score: 5000, dmg: 9, bolt: [4, 1.5, 0.3], name: 'FOUNDRY CORE' },
};

export function createGame(R, fx, hud) {
  const { scene, camera } = R;
  const S = {
    active: false, sortie: 0, t: 0, score: 0, hull: 100, shield: 100, lives: LIVES, shake: 0, enemies: [], bolts: [], ebolts: [], shells: [],
    flags: { forkDead: false, sichelAlive: true }, ev: {}, wave: 0, waveMax: 0, objective: '', track: null, boss: null, warn: null, cine: null,
    fired: 0, hits: 0, kills: 0, hurt: 0, deaths: 0, target: null, over: false, invuln: 0, autopilot: false,
  };
  const P = {
    pos: V(), vel: V(), fwd: V(0, 0, -1), right: V(1, 0, 0), up: V(0, 1, 0), quat: new THREE.Quaternion(), yaw: 0, pitch: 0, bank: 0, yr: 0, pr: 0, speed: 98,
    s: 0, u: 0, v: 0, ry: 0, rp: 0, boost: 0, energy: 1, boosting: false, rollT: -1, rollDir: 1, charges: ROLL_CHARGES, recharge: 0, lag: 0, fireCd: 0, side: 0, agl: 999, spin: 0,
  };
  const cam = { q: new THREE.Quaternion(), bank: 0, fov: 62, pos: V() };
  let env = null;
  let ship = null;
  let script = null;
  let wait = 0;
  let trails = [];
  const enemyTrails = [];
  let onComplete = null;
  let onFail = null;
  let regen = 0;
  let flakT = 0;
  let train = null;
  let escape = null;
  let lowHullWarned = false;

  // -------------------------------------------------------------- helpers

  const free = () => env.mode === 'free';
  const rolling = () => P.rollT >= 0 && P.rollT < ROLL_TIME;
  const pan = (p) => clamp(_d.copy(p).sub(camera.position).normalize().dot(P.right), -1, 1);
  const dist = (p) => p.distanceTo(P.pos);
  const alive = (f) => S.enemies.filter((e) => !e.dead && !e.ally && f(e));

  function setQuat(q, yaw, pitch, roll) {
    return q.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ'));
  }

  function addShake(k) {
    if (rolling()) return;
    S.shake = Math.min(1, Math.max(S.shake, k));
  }

  function wrapPi(a) {
    return ((((a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
  }

  // -------------------------------------------------------------- spawning

  function model(kind, o) {
    if (kind === 'tower') return flakTower();
    if (kind === 'wallgun') return wallGun();
    if (kind === 'diamond') return diamond();
    if (kind === 'orb') return orb(0xff4fa0);
    if (kind === 'drone') return orb(0xff7a3a);
    if (kind === 'debris') return debris(o.variant || 0);
    if (kind === 'core') return foundryCore();
    if (kind === 'car') return buildAircraft(o.model);
    if (kind === 'doors') return { root: new THREE.Group(), meta: { radius: 40, muzzles: [] } }; // the plating itself belongs to the yard
    return buildAircraft(kind);
  }

  function spawn(kind, o = {}) {
    const K = KINDS[kind] || { hp: 200, r: 9, scale: 1.2, speed: 100, turn: 1, score: 0 };
    const m = model(kind, o);
    const e = {
      kind, K, m, root: m.root, pos: V(), prev: V(), vel: V(), f: V(0, 0, 1), hp: K.hp, max: K.hp, r: K.r, name: K.name || NAMES[kind] || kind.toUpperCase(),
      fighter: !!K.fighter, tm: 0, cd: rnd(0.6, 1.8), burst: 0, shotCd: 0, bank: 0, flash: 0, smoke: 0, mode: 'orbit', seed: Math.random() * 100, born: S.t, ...o,
    };
    e.max = e.hp;
    e.head = m.root.getObjectByName('head') || null;
    e.root.scale.setScalar(o.scale || K.scale);
    if (o.at) e.pos.copy(o.at);
    e.prev.copy(e.pos);
    e.fresh = true;
    scene.add(e.root);
    S.enemies.push(e);
    if (e.fighter || e.ally || kind === 'mondsichel') {
      e.trails = (m.meta.boosters || []).slice(0, 2).map((b) => {
        const rb = enemyTrails.pop() || new Ribbon(scene, { n: 24, width: 0.32, life: 0.5, power: 1.1 });
        rb.col.set(e.ally ? 0x69cfff : kind === 'silbergeist' ? 0x8cffe8 : kind === 'stuka' ? 0xff62c4 : 0xff6a34).multiplyScalar(0.85);
        rb.clear();
        return { rb, b: V(...b) };
      });
    }
    return e;
  }

  function remove(e) {
    e.dead = true;
    scene.remove(e.root);
    for (const t of e.trails || []) {
      t.rb.clear();
      enemyTrails.push(t.rb);
    }
    e.trails = null;
    if (S.boss === e) S.boss = null;
    if (S.target === e) S.target = null;
  }

  // -------------------------------------------------------------- script interface

  const api = {
    flags: S.flags,
    time: () => S.t,
    s: () => P.s,
    flag: (k) => !!S.ev[k],
    vox: (id) => vox.say(id),
    bark: (b) => vox.bark(b),
    banner: (t, tone) => hud.banner(t, tone),
    objective(t) { S.objective = t; },
    music: (k) => audio.music(k, 0.8),
    siren: () => audio.siren(240),
    waves(n) { S.waveMax = n; S.wave = 0; },
    waveMark() { S.wave = Math.min(S.waveMax, S.wave + 1); },
    track(label, kind) { S.track = { label, kind, total: alive((e) => e.kind === kind).length }; },
    count: (kind) => alive((e) => e.kind === kind).length,
    hostiles: () => alive((e) => e.fighter).length,
    clear: (left = 0, max = Infinity, min = 7) => {
      const t0 = S.t;
      return () => (S.t - t0 > min && alive((e) => e.fighter).length <= left) || S.t - t0 > max;
    },

    /** [kind, right, up, ahead, extra]: placed relative to the player's current heading. */
    wave(list, count = true) {
      if (count) api.waveMark();
      list.forEach(([kind, x, y, z, extra = {}], i) => {
        if (free()) {
          const f = _a.set(P.fwd.x, P.fwd.y * 0.3, P.fwd.z).normalize();
          const r = _b.crossVectors(f, UP).normalize();
          const at = V().copy(P.pos).addScaledVector(f, z).addScaledVector(r, x);
          at.y += y;
          const c = env.arena?.center;
          if (c && at.distanceTo(c) > env.arena.radius * 1.05) at.lerp(c, 0.35);
          if (env.heightAt) at.y = Math.max(at.y, env.heightAt(at.x, at.z) + 50 + y * 0.4);
          const e = spawn(kind, { at, mode: extra.dive ? 'dive' : i < 2 ? 'attack' : 'orbit', slot: i, ...extra });
          e.f.copy(P.pos).sub(at).normalize();
        } else {
          spawn(kind, { rel: true, ds: z + 60, hold: rnd(150, 240) + i * 22, u: x, v: y, u0: x, v0: y, mode: 'in', passes: 1, holdT: rnd(5, 8), ...extra });
        }
      });
    },

    wingman(kind, o) {
      const e = spawn(kind, { ally: true, hp: 100, scale: kind === 'moonhog' ? 1.25 : 1.15, mode: 'wing', ...o });
      e.name = o.name;
      wingPos(e, e.pos);
      e.prev.copy(e.pos);
      return e;
    },

    towers(list) {
      for (const [x, z] of list) {
        let y = Infinity;
        for (const [dx, dz] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]]) y = Math.min(y, env.heightAt(x + dx, z + dz));
        const e = spawn('tower', { at: V(x, y + 1, z), scale: 1.35, r: 20, hitY: 18 });
        e.fixed = true;
      }
    },

    /** Wall emplacements: [distance ahead, side, height]. */
    wallGuns(list) {
      const base = P.s;
      for (const [d, side, v] of list) {
        const s = base + d;
        const e = spawn('wallgun', { fixed: true });
        const round = env.bounds.shape === 'round';
        const u = round ? side * 56 : side * (v > 8 ? 47 : 41);
        env.path.at(s, u, v, e.pos);
        e.s = s;
        const yaw = env.path.dir(s).yaw;
        e.root.position.copy(e.pos);
        e.root.rotation.set(0, yaw, side * Math.PI * 0.5, 'YXZ');
        e.wallSide = side;
        e.prev.copy(e.pos);
      }
    },

    pylon(ahead, u, v) {
      const s = P.s + ahead;
      const e = spawn('diamond', { fixed: true, s, spin: 0.7 });
      env.path.at(s, u, v, e.pos);
      e.prev.copy(e.pos);
    },

    debris(n, ahead) {
      for (let i = 0; i < n; i++) {
        const a = rnd(0, 6.28);
        const q = Math.sqrt(Math.random()) * 40;
        spawn('debris', { variant: i % 2, rel: true, tumble: true, ds: ahead + i * 62, close: rnd(20, 60), u: Math.cos(a) * q, v: Math.sin(a) * q, scale: rnd(0.8, 1.25), mode: 'drift', wx: rnd(-1.6, 1.6), wz: rnd(-1.6, 1.6) });
      }
    },

    sichelBoss() {
      const e = spawn('mondsichel', { rel: true, ds: 620, u: 0, v: 30, mode: 'sichel', phase: 1, armour: 3.5, gun: 3, name: 'MONDSICHEL' });
      S.boss = e;
      api.waveMark();
    },

    throatWing(real) {
      const e = spawn('mondsichel', { rel: true, ds: 620, u: 0, v: 14, hp: real ? 1300 : 1050, mode: 'throat', phase: 1, armour: 2.5, gun: 3, sichel: real, name: real ? 'SICHEL' : 'WIDE WING', until: S.t + 62 });
      S.boss = e;
      api.waveMark();
      drones(e, 5);
    },

    lastSichel() {
      spawn('mondsichel', { rel: true, ds: 640, u: 14, v: 8, hp: 460, scale: 1.15, r: 16, mode: 'pass', gun: 1.2, sichel: true, name: 'SICHEL', holdT: 9, hold: 200, phase: 3 });
    },

    peel() {
      let fork = S.enemies.find((e) => e.id === 'fork' && !e.dead);
      if (!fork) fork = api.wingman('starfork', { lane: [-32, 6, -36], name: 'FORK', id: 'fork' });
      fork.mode = 'flee';
      fork.hp = fork.max = 100;
      const hunters = [-1, 1].map((k) => {
        const at = V().copy(fork.pos).addScaledVector(P.fwd, -70).addScaledVector(P.right, k * 26);
        at.y += 12;
        const e = spawn('wuerger', { at, mode: 'hunt', prey: fork, side: k, hp: 170, name: 'WÜRGER', hot: true });
        e.f.copy(P.fwd);
        return e;
      });
      S.peel = { fork, hunters };
      S.objective = "Peel the Würgers off Fork";
      hud.banner('PROTECT FORK', 'red', 3.4);
      audio.alarm();
    },

    train() {
      const cars = [['stabzug-flak', 128], ['stabzug-gun', 156], ['stabzug-ore', 184], ['stabzug-rod', 212]];
      train = { ds: 420, cars: [], orbs: [] };
      for (const [m, off] of cars) train.cars.push(spawn('car', { model: m, rail: off, hitY: 5, shielded: true, mode: 'rail', gunner: m === 'stabzug-gun' || m === 'stabzug-flak' }));
      const w = spawn('eisenwurm', { rail: 251, hitY: 9, shielded: true, mode: 'rail', gun: 3, phase: 1 });
      train.worm = w;
      S.boss = w;
      for (let i = 0; i < 4; i++) train.orbs.push(spawn('orb', { orbit: i, host: w, mode: 'orbit4', name: 'EMITTER' }));
      S.track = { label: 'EMITTERS', kind: 'orb', total: 4 };
    },

    doors() {
      S.track = null;
      S.boss = spawn('doors', { at: env.gate.center.clone(), fixed: true, mode: 'doors' });
    },

    openChamber() { env.openChamber(P.s); },

    core() {
      const c = env.chamber;
      const e = spawn('core', { at: c.center.clone(), fixed: true, mode: 'core', shielded: true, gun: 4, phase: 1 });
      S.boss = e;
      for (let i = 0; i < 5; i++) spawn('orb', { orbit: i, host: e, mode: 'orbit5', scale: 2.1, r: 12, hp: 190, name: 'EMITTER' });
      S.track = { label: 'EMITTERS', kind: 'orb', total: 5 };
    },

    escape() { escape = { t: 0 }; },
    shock() { S.shock = { t: 0 }; hud.banner('SHOCK FRONT: ROLL', 'red', 2); audio.alarm(); },
    breakout() { startBreakout(); },
  };

  function drones(host, n) {
    for (let i = 0; i < n; i++) spawn('drone', { orbit: i, orbitN: n, host, mode: 'escort' });
  }

  // -------------------------------------------------------------- lifecycle

  function unload() {
    for (const e of [...S.enemies]) if (!e.dead) remove(e);
    S.enemies.length = S.bolts.length = S.ebolts.length = S.shells.length = 0;
    for (const t of trails) t.rb.dispose();
    trails = [];
    if (ship) scene.remove(ship.root);
    ship = null;
    env?.dispose();
    env = null;
    fx.clear();
    S.active = false;
    audio.silence();
  }

  function load(index, { flags, done, fail } = {}) {
    unload();
    onComplete = done;
    onFail = fail;
    Object.assign(S, {
      active: true, sortie: index, t: 0, score: 0, hull: 100, shield: 100, lives: LIVES, shake: 0, ev: {}, wave: 0, waveMax: 0, objective: '', track: null, boss: null, warn: null, cine: null,
      fired: 0, hits: 0, kills: 0, hurt: 0, deaths: 0, target: null, over: false, invuln: 2, peel: null, shock: null, pulse: null, apart: false,
    });
    Object.assign(S.flags, flags);
    vox.setFlags(S.flags);
    train = null;
    escape = null;
    lowHullWarned = false;
    regen = 0;
    flakT = 1;
    env = createEnvironment(index, R);
    ship = buildAircraft('voidcat');
    scene.add(ship.root);
    for (const [x, y, z] of ship.meta.tips) trails.push({ rb: new Ribbon(scene, { n: 44, width: 0.075, life: 0.75, color: 0xd6f0ff, power: 1.0 }), p: V(x, y, z), tip: true });
    for (const [x, y, z] of ship.meta.boosters) trails.push({ rb: new Ribbon(scene, { n: 30, width: 0.2, life: 0.32, color: 0x4fc6ff, power: 1.5 }), p: V(x, y, z) });
    Object.assign(P, { yaw: 0, pitch: 0, bank: 0, yr: 0, pr: 0, s: 700, u: 0, v: 0, ry: 0, rp: 0, boost: 0, energy: 1, boosting: false, rollT: -1, charges: ROLL_CHARGES, recharge: 0, lag: 0, fireCd: 0, spin: 0 });
    P.speed = CRUISE[env.mode];
    if (free()) {
      P.pos.copy(env.start.pos);
      P.yaw = env.start.yaw;
    } else env.path.at(P.s, 0, 0, P.pos);
    orient();
    cam.q.copy(P.quat);
    cam.bank = 0;
    for (let i = 0; i < 2; i++) env.update(0.016, 0, P.s);
    script = SCRIPTS[index](api, S.flags);
    wait = 0;
    placeCamera(0.016, true);
    stepScript(0.016);
    placeEnemies();
  }

  function placeEnemies() {
    for (const e of S.enemies) stepEnemy(e, 0.001);
  }

  // -------------------------------------------------------------- player

  function orient() {
    if (!free()) {
      const d = env.path.dir(P.s);
      P.yaw = d.yaw + P.ry;
      P.pitch = d.pitch + P.rp;
    }
    setQuat(P.quat, P.yaw, P.pitch, 0);
    P.fwd.set(0, 0, -1).applyQuaternion(P.quat);
    P.right.set(1, 0, 0).applyQuaternion(P.quat);
    P.up.set(0, 1, 0).applyQuaternion(P.quat);
  }

  function dodge(dir) {
    if (rolling() || P.charges <= 0 || S.over || S.cine) return false;
    P.charges--;
    P.rollT = 0;
    P.rollDir = dir;
    S.shake = 0;
    audio.roll();
    rumble(20);
    return true;
  }

  function stepPlayer(dt, input) {
    const boostWant = input.boost && (P.boosting ? P.energy > 0 : P.energy > 0.22);
    if (boostWant && !P.boosting) audio.boost();
    P.boosting = boostWant;
    P.energy = clamp(P.energy + (P.boosting ? -dt / 3.2 : dt / 6), 0, 1);
    P.boost += ((P.boosting ? 1 : 0) - P.boost) * damp(3.4, dt);
    const base = CRUISE[env.mode] * (escape ? 1.18 : 1);
    P.speed += (lerp(base, BOOST[env.mode], P.boost) - P.speed) * damp(2.4, dt);

    if (P.charges < ROLL_CHARGES) {
      P.recharge += dt / ROLL_RECHARGE;
      if (P.recharge >= 1) {
        P.recharge = 0;
        P.charges++;
      }
    }
    if (input.roll) dodge(input.roll === 2 ? (Math.abs(input.x) > 0.08 ? Math.sign(input.x) : P.side ? 1 : -1) : input.roll);
    let dash = 0;
    if (P.rollT >= 0) {
      P.rollT += dt;
      const k = P.rollT / ROLL_TIME;
      if (k < 1) dash = P.rollDir * Math.sin(Math.PI * Math.min(1, k)) * 66;
      if (k > 1.45) P.rollT = -1;
    }
    P.lag = (P.lag + dash * dt * 0.62) * Math.exp(-2.6 * dt);

    _c.copy(P.pos);
    if (free()) flyFree(dt, input, dash);
    else flyCorridor(dt, input, dash);
    if (dt > 0) P.vel.copy(P.pos).sub(_c).divideScalar(dt);

    const spinK = P.rollT >= 0 ? smoothstep(0, 1, P.rollT / ROLL_TIME) : 0;
    const spin = P.rollT >= 0 && P.rollT < ROLL_TIME ? -P.rollDir * spinK * Math.PI * 2 : 0;
    P.spin = spin;
    ship.root.position.copy(P.pos);
    setQuat(ship.root.quaternion, P.yaw, P.pitch, P.bank + spin);
    ship.root.visible = S.invuln <= 0 || S.t < 2.2 || Math.sin(S.t * 34) > -0.4 || S.cine;
    ship.animate(dt, S.t, 0.55 + P.boost * 0.75);
    const wake = clamp(Math.abs(P.yr) * 0.7 + Math.abs(P.pr) * 0.5 + P.boost * 0.8 + (rolling() ? 1 : 0), 0.16, 1);
    for (const t of trails) t.rb.update(dt, _a.copy(t.p).applyQuaternion(ship.root.quaternion).add(P.pos), camera, t.tip ? wake : 0.45 + P.boost * 0.55);
    fx.swirl.update(P.rollT >= 0 ? P.rollT / ROLL_TIME : -1, P.rollDir, P.pos, P.quat);
    audio.engine(0.55, P.boost);
  }

  function flyFree(dt, input, dash) {
    P.yr += (-input.x * 1.28 - P.yr) * damp(5, dt);
    P.pr += (input.y * 1.06 - P.pr) * damp(5, dt);
    P.yaw += P.yr * dt;
    P.pitch = clamp(P.pitch + P.pr * dt, -1.2, 1.2);
    if (Math.abs(input.y) < 0.05) P.pitch *= Math.exp(-0.3 * dt);
    P.bank += (clamp(P.yr * 0.92, -1.2, 1.2) - P.bank) * damp(5.5, dt);

    const A = env.arena;
    S.warnArena = false;
    if (A) {
      _a.copy(A.center).sub(P.pos);
      const flat = Math.hypot(_a.x, _a.z);
      if (flat > A.radius) {
        S.warnArena = true;
        const k = smoothstep(A.radius, A.radius * 1.2, flat);
        P.yaw += clamp(wrapPi(Math.atan2(-_a.x, -_a.z) - P.yaw), -1, 1) * k * 2.2 * dt;
      }
      const top = env.heightAt ? 1500 : 900;
      const h = P.pos.y - A.center.y;
      if (h > top) P.pitch -= smoothstep(top, top + 300, h) * 2 * dt;
      if (!env.heightAt && h < -480) P.pitch += smoothstep(-480, -640, h) * 2.4 * dt;
    }
    if (env.heightAt) {
      const g = Math.max(env.heightAt(P.pos.x, P.pos.z), env.heightAt(P.pos.x + P.fwd.x * 50, P.pos.z + P.fwd.z * 50));
      P.agl = P.pos.y - g;
      // Ground-avoidance assist: eases the nose up near the surface.
      if (P.agl < 46 && P.pitch < 0.35) P.pitch += (1 - P.agl / 46) * 1.7 * dt;
    } else P.agl = P.pos.y;
    if (S.boss?.kind === 'doors') {
      // Doors still shut: ease up and over the bunker instead of into it.
      const g = env.gate.center;
      const d = P.pos.z - g.z;
      if (d > -90 && d < P.speed * 1.5 && P.fwd.z < 0 && Math.abs(P.pos.x) < 230 && P.pos.y < g.y + 150) P.pitch = Math.min(1.1, P.pitch + 2.8 * dt);
    }
    orient();
    P.pos.addScaledVector(P.fwd, P.speed * dt).addScaledVector(P.right, dash * dt);

    if (env.heightAt) {
      const g = env.heightAt(P.pos.x, P.pos.z);
      if (P.pos.y < g + 5) {
        P.pos.y = g + 6;
        P.pitch = Math.max(P.pitch, 0.38);
        if (S.invuln <= 0 && !rolling()) {
          hurt(26, null, true);
          fx.puff(P.pos.x, g + 1, P.pos.z, 4, 16, 1.6, 0.5, 0.6);
          fx.hit(P.pos, P.fwd);
        }
      }
    }
    for (const c of env.colliders) {
      const rr = c.r + 6;
      if (P.pos.distanceToSquared(c.p) < rr * rr) {
        _a.copy(P.pos).sub(c.p).normalize();
        P.pos.copy(c.p).addScaledVector(_a, rr + 1);
        if (S.invuln <= 0) {
          hurt(24, null, true);
          fx.hit(P.pos, P.fwd);
        }
      }
    }
    const ch = env.chamber;
    if (ch) {
      _a.copy(P.pos).sub(ch.center);
      const d = _a.length();
      if (d > ch.radius - 60) {
        const k = smoothstep(ch.radius - 60, ch.radius - 20, d);
        P.yaw += clamp(wrapPi(Math.atan2(_a.x, _a.z) - P.yaw), -1, 1) * 3.4 * k * dt;
        P.pitch += clamp(-_a.y / d - P.pitch * 0.5, -1, 1) * 2 * k * dt;
        if (d > ch.radius - 18) P.pos.copy(ch.center).addScaledVector(_a.divideScalar(d), ch.radius - 18);
      }
      const flat = Math.hypot(_a.x, _a.z);
      const core = d < 74;
      if (core || flat < 16) {
        if (core) P.pos.copy(ch.center).addScaledVector(_a.normalize(), 76);
        else P.pos.addScaledVector(_b.set(_a.x, 0, _a.z).normalize(), 17 - flat);
        if (S.invuln <= 0 && !rolling()) hurt(22, null, true);
      }
    }
  }

  function flyCorridor(dt, input, dash) {
    const B = env.bounds;
    P.ry += (-input.x * 0.6 - P.ry) * damp(5.2, dt);
    P.rp += (input.y * 0.5 - P.rp) * damp(5.2, dt);
    P.yr = P.ry;
    P.pr = P.rp;
    P.bank += (clamp(P.ry * 1.6, -1.1, 1.1) - P.bank) * damp(6, dt);
    P.s += P.speed * Math.cos(P.ry) * Math.cos(P.rp) * dt;
    P.u += (-Math.sin(P.ry) * P.speed + dash) * dt;
    P.v += Math.sin(P.rp) * P.speed * dt;
    let edge = false;
    if (B.shape === 'round') {
      const r = Math.hypot(P.u, P.v);
      if (r > B.r) {
        P.u *= B.r / r;
        P.v *= B.r / r;
        edge = true;
      }
    } else {
      const lo = env.groundAt ? Math.max(B.v0, env.groundAt(P.u, P.s) + 7) : B.v0;
      if (Math.abs(P.u) > B.u || P.v < lo || P.v > B.v1) edge = true;
      P.u = clamp(P.u, -B.u, B.u);
      P.v = clamp(P.v, lo, B.v1);
    }
    if (edge && Math.random() < dt * 14 && B.shape) fx.hit(_a.copy(P.pos).addScaledVector(P.right, Math.sign(P.u) * 6.4), P.fwd);
    P.agl = P.v - (B.shape === 'round' ? -B.r : B.v0);
    for (const o of env.obstacles(P.s - 20, P.s + 20)) {
      if (P.s < o.s0 - 5 || P.s > o.s1 + 5 || P.u < o.u0 - 5 || P.u > o.u1 + 5 || P.v < o.v0 - 2.5 || P.v > o.v1 + 2.5) continue;
      // Slip out along the shortest way.
      const w = [[o.v1 + 3 - P.v, 0, 1], [P.v - (o.v0 - 3), 0, -1], [o.u1 + 6 - P.u, 1, 0], [P.u - (o.u0 - 6), -1, 0]].sort((a, b) => a[0] - b[0])[0];
      P.u += w[1] * w[0];
      P.v += w[2] * w[0];
      if (S.invuln <= 0 && !rolling()) {
        hurt(24, null, true);
        fx.hit(P.pos, P.fwd);
        fx.hit(P.pos, P.fwd);
      }
    }
    env.path.at(P.s, P.u, P.v, P.pos);
    orient();
    if (env.chamber && !S.ev.inChamber && P.s > env.chamber.entry + 30) {
      env.mode = 'free';
      S.ev.inChamber = true;
      P.pr = P.yr = 0;
    }
  }

  function hurt(d, from, solid = false) {
    if (S.over || S.cine || S.invuln > 0 || (rolling() && !solid)) return;
    S.hurt += d;
    regen = 4.2;
    const had = S.shield;
    S.shield = Math.max(0, S.shield - d);
    const left = Math.max(0, d - had);
    if (left > 0) {
      S.hull = Math.max(0, S.hull - left);
      audio.hull();
    } else audio.shield();
    if (solid) S.invuln = Math.max(S.invuln, 0.7);
    addShake(clamp(0.28 + d / 34, 0, 0.95));
    rumble(d > 15 ? [40, 30, 60] : 25);
    hud.hurt(left > 0, from);
    if (S.hull <= 0) return die();
    if (had > 0 && S.shield <= 0) {
      vox.bark('cat_hurt_02');
      hud.banner('SHIELD DOWN', 'red', 1.4);
    } else if (left > 0 && S.hull < 35 && !lowHullWarned) {
      lowHullWarned = true;
      vox.bark(Math.random() < 0.5 ? 'cat_hurt_03' : 'cat_hurt_04');
      hud.banner('HULL CRITICAL', 'red', 1.8);
      audio.alarm();
    } else if (left > 0 && Math.random() < 0.2) vox.bark('cat_hurt_01');
  }

  function die() {
    S.lives--;
    S.deaths++;
    fx.explode(P.pos, 11, { vel: P.vel });
    audio.boom(13, 10);
    vox.interrupt('cat_hurt_05');
    lowHullWarned = false;
    if (S.lives <= 0) {
      S.over = true;
      S.endT = 0;
      ship.root.visible = false;
      for (const t of trails) t.rb.clear();
      audio.silence();
      hud.banner('VOIDCAT LOST', 'red', 3);
      return;
    }
    S.hull = 100;
    S.shield = 100;
    S.invuln = 3;
    for (const b of S.ebolts) b.t = Infinity; // expire in place: this can run from inside the bolt loop
    hud.banner(`VOIDCAT DOWN: ${S.lives} LEFT`, 'red', 2.4);
  }

  // -------------------------------------------------------------- camera

  function placeCamera(dt, hard = false) {
    if (S.cine && !S.cine.gate) return cineCamera(dt);
    if (S.cine && flyGate(dt)) return;
    const portrait = camera.aspect < 0.8;
    if (free()) _q.copy(P.quat);
    else {
      const d = env.path.dir(P.s);
      setQuat(_q, d.yaw + P.ry * 0.62, d.pitch + P.rp * 0.62, 0);
    }
    if (hard) cam.q.copy(_q);
    else cam.q.slerp(_q, damp(free() ? 5.4 : 7, dt));
    cam.bank += (P.bank * 0.3 - cam.bank) * damp(4, dt);
    const back = (portrait ? 27 : 22.5) + P.boost * 5.5;
    const f = _a.set(0, 0, -1).applyQuaternion(cam.q);
    const u = _b.set(0, 1, 0).applyQuaternion(cam.q);
    const r = _c.set(1, 0, 0).applyQuaternion(cam.q);
    cam.pos.copy(P.pos).addScaledVector(f, -back).addScaledVector(u, portrait ? 7.4 : 6.1).addScaledVector(r, -P.lag * 0.55);
    if (env.heightAt) cam.pos.y = Math.max(cam.pos.y, env.heightAt(cam.pos.x, cam.pos.z) + 3.5);
    if (env.groundAt) cam.pos.y = Math.max(cam.pos.y, env.path.pos(0, _d).y + env.groundAt(P.u, P.s - back) + 4);
    camera.position.copy(cam.pos);
    camera.quaternion.copy(cam.q);
    if (portrait) camera.rotateX(-0.2); // lift the action clear of the thumb controls
    camera.rotateZ(cam.bank);
    const sh = rolling() ? 0 : S.shake * S.shake;
    if (sh > 0.0004) {
      const t = S.t * 46;
      camera.rotateX(Math.sin(t * 1.13) * 0.017 * sh);
      camera.rotateY(Math.sin(t * 0.97 + 2) * 0.017 * sh);
      camera.position.addScaledVector(r, Math.sin(t * 1.31 + 1) * 0.55 * sh).addScaledVector(u, Math.sin(t * 1.07 + 4) * 0.55 * sh);
    }
    setFov(62 + P.boost * 13, dt, hard);
  }

  function setFov(v, dt, hard) {
    const a = camera.aspect;
    // Hold a minimum horizontal field so the ship never fills a phone screen.
    const need = a < 1 ? (2 * Math.atan(Math.tan(0.46) / a) * 180) / Math.PI : 0;
    const want = Math.min(94, Math.max(v, need));
    cam.fov = hard ? want : cam.fov + (want - cam.fov) * damp(4, dt);
    if (Math.abs(camera.fov - cam.fov) > 0.01) {
      camera.fov = cam.fov;
      camera.updateProjectionMatrix();
    }
  }

  // -------------------------------------------------------------- guns

  function leadPoint(e, out, speed = BULLET) {
    hitPos(e, out);
    const base = _d.copy(out);
    let t = base.distanceTo(P.pos) / speed;
    for (let i = 0; i < 2; i++) {
      out.copy(base).addScaledVector(e.vel, t);
      t = out.distanceTo(P.pos) / speed;
    }
    return out;
  }

  function hitPos(e, out) {
    out.copy(e.pos);
    if (e.hitY) out.y += e.hitY;
    return out;
  }

  function pickTarget() {
    let best = null;
    let score = Infinity;
    for (const e of S.enemies) {
      if (e.dead || e.ally || e.kind === 'debris') continue;
      hitPos(e, _a).sub(P.pos);
      const d = _a.length();
      if (d > 950) continue;
      const ang = Math.acos(clamp(_a.dot(P.fwd) / d, -1, 1));
      if (ang > 0.75) continue;
      const w = ang * 900 + d * 0.35 + (e.shielded || e.armour > 0 ? 300 : 0) - (e === S.target ? 70 : 0);
      if (w < score) {
        score = w;
        best = e;
      }
    }
    if (best && best !== S.target) audio.lock();
    S.target = best;
  }

  function fire(input) {
    const assist = input.source === 'touch' ? 0.13 : input.source === 'mouse' ? 0.075 : 0.1;
    const dir = _a.copy(P.fwd);
    let best = assist;
    const L = V();
    for (const e of S.enemies) {
      if (e.dead || e.ally) continue;
      leadPoint(e, _b).sub(P.pos);
      const d = _b.length();
      if (d > 860) continue;
      const reach = assist + Math.atan(e.r / d) * 0.8;
      const ang = Math.acos(clamp(_b.dot(P.fwd) / d, -1, 1)) - Math.atan(e.r / d) * 0.8;
      if (ang < best && ang < reach) {
        best = ang;
        L.copy(_b).divideScalar(d);
      }
    }
    if (best < assist) dir.copy(L);
    P.side ^= 1;
    for (const k of [0, 1]) {
      const m = ship.meta.muzzles[k];
      const from = V(...m).applyQuaternion(ship.root.quaternion).add(P.pos);
      const aim = _b.copy(P.pos).addScaledVector(dir, 420).sub(from).normalize();
      aim.x += rnd(-0.0028, 0.0028);
      aim.y += rnd(-0.0028, 0.0028);
      aim.z += rnd(-0.0028, 0.0028);
      S.bolts.push({ p: from, prev: from.clone(), v: aim.clone().multiplyScalar(BULLET), t: 0 });
      fx.muzzle(from, P.vel);
      S.fired++;
    }
    audio.cannon();
  }

  /** o: { spread, speed, dmg, heavy, dir, lead } */
  function enemyFire(e, from, o = {}) {
    const speed = o.speed || 235;
    const tgt = o.at || P.pos;
    const tv = o.at ? _d.set(0, 0, 0) : P.vel;
    const v = V();
    if (o.dir) v.copy(o.dir);
    else {
      // Partial lead: committed flying in one direction gets hit, any change of heading does not.
      const t = from.distanceTo(tgt) / (speed + (e.rel || e.rail ? P.speed * 0.4 : 0));
      const k = o.lead ?? (free() ? 0.86 : 0.9);
      v.copy(tgt).addScaledVector(tv, t * k).sub(from).normalize();
    }
    const s = o.spread ?? 0.022;
    v.x += rnd(-s, s);
    v.y += rnd(-s, s);
    v.z += rnd(-s, s);
    v.normalize().multiplyScalar(speed);
    // Corridor shooters travel with the player, so their fire carries that frame's speed.
    if (!free() && (e.rel || e.rail)) {
      const d = env.path.dir(P.s);
      _d.set(-Math.sin(d.yaw) * Math.cos(d.pitch), Math.sin(d.pitch), -Math.cos(d.yaw) * Math.cos(d.pitch)).multiplyScalar(P.speed);
      if (!o.dir) v.copy(tgt).sub(from).normalize().add(_b.set(rnd(-s, s), rnd(-s, s), rnd(-s, s))).normalize().multiplyScalar(speed);
      v.add(_d);
    }
    S.ebolts.push({ p: from.clone(), prev: from.clone(), v, t: 0, life: o.life || 3.4, dmg: o.dmg || e.K.dmg || 7, c: e.K.bolt, w: o.heavy ? 0.85 : 0.2, len: o.heavy ? 7 : 11, r: o.heavy ? 5.4 : 3.9, from: e.pos.clone() });
    fx.glow(from, o.heavy ? 8 : 3.6, 0.08, e.K.bolt[0], e.K.bolt[1], e.K.bolt[2]);
    audio.enemyGun(dist(from), pan(from));
  }

  const muzzle = (e, i = 0) => {
    const m = e.m.meta.muzzles[i % Math.max(1, e.m.meta.muzzles.length)] || [0, 0, -5];
    return V(...m).multiplyScalar(e.root.scale.x).applyQuaternion(e.root.quaternion).add(e.pos);
  };

  function gunCycle(e, dt, ok) {
    const K = e.K;
    if (e.burst > 0) {
      e.shotCd -= dt;
      if (e.shotCd <= 0) {
        e.shotCd = 0.13;
        e.burst--;
        enemyFire(e, muzzle(e, e.burst));
      }
      return;
    }
    e.cd -= dt;
    if (e.cd <= 0 && ok) {
      if (S.ebolts.length > 34) {
        e.cd = 0.4;
        return;
      }
      e.burst = K.burst || 3;
      e.shotCd = 0;
      e.cd = K.cd * rnd(0.85, 1.4);
    }
  }

  // -------------------------------------------------------------- damage to enemies

  function strike(e, dmg, at, dir) {
    S.hits++;
    if (e.shielded || e.armour > 0) {
      audio.clang();
      fx.glow(at, 5, 0.16, 0.5, 1.4, 3.2);
      hud.hitmark(false);
      return;
    }
    if (e.mode === 'throat' && S.enemies.some((d) => d.mode === 'escort' && !d.dead)) dmg *= 0.35;
    e.hp -= dmg;
    e.flash = 0.09;
    e.hitT = S.t;
    fx.hit(at, dir);
    audio.hitmark();
    hud.hitmark(true);
    if (e.hp <= 0) kill(e);
  }

  function kill(e) {
    if (e.dead) return;
    const p = hitPos(e, V());
    const big = { mondsichel: 24, eisenwurm: 34, core: 60, doors: 46, car: 18, tower: 17, wallgun: 12, diamond: 14, orb: 10, drone: 7, debris: 8 }[e.kind] || 10.5;
    const d = dist(p);
    fx.explode(p, big, { vel: e.fixed ? null : e.vel });
    audio.boom(big, d, pan(p));
    addShake(clamp((big / 13) * (1 - d / 520), 0, 0.85));
    remove(e);
    S.score += e.K.score || 0;
    if (e.kind !== 'debris') {
      S.kills++;
      hud.kill(e.name, e.K.score || 0);
    }
    onKill(e, p);
    if (e.fighter && Math.random() < 0.24) vox.bark(e.kind === 'nachtschwalbe' && Math.random() < 0.5 ? 'cat_kill_03' : 'cat_kill');
  }

  function onKill(e, p) {
    if (e.mode === 'sichel') return startEject(p, e);
    if (e.mode === 'eject') {
      S.flags.sichelAlive = false;
      vox.setFlags(S.flags);
      S.ev.ejectDone = true;
      hud.banner('SICHEL BURNED', 'amber', 2.6);
      audio.music('sichelDown', 0.3);
      return;
    }
    if (e.mode === 'throat') {
      if (e.sichel) {
        S.flags.sichelAlive = false;
        vox.setFlags(S.flags);
      }
      S.ev.wingGone = true;
      for (const x of S.enemies) if (x.mode === 'escort') x.mode = 'loose';
      hud.banner('THROAT CLEAR', 'amber');
      return;
    }
    if (e.mode === 'pass' && e.sichel) {
      S.flags.sichelAlive = false;
      vox.setFlags(S.flags);
      return;
    }
    if (e.kind === 'orb') {
      const left = alive((x) => x.kind === 'orb').length;
      if (left === 0 && train) {
        for (const x of [...train.cars, train.worm]) x.shielded = false;
        S.ev.cradle = true;
        S.track = null;
        hud.banner('CRADLE EXPOSED', 'amber', 2.6);
        audio.lock();
      } else if (left === 0 && S.boss?.kind === 'core') {
        S.boss.shielded = false;
        S.ev.coreOpen = true;
        S.track = null;
        hud.banner('CORE EXPOSED', 'amber', 2.6);
        audio.lock();
      }
      return;
    }
    if (e.kind === 'eisenwurm') {
      S.ev.trainDead = true;
      hud.banner('CRADLE DESTROYED', 'amber', 3);
      train.wreck = 0;
      addShake(1);
      return;
    }
    if (e.kind === 'doors') return startGate();
    if (e.kind === 'core') {
      S.ev.coreDead = true;
      hud.banner('CORE DESTROYED', 'amber', 3);
      R.flash(p, 0xffb060, 6e5, 1.6);
      addShake(1);
      S.coreFire = { t: 0, p };
      for (const x of alive(() => true)) kill(x);
    }
  }

  function startEject(p, e) {
    S.ev.ejecting = true;
    const x = spawn('mondsichel', { rel: true, ds: e.ds, u: e.u, v: e.v, hp: 150, scale: 0.55, r: 11, mode: 'eject', name: 'SICHEL (EJECTING)', left: 6.5 });
    x.K = { ...x.K, score: 800 };
    hud.banner('SICHEL EJECTING', 'red', 2.4);
    audio.music('eject', 0.2);
    vox.interrupt('sichel_01');
  }

  function killFork(fork) {
    S.flags.forkDead = true;
    vox.setFlags(S.flags);
    fx.explode(fork.pos, 13, { vel: fork.vel });
    audio.boom(13, dist(fork.pos), pan(fork.pos));
    remove(fork);
    vox.interrupt('fork_05');
    vox.say('hale_bark_03');
    hud.banner('STARFORK DOWN', 'red', 3.2);
    audio.music('forkDead', 0.6);
  }

  // -------------------------------------------------------------- AI

  function wingPos(e, out) {
    const [x, y, z] = e.lane;
    const t = S.t;
    const wob = e.seed;
    if (S.cine?.gate) {
      // Line astern through the doors.
      gatePoint(S.cine, S.cine.s + z, out);
      out.x += x;
      out.y += y;
      return out;
    }
    if (free()) {
      const f = _a.set(P.fwd.x, P.fwd.y * 0.8, P.fwd.z).normalize();
      const r = _b.crossVectors(f, UP).normalize();
      out.copy(P.pos).addScaledVector(r, x + Math.sin(t * 0.7 + wob) * 3).addScaledVector(f, -z + Math.sin(t * 0.4 + wob) * 6);
      out.y += y + Math.sin(t * 0.9 + wob) * 1.6;
      if (env.heightAt) out.y = Math.max(out.y, env.heightAt(out.x, out.z) + 22);
    } else {
      env.path.at(P.s - z, clamp(P.u * 0.35 + x, -env.bounds.u || -40, env.bounds.u || 40) + Math.sin(t * 0.7 + wob) * 2, P.v * 0.5 + y + Math.sin(t * 0.9 + wob) * 1.4, out);
    }
    return out;
  }

  /** Turn e.f toward a goal direction at a limited rate and bank into it. */
  function steer(e, goal, turn, dt) {
    goal.normalize();
    const ang = Math.acos(clamp(e.f.dot(goal), -1, 1));
    if (ang > 1e-4) {
      const k = Math.min(1, (turn * dt) / ang);
      _d.copy(e.f);
      if (ang > 3.0) goal.addScaledVector(_c.crossVectors(e.f, UP), 0.4).normalize();
      e.f.lerp(goal, k).normalize();
      const side = _d.x * e.f.z - _d.z * e.f.x;
      e.bank += (clamp((-side / Math.max(dt, 1e-3)) * 1.5, -1.25, 1.25) - e.bank) * damp(4, dt);
    } else e.bank *= Math.exp(-3 * dt);
    e.f.y = clamp(e.f.y, -0.92, 0.92);
    e.f.normalize();
  }

  function flyFighter(e, dt) {
    const K = e.K;
    e.tm += dt;
    const target = e.prey && !e.prey.dead ? e.prey : P;
    const to = V().copy(target.pos).sub(e.pos);
    const d = to.length();
    const goal = V();
    let speed = K.speed;
    let turn = K.turn;
    const busy = S.enemies.reduce((n, x) => n + (!x.dead && x.fighter && x !== e && x.mode === 'attack' ? 1 : 0), 0);
    if (e.mode === 'dive') {
      goal.copy(target.pos).addScaledVector(target.vel, d / 420).sub(e.pos);
      speed *= 1.35;
      if (d < 150 || e.tm > 7) {
        e.mode = 'break';
        e.tm = 0;
        e.goal = V(P.right.x * (e.slot % 2 ? 1 : -1), 0.65, P.right.z * (e.slot % 2 ? 1 : -1)).addScaledVector(P.fwd, 0.6);
      }
    } else if (e.mode === 'attack') {
      goal.copy(target.pos).addScaledVector(target.vel, (d / 235) * 0.75).sub(e.pos);
      if (d < 105 || e.tm > 7.5) {
        e.mode = 'break';
        e.tm = 0;
        e.goal = V(rnd(-1, 1), rnd(-0.1, 0.55), rnd(-1, 1)).addScaledVector(P.fwd, 0.9);
      }
    } else if (e.mode === 'hunt') {
      goal.copy(e.prey.pos).addScaledVector(e.prey.f, -88).addScaledVector(_a.crossVectors(e.prey.f, UP), e.side * 20).sub(e.pos);
      speed = clamp(100 + (goal.length() - 20) * 1.2, 70, 190);
      turn = 1.5;
      if (goal.length() < 30) goal.copy(e.prey.f);
    } else if (e.mode === 'break') {
      goal.copy(e.goal);
      speed *= 1.12;
      if (e.tm > 2.4) {
        e.mode = 'orbit';
        e.tm = 0;
      }
    } else {
      // Work the airspace ahead of the player, crossing their sights, until a slot to attack opens.
      const a = S.t * 0.42 + e.seed;
      goal.copy(P.pos).addScaledVector(P.fwd, 330 + Math.sin(a * 1.3) * 110).addScaledVector(P.right, Math.sin(a) * 190);
      goal.y += 24 + Math.cos(a * 0.8) * 46;
      goal.sub(e.pos);
      const g = goal.length();
      speed *= g > 420 ? 1.6 : 1;
      if (e.tm > 2.6 && busy < 2) {
        e.mode = 'attack';
        e.tm = 0;
      }
    }
    if (e.hitT && S.t - e.hitT < 0.9 && e.mode !== 'hunt') {
      goal.normalize().addScaledVector(_a.crossVectors(e.f, UP), Math.sin(S.t * 3.1 + e.seed) * (e.kind === 'silbergeist' ? 1.3 : 0.75));
      turn *= 1.35;
    }
    goal.normalize();
    if (env.heightAt) {
      const g = Math.max(env.heightAt(e.pos.x, e.pos.z), env.heightAt(e.pos.x + e.f.x * 90, e.pos.z + e.f.z * 90));
      const h = e.pos.y - g;
      if (h < 60) goal.y += (1 - h / 60) * 2.4;
      if (h < 9) e.pos.y = g + 9;
    }
    if (d < 46 && target === P) goal.addScaledVector(to, -2 / d);
    for (const c of env.colliders) {
      const q = _a.copy(e.pos).sub(c.p);
      const l = q.length();
      if (l < c.r + 60) goal.addScaledVector(q, 2.4 / l);
    }
    const ch = env.chamber;
    if (ch && e.pos.distanceTo(ch.center) > ch.radius - 130) goal.add(_a.copy(ch.center).sub(e.pos).normalize().multiplyScalar(2));
    steer(e, goal, turn, dt);
    e.sp = (e.sp || speed) + (speed - (e.sp || speed)) * damp(1.6, dt);
    e.pos.addScaledVector(e.f, e.sp * dt);
    const aim = e.f.dot(_a.copy(target.pos).addScaledVector(target.vel, d / 235).sub(e.pos).normalize());
    if (e.mode === 'hunt') {
      e.cd -= dt;
      if (e.cd <= 0 && d < 260) {
        e.cd = 0.34;
        enemyFire(e, muzzle(e, (S.t * 5) | 0), { at: _a.copy(e.prey.pos).addScaledVector(e.prey.vel, d / 300), speed: 300, spread: 0.05, life: 0.9 }); // tracers are for show; the drain is timed
      }
    } else gunCycle(e, dt, (e.mode === 'attack' || e.mode === 'dive') && aim > 0.965 && d < 560 && d > 80);
    setQuat(e.root.quaternion, Math.atan2(-e.f.x, -e.f.z), Math.asin(e.f.y), e.bank);
  }

  function flyRel(e, dt) {
    e.tm += dt;
    const t = S.t + e.seed;
    if (e.mode === 'in') {
      e.ds += (e.hold - e.ds) * damp(1.25, dt) - 14 * dt;
      if (e.ds < e.hold + 14) {
        e.mode = 'hold';
        e.tm = 0;
      }
    } else if (e.mode === 'hold') {
      e.ds += (e.hold + Math.sin(t * 0.8) * 26 - e.ds) * damp(1.4, dt);
      if (e.tm > e.holdT) {
        e.mode = 'out';
        e.side = Math.sign(e.u - P.u) || 1;
      }
    } else if (e.mode === 'out') {
      e.ds -= 150 * dt;
      if (e.ds < -46) {
        if (e.passes-- > 0) {
          e.mode = 'over';
          e.u0 = rnd(-26, 26);
          e.v0 = rnd(-10, 26);
        } else {
          remove(e);
          return;
        }
      }
    } else if (e.mode === 'over') {
      e.ds += 128 * dt;
      if (e.ds > e.hold) {
        e.mode = 'hold';
        e.tm = 0;
        e.holdT = rnd(5, 8);
      }
    }
    const lim = env.bounds.shape === 'round' ? 36 : env.bounds.u - 6;
    let tu = e.u0 + Math.sin(t * 0.9) * 17;
    let tv = e.v0 + Math.sin(t * 1.27 + 1) * 11;
    if (e.mode === 'out' || e.mode === 'over') {
      // Pass wide of the player.
      if (Math.abs(e.ds) < 130) {
        tu = P.u + (e.side || 1) * 24;
        tv = P.v + 12;
      }
    }
    if (e.hitT && S.t - e.hitT < 0.6) tu += Math.sin(t * 5) * 14;
    const pu = e.u;
    e.u += (clamp(tu, -lim, lim) - e.u) * damp(2.4, dt);
    e.v += (clamp(tv, env.bounds.shape === 'round' ? -34 : env.bounds.v0 + 14, env.bounds.shape === 'round' ? 34 : env.bounds.v1 - 12) - e.v) * damp(2.4, dt);
    for (const o of env.obstacles(P.s + e.ds - 50, P.s + e.ds + 50)) {
      const mid = (o.v0 + o.v1) / 2;
      if (o.u1 - o.u0 > 60 && Math.abs(e.v - mid) < 15) e.v += (e.v >= mid ? 1 : -1) * 46 * dt;
    }
    e.bank += (clamp(((e.u - pu) / Math.max(dt, 1e-3)) * 0.04, -1, 1) - e.bank) * damp(5, dt);
    relPlace(e);
    const facing = e.mode !== 'over';
    aimAt(e, facing, dt);
    gunCycle(e, dt, facing && e.ds > 70 && e.ds < 420);
  }

  function relPlace(e) {
    env.path.at(P.s + e.ds, e.u, e.v, e.pos);
  }

  /** Point the airframe at the player (or down the path) with a bank. */
  function aimAt(e, atPlayer, dt, pitchUp = 0) {
    if (atPlayer) {
      _a.copy(P.pos).sub(e.pos).normalize();
      setQuat(_q, Math.atan2(-_a.x, -_a.z), Math.asin(clamp(_a.y, -1, 1)) + pitchUp, -e.bank);
    } else {
      const d = env.path.dir(P.s + e.ds);
      setQuat(_q, d.yaw, d.pitch, -e.bank);
    }
    if (e.fresh) e.root.quaternion.copy(_q);
    else e.root.quaternion.slerp(_q, damp(6, dt));
  }

  function headTrack(e, dt) {
    if (!e.head) return;
    _a.copy(P.pos).addScaledVector(P.vel, 0.4);
    e.head.parent.updateWorldMatrix(true, false);
    e.head.parent.worldToLocal(_a);
    const yaw = Math.atan2(-(_a.x - e.head.position.x), -(_a.z - e.head.position.z));
    e.head.rotation.y += wrapPi(yaw - e.head.rotation.y) * damp(3, dt);
  }

  function fan(e, n, spread, o = {}) {
    const from = o.from || muzzle(e, 0);
    const base = V().copy(P.pos).sub(from).normalize();
    const r = V().crossVectors(base, UP).normalize();
    const u = V().crossVectors(r, base);
    for (let i = 0; i < n; i++) {
      const k = n > 1 ? i / (n - 1) - 0.5 : 0;
      const dir = V().copy(base).addScaledVector(r, k * spread + (o.tilt ? 0 : 0)).addScaledVector(u, o.tilt ? k * spread * o.tilt : 0).normalize();
      enemyFire(e, from, { dir, spread: 0.004, ...o });
    }
  }

  function flySichel(e, dt) {
    e.tm += dt;
    const t = S.t;
    if (e.armour > 0) e.armour -= dt;
    const k = e.hp / e.max;
    const phase = k > 0.66 ? 1 : k > 0.33 ? 2 : 3;
    if (e.mode === 'sichel' && phase !== e.phase) {
      e.phase = phase;
      e.armour = 1.4;
      e.charge = 0;
      fx.explode(e.pos, 12, { vel: e.vel });
      if (phase === 2) {
        hud.banner('WING CRACKED: DRONES OUT', 'red');
        vox.say('sichel_05');
        drones(e, 4);
      } else {
        hud.banner('MONDSICHEL IS CHARGING', 'red');
        vox.bark('mond');
      }
    }
    if (e.mode === 'throat' && !e.more && k < 0.45) {
      e.more = true;
      drones(e, 5);
      hud.banner('MORE DRONES', 'red');
    }
    if (e.mode === 'throat' && t > e.until) {
      // He breaks off; the story keeps him alive.
      e.mode = 'leave';
      S.ev.wingGone = true;
      for (const x of S.enemies) if (x.mode === 'escort') x.mode = 'loose';
      hud.banner('HE IS BREAKING OFF', 'amber');
      if (S.boss === e) S.boss = null;
    }
    if (e.mode === 'leave') {
      e.ds += 260 * dt;
      if (e.ds > 1500) return remove(e);
    }
    let hold = e.mode === 'pass' ? e.hold : 158 + Math.sin(t * 0.4) * 22;
    const wide = env.bounds.shape === 'round' ? 14 : 17;
    let tu = Math.sin(t * 0.62) * wide;
    let tv = 14 + Math.sin(t * 0.93 + 1) * 15;
    // Phase 3: a telegraphed ramming pass that has to be rolled or flown clear of.
    if (e.mode === 'sichel' && e.phase === 3) {
      e.charge = (e.charge || 0) + dt;
      if (e.charge > 6 && e.charge < 7.2) {
        if (!e.warned) {
          e.warned = true;
          hud.banner('RAMMING PASS: ROLL', 'red', 1.4);
          audio.alarm();
          e.cu = P.u;
          e.cv = P.v;
        }
        tu = P.u;
        tv = P.v;
        e.cu = P.u;
        e.cv = P.v;
      } else if (e.charge >= 7.2 && e.charge < 9.2) {
        hold = -70;
        tu = e.cu;
        tv = e.cv;
        e.ds -= 150 * dt;
      } else if (e.charge >= 9.2) {
        e.charge = 0;
        e.warned = false;
        e.ds = Math.max(e.ds, 420);
        e.v = 60;
      }
    }
    if (e.mode === 'pass' && e.tm > e.holdT) {
      hold = -120;
      tu = P.u > 0 ? -30 : 30;
      if (e.ds < -70) return remove(e);
    }
    if (e.mode !== 'leave') e.ds += (hold - e.ds) * damp(1.3, dt);
    const pu = e.u;
    e.u += (tu - e.u) * damp(2, dt);
    e.v += (tv - e.v) * damp(2, dt);
    e.bank += (clamp(((e.u - pu) / Math.max(dt, 1e-3)) * 0.035, -0.8, 0.8) - e.bank) * damp(3, dt);
    relPlace(e);
    aimAt(e, e.mode !== 'leave', dt, 0.62);
    e.gun -= dt;
    if (e.gun <= 0 && e.ds > 90 && e.ds < 460 && e.mode !== 'leave' && !(e.armour > 0)) {
      e.pat = ((e.pat ?? -1) + 1) % 3;
      if (e.pat === 0) {
        fan(e, 4 + e.phase, 0.34);
        e.gun = 1.5;
      } else if (e.pat === 1) {
        for (const i of [0, 1, 2, 3]) enemyFire(e, muzzle(e, i), { spread: 0.03 });
        e.gun = 1.1;
      } else {
        fan(e, 3, 0.16, { heavy: true, speed: 150, dmg: 16 });
        e.gun = e.phase === 3 ? 1.6 : 2.3;
      }
    }
  }

  function flyEject(e, dt) {
    e.left -= dt;
    e.ds += 34 * dt;
    e.u += (Math.sin(S.t * 1.7) * 26 - e.u) * damp(1.2, dt);
    e.v += (26 + Math.sin(S.t * 1.2) * 14 - e.v) * damp(1.2, dt);
    relPlace(e);
    const d = env.path.dir(P.s + e.ds);
    setQuat(e.root.quaternion, d.yaw + Math.sin(S.t * 2) * 0.3, d.pitch + 0.3, S.t * 2.6);
    e.smoke -= dt;
    if (e.smoke <= 0) {
      e.smoke = 0.06;
      fx.flame(e.pos.x, e.pos.y, e.pos.z, 5, 0.5, e.vel);
      fx.puff(e.pos.x, e.pos.y, e.pos.z, 3, 9, 1.1, 0.1, 0.55, e.vel);
    }
    if (e.left <= 0) {
      remove(e);
      S.flags.sichelAlive = true;
      vox.setFlags(S.flags);
      S.ev.ejectDone = true;
      hud.banner('SICHEL GOT AWAY', 'amber', 2.6);
      audio.music('sichelGone', 0.3);
      vox.interrupt('sichel_03');
    }
  }

  function flyRail(e, dt) {
    const s = P.s + train.ds + e.rail - 128;
    const p = env.path.pos(s, _a);
    const d = env.path.dir(s);
    e.pos.set(p.x, env.trackY + 0.2 + Math.sin(S.t * 19 + e.rail) * 0.03, p.z);
    setQuat(e.root.quaternion, d.yaw, 0, 0);
    if (Math.random() < dt * 5) {
      _b.set(P.right.x * 4.6 * (Math.random() < 0.5 ? 1 : -1), 0, 0);
      fx.spark(_b.add(e.pos).setY(e.pos.y + 0.4), _c.set(rnd(-10, 10), rnd(6, 20), 50).addScaledVector(e.vel, 0.5), 0.4, 3.4, 1.9, 0.6, 0.08);
    }
    if (e.kind === 'car') {
      if (e.gunner) gunCycle(e, dt, dist(e.pos) < 460);
      return;
    }
    if (S.ev.trainDead) return;
    const k = e.hp / e.max;
    const phase = k > 0.5 ? 1 : 2;
    if (phase !== e.phase) {
      e.phase = phase;
      hud.banner('EISENWURM: REACTOR VENTING', 'red');
      fx.explode(_a.copy(e.pos).setY(e.pos.y + 12), 16, { vel: e.vel });
    }
    e.gun -= dt;
    if (e.gun <= 0 && dist(e.pos) < 620) {
      e.pat = ((e.pat ?? -1) + 1) % 3;
      if (e.pat === 0) {
        fan(e, 5, 0.3);
        e.gun = 1.9;
      } else if (e.pat === 1) {
        fan(e, 3, 0.3, { tilt: 1, heavy: true, speed: 150, dmg: 15 });
        e.gun = 2.1;
      } else {
        fan(e, 7, 0.55);
        e.gun = e.phase === 2 ? 1.5 : 2.7;
      }
    }
  }

  function flyCore(e, dt) {
    const m = e.m;
    m.rings[0].rotation.set(S.t * 0.5, S.t * 0.32, 0);
    m.rings[1].rotation.set(S.t * -0.36, 0.5, S.t * 0.42);
    m.rings[2].rotation.set(0.9, S.t * 0.28, S.t * -0.3);
    e.open = clamp((e.open || 0) + (e.shielded ? -dt : dt * 0.8), 0, 1);
    for (const p of m.petals) {
      p.position.x = -e.open * 26;
      p.rotation.z = e.open * 0.34;
    }
    const beat = 1 + Math.sin(S.t * 4.4) * 0.035;
    m.heart.scale.setScalar(beat);
    const phase = e.hp / e.max > 0.5 ? 1 : 2;
    if (phase !== e.phase) {
      e.phase = phase;
      hud.banner('CORE OVERLOAD: ROLL THROUGH THE PULSE', 'red', 3);
      S.pulse = { t: 0, c: e.pos, hit: false };
      audio.shock();
    }
    e.gun -= dt;
    if (e.gun <= 0) {
      const from = _a.copy(P.pos).sub(e.pos).normalize().multiplyScalar(44).add(e.pos).clone();
      e.pat = ((e.pat ?? -1) + 1) % (e.shielded ? 2 : 4);
      if (e.pat === 0) fan(e, 5, 0.3, { from });
      else if (e.pat === 1) fan(e, 3, 0.22, { from, heavy: true, speed: 145, dmg: 14 });
      else if (e.pat === 2) {
        fan(e, 7, 0.6, { from });
        fan(e, 5, 0.4, { from, tilt: 1 });
      } else if (!S.pulse) {
        S.pulse = { t: 0, c: e.pos, hit: false };
        hud.banner('SHOCK PULSE: ROLL', 'red', 1.6);
        audio.shock();
      }
      e.gun = e.shielded ? 2.8 : e.phase === 2 ? 1.7 : 2.2;
    }
  }

  function stepEnemy(e, dt) {
    if (e.dead) return;
    e.prev.copy(e.pos);
    if (e.kind === 'doors') return stepDoors(e, dt);
    if (e.ally) {
      if (e.mode === 'wing' || e.mode === 'egress') {
        if (e.mode === 'egress') {
          e.pos.addScaledVector(e.f, 170 * dt);
          e.f.y = Math.min(0.5, e.f.y + dt * 0.15);
          e.f.normalize();
          if (dist(e.pos) > 1700) return remove(e);
        } else {
          wingPos(e, _c);
          if (e.fresh) e.pos.copy(_c);
          else e.pos.lerp(_c.addScaledVector(P.vel, dt), damp(3.2, dt)).addScaledVector(P.vel, dt * Math.exp(-3.2 * dt) * 0.96);
          e.f.lerp(P.fwd, damp(3, dt)).normalize();
          e.bank += (P.bank * 0.7 - e.bank) * damp(2.4, dt);
          if (S.target && e.kind === 'starfork' && S.target.fighter && S.t % 3.4 < 0.7) {
            // Wingmen lay down supporting fire.
            e.cd -= dt;
            if (e.cd <= 0) {
              e.cd = 0.13;
              const from = _a.copy(e.pos).addScaledVector(e.f, 6).clone();
              hitPos(S.target, _b).addScaledVector(S.target.vel, dist(S.target.pos) / BULLET).sub(from).normalize();
              S.bolts.push({ p: from, prev: from.clone(), v: _b.clone().addScaledVector(_c.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)), 0.02).normalize().multiplyScalar(BULLET), t: 0, ally: true });
            }
          }
        }
      } else if (e.mode === 'flee') {
        // Fork jinks through the player's forward view with the pair on her tail.
        const a = S.t * 0.5;
        _c.copy(P.pos).addScaledVector(P.fwd, 300 + Math.sin(a) * 60).addScaledVector(P.right, Math.sin(a * 1.4) * 170);
        _c.y += 22 + Math.sin(a * 2) * 30;
        const goal = V().copy(_c).sub(e.pos);
        e.sp = clamp(80 + goal.length() * 0.45, 88, 210);
        if (env.heightAt && e.pos.y < env.heightAt(e.pos.x, e.pos.z) + 45) goal.y += 120;
        steer(e, goal, 1.25, dt);
        e.pos.addScaledVector(e.f, e.sp * dt);
        e.smoke -= dt;
        if (e.hp < 70 && e.smoke <= 0) {
          e.smoke = 0.07;
          fx.puff(e.pos.x, e.pos.y, e.pos.z, 1.6, 6, 1.1, 0.12, 0.5);
        }
      }
      setQuat(e.root.quaternion, Math.atan2(-e.f.x, -e.f.z), Math.asin(clamp(e.f.y, -1, 1)), e.bank);
    } else if (e.mode === 'sichel' || e.mode === 'throat' || e.mode === 'pass' || e.mode === 'leave') flySichel(e, dt);
    else if (e.mode === 'eject') flyEject(e, dt);
    else if (e.mode === 'rail') flyRail(e, dt);
    else if (e.mode === 'core') flyCore(e, dt);
    else if (e.mode === 'orbit4' || e.mode === 'orbit5') {
      const big = e.mode === 'orbit5';
      const a = S.t * (big ? 0.42 : 0.7) + (e.orbit / (big ? 5 : 4)) * Math.PI * 2;
      if (big) e.pos.set(Math.cos(a) * 128, Math.sin(a * 2 + e.orbit) * 46, Math.sin(a) * 128).add(e.host.pos);
      else {
        e.pos.copy(e.host.pos).addScaledVector(P.right, Math.cos(a) * 26);
        e.pos.y += 24 + Math.sin(a) * 15;
        e.pos.addScaledVector(P.fwd, Math.sin(a) * 10 - 34);
      }
      e.root.lookAt(e.pos.x * 2 - P.pos.x, e.pos.y * 2 - P.pos.y, e.pos.z * 2 - P.pos.z);
      gunCycle(e, dt, dist(e.pos) < 620);
    } else if (e.mode === 'escort') {
      const h = e.host;
      if (h.dead) e.mode = 'loose';
      const a = S.t * 1.3 + (e.orbit / e.orbitN) * Math.PI * 2;
      e.ds = (h.ds || 200) - 20 + Math.sin(a * 1.4) * 8;
      e.u = clamp((h.u || 0) + Math.cos(a) * 30, -40, 40);
      e.v = clamp((h.v || 0) + Math.sin(a) * 18, -32, 44);
      e.rel = true;
      relPlace(e);
      e.root.lookAt(e.pos.x * 2 - P.pos.x, e.pos.y * 2 - P.pos.y, e.pos.z * 2 - P.pos.z);
      gunCycle(e, dt, true);
    } else if (e.mode === 'loose' || e.mode === 'drift') {
      e.ds -= (e.close || 90) * dt + (e.fixedDrift ? 0 : P.speed * 0.55 * dt);
      relPlace(e);
      if (e.tumble) {
        e.root.rotation.x += e.wx * dt;
        e.root.rotation.z += e.wz * dt;
        e.smoke -= dt;
        if (e.smoke <= 0 && e.ds < 420) {
          e.smoke = 0.12;
          fx.flame(e.pos.x + rnd(-5, 5), e.pos.y + rnd(-5, 5), e.pos.z, 5, 0.5);
        }
      }
      if (e.ds < -60) return remove(e);
    } else if (e.fixed) {
      if (e.spin) e.root.rotation.y += e.spin * dt;
      headTrack(e, dt);
      if (e.s != null && e.s < P.s - 70) return remove(e);
      const d = dist(e.pos);
      const lineup = e.s == null || e.s > P.s + 45;
      gunCycle(e, dt, lineup && d < (e.kind === 'tower' ? 700 : 430));
      if (e.kind === 'tower') e.root.position.copy(e.pos);
    } else if (e.rel) flyRel(e, dt);
    else flyFighter(e, dt);
    if (e.dead) return;

    e.root.position.copy(e.pos);
    if (e.fresh) {
      e.fresh = false;
      e.vel.set(0, 0, 0);
      if (e.rel || e.rail) e.vel.copy(P.fwd).multiplyScalar(P.speed);
    } else if (dt > 0.002) e.vel.lerp(_a.copy(e.pos).sub(e.prev).divideScalar(dt), damp(9, dt));
    e.m.animate?.(dt, S.t + e.seed, e.mode === 'attack' || e.mode === 'dive' ? 0.95 : 0.6);
    if (e.trails) for (const t of e.trails) t.rb.update(dt, _a.copy(t.b).multiplyScalar(e.root.scale.x).applyQuaternion(e.root.quaternion).add(e.pos), camera, 0.9);
    // Battle damage shows as smoke, then fire.
    if (!e.ally && e.kind !== 'debris' && !e.shielded && e.hp < e.max * 0.5) {
      e.smoke -= dt;
      if (e.smoke <= 0) {
        e.smoke = e.boss ? 0.05 : 0.07;
        const k = e.r / 9;
        hitPos(e, _a);
        fx.puff(_a.x, _a.y, _a.z, 1.5 * k, 5 * k, 1.1, 0.1, 0.5);
        if (e.hp < e.max * 0.3) fx.flame(_a.x + rnd(-2, 2) * k, _a.y + rnd(-1, 1) * k, _a.z + rnd(-2, 2) * k, 2.6 * k, 0.42, _b.copy(e.vel).multiplyScalar(0.6));
      }
    }
    // Ramming
    if (!e.ally && !S.cine && !S.over) {
      hitPos(e, _a);
      const lim = e.r * (e.kind === 'mondsichel' ? 0.6 : 0.62) + 4;
      if (_a.distanceToSquared(P.pos) < lim * lim && S.invuln <= 0) {
        if (rolling()) return;
        hurt(e.kind === 'mondsichel' ? 42 : 26, e.pos, true);
        if (e.max < 500) {
          e.hp -= 90;
          if (e.hp <= 0) kill(e);
        }
      }
    }
  }

  // -------------------------------------------------------------- bolts and flak

  function segSphere(a, b, c, r) {
    _a.copy(b).sub(a);
    const l2 = _a.lengthSq();
    const t = l2 ? clamp(_b.copy(c).sub(a).dot(_a) / l2, 0, 1) : 0;
    return _b.copy(a).addScaledVector(_a, t).distanceToSquared(c) <= r * r ? _b : null;
  }

  function blocked(b) {
    if (env.heightAt && free() && b.p.y < env.heightAt(b.p.x, b.p.z)) return true;
    if (env.mode === 'corridor') {
      const s = -b.p.z;
      const c = env.path.pos(s, _a);
      const u = b.p.x - c.x;
      const v = b.p.y - c.y;
      if (env.wall.r) return u * u + v * v > env.wall.r ** 2;
      if (env.groundAt) return v < env.groundAt(u, s);
      return Math.abs(u) > env.wall.u + (v > 0 ? 8 : 0) && v < 60 ? true : v < env.wall.v0;
    }
    return false;
  }

  const ec = V();
  function stepBolts(dt) {
    let w = 0;
    for (const b of S.bolts) {
      b.t += dt;
      b.prev.copy(b.p);
      b.p.addScaledVector(b.v, dt);
      let gone = b.t > BULLET_LIFE;
      if (!gone) {
        for (const e of S.enemies) {
          if (e.dead || e.ally) continue;
          hitPos(e, ec);
          const at = e.kind === 'doors' ? env.gate.hit(b.prev, b.p) : segSphere(b.prev, b.p, ec, e.r * (e.fighter ? 1.05 : 0.95));
          if (!at) continue;
          gone = true;
          const pt = at.clone();
          if (b.ally) {
            fx.hit(pt, b.v);
            if (!e.shielded && !(e.armour > 0) && e.hp > 14) e.hp -= 2;
          } else strike(e, 9, pt, _c.copy(b.v).normalize());
          break;
        }
      }
      if (!gone && blocked(b)) {
        gone = true;
        fx.hit(b.prev, _c.copy(b.v).normalize(), false);
        if (env.heightAt || env.groundAt) fx.puff(b.prev.x, b.prev.y, b.prev.z, 0.8, 3.4, 0.7, 0.42, 0.45);
      }
      if (gone) continue;
      S.bolts[w++] = b;
      const k = Math.min(1, b.t * 24) * 17;
      const n = 1 / BULLET;
      fx.streaks.push(b.p.x - b.v.x * n * k, b.p.y - b.v.y * n * k, b.p.z - b.v.z * n * k, b.p.x, b.p.y, b.p.z, 0.105, b.ally ? 0.9 : 4.2, b.ally ? 2.4 : 2.7, b.ally ? 3.6 : 0.95);
    }
    S.bolts.length = w;
    w = 0;
    for (const b of S.ebolts) {
      b.t += dt;
      b.prev.copy(b.p);
      b.p.addScaledVector(b.v, dt);
      if (b.t > b.life) continue;
      // Test in the player's frame so fast closing speeds can't tunnel.
      _c.copy(b.prev).addScaledVector(P.vel, dt);
      if (!S.over && segSphere(_c, b.p, P.pos, b.r)) {
        if (!rolling() && S.invuln <= 0) {
          hurt(b.dmg, b.from);
          fx.hit(P.pos, _c.copy(b.v).normalize());
        } else if (rolling()) S.score += 5;
        if (!rolling()) continue;
      }
      if (blocked(b)) {
        fx.hit(b.prev, _c.copy(b.v).normalize(), false);
        continue;
      }
      S.ebolts[w++] = b;
      const n = b.len / b.v.length();
      const [r, g, bl] = b.c;
      fx.streaks.push(b.p.x - b.v.x * n, b.p.y - b.v.y * n, b.p.z - b.v.z * n, b.p.x, b.p.y, b.p.z, b.w, r * 1.15, g * 1.15, bl * 1.15);
    }
    S.ebolts.length = w;
  }

  /** Altitude pressure: silent on the deck, a wall of steel near the top of the climb. */
  function stepFlak(dt) {
    const F = env.flak;
    let k = 0;
    if (F && !S.over && !S.cine) {
      k = smoothstep(F.quiet, F.heavy, P.agl);
      S.flakK = k;
      if (k > 0.03) {
        S.warn = 'HIGH-ALTITUDE FLAK';
        flakT -= dt * (0.9 + k * 7.5);
        if (flakT <= 0) {
          flakT = rnd(0.6, 1.3);
          const aimed = Math.random() < 0.34 + k * 0.2;
          const miss = lerp(95, 17, k) * (aimed ? 1 : 3.2);
          const T = 0.85;
          const p = V().copy(P.pos).addScaledVector(P.vel, T * (aimed ? 1 : 1.35)).add(_a.set(rnd(-1, 1), rnd(-0.6, 0.8), rnd(-1, 1)).normalize().multiplyScalar(miss * Math.sqrt(Math.random()) + 5));
          if (!aimed) p.addScaledVector(P.fwd, rnd(70, 420));
          const a = rnd(0, 6.28);
          const mx = p.x + Math.cos(a) * rnd(80, 280);
          const mz = p.z + Math.sin(a) * rnd(80, 280);
          S.shells.push({ p, m: V(mx, env.heightAt(mx, mz), mz), t: 0, T, size: rnd(9, 17) });
        }
      }
    } else S.flakK = 0;
    let w = 0;
    for (const s of S.shells) {
      if (s.t === 0) fx.glow(s.m, 16, 0.2, 3, 1.6, 0.6);
      s.t += dt;
      if (s.t >= s.T) {
        fx.flak(s.p, s.size);
        const d = dist(s.p);
        audio.flak(d, pan(s.p));
        if (d < 260) R.flash(s.p, 0xffa050, 9000, 0.25);
        if (d < 24) hurt(15, s.p);
        else if (d < 70) addShake(0.34 * (1 - d / 70));
        continue;
      }
      const u = (s.t / s.T) ** 0.85;
      const q = Math.max(0, u - 0.09);
      _a.lerpVectors(s.m, s.p, u);
      _b.lerpVectors(s.m, s.p, q);
      fx.streaks.push(_b.x, _b.y, _b.z, _a.x, _a.y, _a.z, 0.24, 4, 2, 0.6);
      S.shells[w++] = s;
    }
    S.shells.length = w;
  }

  // -------------------------------------------------------------- set pieces

  function stepSetPieces(dt) {
    if (S.peel) {
      const { fork, hunters } = S.peel;
      const live = hunters.filter((h) => !h.dead);
      if (!live.length) {
        S.peel = null;
        fork.mode = 'wing';
        fork.fresh = false;
        S.ev.peelDone = true;
        S.score += 2500;
        hud.banner('FORK IS CLEAR', 'cyan', 3);
        audio.music('forkLive', 0.6);
      } else {
        fork.hp -= dt * (live.length === 2 ? 3.1 : 2.0);
        S.warn = 'PROTECT FORK';
        if (fork.hp <= 0) {
          S.peel = null;
          for (const h of live) {
            h.mode = 'attack';
            h.prey = null;
            h.tm = 0;
          }
          killFork(fork);
          S.ev.peelDone = true;
        }
      }
    }
    if (train) {
      // Hold station off whatever is left at the back of the train.
      const tail = Math.min(...[...train.cars, train.worm].filter((c) => !c.dead).map((c) => c.rail), 251);
      const want = 128 - (tail - 128) - P.boost * 50 + Math.sin(S.t * 0.35) * 14;
      train.ds += (want - train.ds) * damp(0.9, dt);
      if (train.wreck != null) {
        train.wreck += dt;
        train.ds += dt * 14;
        if (Math.random() < dt * 7) {
          const c = train.cars[(Math.random() * train.cars.length) | 0];
          if (!c.dead && train.wreck > 0.5) {
            kill(c);
          } else {
            const p = env.path.pos(P.s + train.ds + rnd(0, 130), V());
            p.y = env.trackY + rnd(3, 14);
            fx.explode(p, rnd(10, 20), { vel: P.vel });
            audio.boom(16, dist(p));
          }
        }
      }
    }
    if (S.pulse) {
      const p = S.pulse;
      p.t += dt;
      const r = 44 + p.t * 205;
      const d = P.pos.distanceTo(p.c);
      if (((p.t * 30) | 0) !== p.k) {
        p.k = (p.t * 30) | 0;
        fx.ring(p.c, r * 1.17, 0.16, 1.8, 0.9, 0.35);
      }
      if (!p.hit && r > d) {
        p.hit = true;
        hurt(24, p.c);
        if (rolling()) {
          S.score += 250;
          hud.banner('CLEAN ROLL', 'cyan', 1);
        }
      }
      if (r > 640) S.pulse = null;
    }
    if (S.shock) {
      // A pressure front runs up the well from behind.
      const k = S.shock;
      k.t += dt;
      const ds = -330 + k.t * 190;
      if (Math.random() < dt * 60 && ds > -200) {
        const a = rnd(0, 6.28);
        env.path.at(P.s + ds, Math.cos(a) * 50, Math.sin(a) * 50, _a);
        fx.flame(_a.x, _a.y, _a.z, 22, 0.6, P.vel);
      }
      if (!k.hit && ds > 0) {
        k.hit = true;
        audio.shock();
        fx.ring(P.pos, 90, 0.5, 2.6, 1.1, 0.3);
        if (rolling() || P.boost > 0.6) {
          S.score += 300;
          hud.banner('RODE THE SHOCK', 'cyan', 1.2);
        } else hurt(26, null);
        addShake(1);
      }
      if (ds > 420) S.shock = null;
    }
    if (S.coreFire) {
      const c = S.coreFire;
      c.t += dt;
      if (Math.random() < dt * 9 && c.t < 5) {
        _a.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(20, 220)).add(c.p);
        fx.explode(_a, rnd(14, 34));
        audio.boom(20, dist(_a));
        addShake(0.4);
      }
    }
    if (escape && !S.cine) {
      escape.t += dt;
      if (Math.random() < dt * 26) {
        const a = rnd(0, 6.28);
        env.path.at(P.s + rnd(90, 420), Math.cos(a) * 58, Math.sin(a) * 58, _a);
        fx.flame(_a.x, _a.y, _a.z, rnd(10, 22), rnd(0.5, 0.9), _b.set(-Math.cos(a) * 14, -Math.sin(a) * 14, 0));
      }
      if (Math.random() < dt * 0.9) {
        const a = rnd(0, 6.28);
        env.path.at(P.s + rnd(220, 460), Math.cos(a) * 54, Math.sin(a) * 54, _a);
        fx.explode(_a, rnd(10, 18), { light: true });
        audio.boom(14, dist(_a), pan(_a));
        addShake(0.3);
      }
    }
  }

  function startBreakout() {
    for (const e of [...S.enemies]) if (!e.dead) remove(e);
    S.enemies.length = S.ebolts.length = S.bolts.length = 0;
    S.shock = null;
    fx.clear();
    env.breakout();
    hud.flash();
    hud.banner('OUT OF THE WELL', 'cyan', 4);
    S.cine = { t: 0 };
    audio.shock();
    for (const t of trails) t.rb.clear();
    cineCamera(0);
  }

  function cineCamera(dt) {
    const c = S.cine;
    c.t += dt;
    const t = c.t;
    const rise = -120 + t * 88 + t * t * 7;
    P.pos.set(Math.sin(t * 0.9) * 8, rise, 30 - t * 40 - t * t * 5);
    P.yaw = Math.sin(t * 0.7) * 0.12;
    P.pitch = lerp(1.05, 0.42, smoothstep(1, 6, t));
    P.bank = Math.sin(t * 1.1) * 0.5;
    orient();
    P.vel.copy(P.fwd).multiplyScalar(120);
    ship.root.position.copy(P.pos);
    setQuat(ship.root.quaternion, P.yaw, P.pitch, P.bank);
    ship.root.visible = true;
    ship.animate(dt, S.t, 1.5);
    if (t < 2.9) {
      // From the crater rim: the well goes up and the Voidcat comes out of it.
      camera.position.set(150 - t * 6, 96 + t * 5, 236 - t * 8);
      camera.lookAt(0, lerp(4, P.pos.y * 0.8, smoothstep(1, 2.9, t)), 0);
    } else {
      // Then on her wing, with Earth filling the climb.
      const k = smoothstep(2.9, 8, t);
      camera.position.set(P.pos.x + lerp(-26, -8, k), P.pos.y + lerp(-15, -6, k), P.pos.z + lerp(40, 27, k));
      camera.lookAt(P.pos.x + lerp(4, 9, k), P.pos.y + lerp(4, 7, k), P.pos.z - 14);
    }
    const sh = S.shake * S.shake;
    camera.rotateX(Math.sin(t * 50) * 0.012 * sh);
    setFov(58, dt, true);
    if (dt > 0) {
      for (const tr of trails) tr.rb.update(dt, _a.copy(tr.p).applyQuaternion(ship.root.quaternion).add(P.pos), camera, 1);
      if (Math.random() < dt * 24 && t < 7) {
        _a.set(rnd(-80, 80), rnd(-40, 60) + t * 14, rnd(-80, 80));
        fx.flame(_a.x, _a.y, _a.z, rnd(16, 40), rnd(0.6, 1.2), _b.set(0, rnd(40, 120), 0));
      }
      if (Math.random() < dt * 3.4) {
        _a.set(rnd(-90, 90), rnd(0, 50), rnd(-90, 90));
        fx.explode(_a, rnd(18, 38));
        audio.boom(20, 160);
        S.shake = Math.max(S.shake, 0.5);
      }
    }
    if (t > 8.5) S.ev.out = true;
  }

  /** The doors do not move: they glow, spit and burn harder as the plating goes. */
  function stepDoors(e, dt) {
    e.fresh = false;
    const k = 1 - e.hp / e.max;
    if (Math.random() < dt * k * 26) {
      const { half } = env.gate;
      _a.set(rnd(-1, 1) * half.x * 0.9, rnd(-0.9, 0.8) * half.y, rnd(1, 4)).add(e.pos);
      fx.flame(_a.x, _a.y, _a.z, rnd(7, 11) + k * 9, 0.6, _b.set(0, 14, 6));
      if (Math.random() < 0.4) fx.puff(_a.x, _a.y, _a.z, 5, 17, 1.4, 0.09, 0.45, _b);
      for (let i = 0; i < 4; i++) fx.spark(_a, _b.set(rnd(-30, 30), rnd(-6, 40), rnd(20, 70)), rnd(0.3, 0.8), 3.4, 1.7, 0.5, 0.16);
    }
  }

  /** Doors gone: the Voidcat runs the gap, the loading hall and out the far side. */
  function startGate() {
    const G = env.gate;
    const c = { gate: true, t: 0, s: 0, v: P.speed, y: G.center.y - 4, out: 0, next: 0, from: V(), dir: V(), jump: false };
    const d = P.pos.z - G.center.z;
    const lined = d > 230 && d < 950 && Math.abs(P.pos.x) < d * 0.6 && Math.abs(P.pos.y - c.y) < d * 0.6 && P.fwd.z < -0.5;
    if (lined) {
      c.from.copy(P.pos);
      c.dir.copy(P.fwd);
    } else {
      // Out of position: cut to the run-in on the blast.
      c.from.set(0, c.y + 34, G.center.z + 430);
      c.dir.set(0, -0.04, -1).normalize();
      c.jump = true;
    }
    const mouth = V(0, c.y, G.center.z + 50);
    const L = c.from.distanceTo(mouth);
    c.curve = new THREE.CubicBezierCurve3(c.from, c.from.clone().addScaledVector(c.dir, L * 0.36), V(0, c.y, mouth.z + L * 0.42), mouth);
    c.len = c.curve.getLength();
    c.far = c.len + mouth.z - G.exit;
    c.blasts = [[0.1, -46, 18, 24], [0.2, 48, -14, 26], [0.34, -20, -26, 20], [0.48, 62, 26, 22], [0.62, -66, -18, 24], [0.86, 30, 34, 18], [1.1, -58, 36, 18]];
    S.cine = c;
    S.ev.doorsDown = true;
    S.peel = null;
    P.rollT = -1;
    fx.swirl.update(-1, 1, P.pos, P.quat);
    G.blast();
    fx.ring(G.center, 330, 0.9, 2.6, 1.5, 0.7);
    audio.shock();
    rumble([80, 40, 160]);
    S.shake = 1;
    hud.banner('DOORS DOWN', 'amber', 1.5);
    let slot = 0;
    for (const e of S.enemies) {
      if (e.dead || !e.ally) continue;
      const hog = e.kind === 'moonhog';
      if (hog) e.lane = [slot++ ? -24 : 26, 8, -80 - slot * 55]; // the bombers fall in behind, under cover of the flash
      else if (e.mode === 'wing') e.lane = [-30, 5, 34];
      if (hog || c.jump) e.fresh = true;
    }
    if (c.jump) for (const t of trails) t.rb.clear();
    vox.bark(S.flags.forkDead ? 'cat_kill_05' : 'cat_kill_01');
  }

  /** Point at distance s along the run: curve in, straight through, then a climbing turn toward Earth. */
  function gatePoint(c, s, out) {
    if (s <= 0) return out.copy(c.from).addScaledVector(c.dir, s);
    if (s < c.len) return c.curve.getPointAt(s / c.len, out);
    const e = Math.max(0, s - c.far);
    return out.set(-e * e * 0.0008, c.y + e * e * 0.0011, env.gate.center.z + 50 - (s - c.len));
  }

  /** Flies the finale. Returns true when it has placed the camera itself. */
  function flyGate(dt) {
    const c = S.cine;
    const G = env.gate;
    c.t += dt;
    c.v += ((c.t < 0.7 ? 95 : 235) - c.v) * damp(1.9, dt);
    c.s += c.v * dt;
    _c.copy(P.pos);
    gatePoint(c, c.s, P.pos);
    gatePoint(c, c.s + 4, _b).sub(P.pos).normalize();
    const yaw = Math.atan2(-_b.x, -_b.z);
    const turn = dt > 0 && !c.jump ? wrapPi(yaw - P.yaw) / dt : 0;
    P.yaw = yaw;
    P.pitch = Math.asin(clamp(_b.y, -1, 1));
    P.bank += (clamp(turn * 0.9, -0.9, 0.9) - P.bank) * damp(4, dt);
    P.speed = c.v;
    P.boost += ((c.t < 0.7 ? 0 : 1) - P.boost) * damp(2.6, dt);
    P.lag *= Math.exp(-3 * dt);
    orient();
    if (c.jump) P.vel.copy(P.fwd).multiplyScalar(c.v);
    else if (dt > 0) P.vel.copy(P.pos).sub(_c).divideScalar(dt);
    ship.root.position.copy(P.pos);
    setQuat(ship.root.quaternion, P.yaw, P.pitch, P.bank);
    ship.root.visible = true;
    ship.animate(dt, S.t, 0.6 + P.boost * 0.9);
    for (const t of trails) t.rb.update(dt, _a.copy(t.p).applyQuaternion(ship.root.quaternion).add(P.pos), camera, 0.5 + P.boost * 0.5);
    audio.engine(0.7, P.boost);

    while (c.blasts.length && c.t > c.blasts[0][0]) {
      const [, x, y, size] = c.blasts.shift();
      const p = V(x, y, rnd(-6, 12)).add(G.center);
      fx.explode(p, size, { ring: false, light: false });
      audio.boom(size, dist(p) * 0.5, pan(p));
      addShake(0.5);
    }
    const z = P.pos.z;
    if (z < G.center.z + 40 && z > G.exit && c.t > c.next) {
      // The hall cooks off either side of her.
      c.next = c.t + 0.15;
      c.side = -(c.side || 1);
      const p = V(c.side * 68, G.center.y + rnd(-34, 26), Math.max(G.exit + 12, z - rnd(10, 90)));
      fx.explode(p, rnd(7, 11), { ring: false, chunkAmt: 0.6 });
      audio.boom(12, dist(p));
      addShake(0.35);
    }
    if (c.jump) {
      cam.q.copy(P.quat);
      c.jump = false;
    }
    if (z > G.exit + 60) return false;

    // Outside the far mouth: she comes out ahead of the fire and climbs away.
    if (!c.out) hud.banner('THE YARD IS OPEN', 'cyan', 4);
    const was = c.out;
    c.out += Math.max(dt, 1e-4);
    for (const [k, x, y, size] of [[0.42, 0, 0, 34], [0.62, -44, 16, 22], [0.8, 46, -10, 24], [1.15, 10, 24, 20]]) {
      if (was >= k || c.out < k) continue;
      const p = V(x, G.center.y + y, G.exit - 4);
      fx.explode(p, size, { ring: k < 0.5, light: size < 22 });
      audio.boom(size, 120);
      S.shake = Math.max(S.shake, 0.7);
    }
    camera.position.set(58, G.center.y + 4 + c.out * 5, G.exit - 118);
    camera.up.set(0, 1, 0);
    camera.lookAt(P.pos);
    const sh = S.shake * S.shake;
    camera.rotateX(Math.sin(c.t * 50) * 0.01 * sh);
    camera.rotateY(Math.sin(c.t * 43 + 1) * 0.01 * sh);
    // Long lens: hold her size as she goes.
    setFov(clamp((Math.atan(34 / camera.position.distanceTo(P.pos)) * 360) / Math.PI, 13, 60), dt, !was);
    if (c.out > 2.7) S.ev.through = true;
    return true;
  }

  // -------------------------------------------------------------- frame

  function stepScript(dt) {
    if (!script) return;
    for (let i = 0; i < 6; i++) {
      if (typeof wait === 'number') {
        wait -= dt;
        dt = 0;
        if (wait > 0) return;
      } else if (!wait()) return;
      const r = script.next();
      if (r.done) {
        script = null;
        finish();
        return;
      }
      wait = r.value;
    }
  }

  function finish() {
    S.over = true;
    S.won = true;
    S.endT = 0;
    if (!S.cine) hud.banner('SORTIE COMPLETE', 'cyan', 2.6);
    S.invuln = 99;
  }

  function result() {
    const acc = S.fired ? S.hits / S.fired : 0;
    const bonus = Math.round(acc * 2000) + (S.hurt === 0 ? 1500 : 0) + S.lives * 500;
    const rating = 100 - S.hurt * 0.16 - S.deaths * 22 + acc * 30;
    return {
      index: S.sortie, won: !!S.won, score: S.score + (S.won ? bonus : 0), base: S.score, bonus: S.won ? bonus : 0, accuracy: acc, kills: S.kills, time: S.t, hurt: Math.round(S.hurt), deaths: S.deaths,
      medal: rating >= 104 ? 'ACE' : rating >= 82 ? 'GOLD' : rating >= 55 ? 'SILVER' : 'BRONZE', flags: { ...S.flags },
    };
  }

  function autopilot(input) {
    // Used by soak tests: chases the current target and fires.
    const e = S.target || alive((x) => x.kind !== 'debris').sort((a, b) => dist(a.pos) - dist(b.pos))[0];
    const o = { x: 0, y: 0, fire: false, boost: false, roll: 0, pause: false, source: 'touch' };
    let runIn = false;
    if (e?.kind === 'doors') {
      // The doors only take fire from the yard side: open the range there, then turn in.
      const d = P.pos.z - e.pos.z;
      if (d < 200) S.apart = true;
      else if (d > 560) S.apart = false;
      runIn = !!S.apart;
    }
    if (e) {
      if (runIn) _a.set(0, e.pos.y + 130, e.pos.z + 800).sub(P.pos);
      else leadPoint(e, _a).sub(P.pos);
      const d = _a.length();
      _a.normalize();
      const x = _a.dot(P.right);
      const y = _a.dot(P.up);
      const z = _a.dot(P.fwd);
      o.x = clamp(z < 0 ? Math.sign(x || 1) : x * 4.5, -1, 1);
      o.y = clamp(y * 4.5, -1, 1);
      if (!free()) {
        o.x = clamp(x * 1.75, -1, 1);
        o.y = clamp(y * 2, -1, 1);
      }
      o.fire = z > 0.95 && d < 880 && !runIn;
      if (d < 130 && z > 0.8 && free()) o.y = 1;
      if (env.heightAt && P.agl < 60) o.y = Math.max(o.y, 0.5);
      if (env.flak && P.agl > env.flak.quiet + 60) o.y = Math.min(o.y, -0.3);
    } else if (!free()) {
      o.x = clamp(-P.u / 20, -1, 1);
      o.y = clamp(-P.v / 20, -1, 1);
    }
    if (env.chamber && free()) {
      const c = _a.copy(env.chamber.center).sub(P.pos);
      const r = c.length();
      if (r < 190) S.apart = true;
      else if (r > 360) S.apart = false;
      if (S.apart) {
        c.multiplyScalar(-1 / r);
        o.x = clamp(c.dot(P.fwd) < 0 ? Math.sign(c.dot(P.right) || 1) : c.dot(P.right) * 4, -1, 1);
        o.y = clamp(c.dot(P.up) * 3, -1, 1);
        o.fire = false;
      }
    }
    for (const b of S.ebolts) if (b.p.distanceTo(P.pos) < 46 && Math.random() < 0.2) o.roll = 2;
    return Object.assign(input, o);
  }

  function update(dt, input) {
    if (!S.active) return;
    if (S.autopilot) autopilot(input);
    S.t += dt;
    flameTime.value = S.t;
    S.warn = null;
    S.shake = Math.max(0, S.shake - dt * 1.7);
    if (rolling()) S.shake = 0;
    S.invuln = Math.max(0, S.invuln - dt);
    if (regen > 0) regen -= dt;
    else if (S.shield < 100 && !S.over) S.shield = Math.min(100, S.shield + dt * 13);

    fx.beginFrame();
    if (!(S.over && !S.won)) {
      stepScript(dt);
      if (!S.active) return;
    }
    if (!S.cine && !(S.over && !S.won)) stepPlayer(dt, S.over ? { x: 0, y: 0.05, fire: false, boost: true, roll: 0, source: 'keys' } : input);
    P.fireCd -= dt;
    if (input.fire && P.fireCd <= 0 && !S.over && !S.cine && !rolling()) {
      P.fireCd = 0.088;
      fire(input);
    }
    for (const e of [...S.enemies]) stepEnemy(e, dt);
    S.enemies = S.enemies.filter((e) => !e.dead);
    pickTarget();
    stepBolts(dt);
    stepFlak(dt);
    stepSetPieces(dt);
    if (S.warnArena) S.warn = 'RETURN TO COMBAT ZONE';
    placeCamera(dt);
    env.update(dt, S.t, P.s);
    if (!S.cine) fx.motes(camera.position, P.vel, 0.55 + P.boost * 1.1);
    R.focusLights(P.pos);
    R.tick(dt);
    fx.update(dt);
    if (S.over) {
      S.endT += dt;
      if (S.endT > (S.won ? (S.cine ? 0.6 : 2.8) : 3)) {
        const r = result();
        S.active = false;
        audio.silence();
        (S.won ? onComplete : onFail)?.(r);
      }
    }
  }

  return {
    S, P, load, update, unload, leadPoint, hitPos,
    get env() { return env; },
    rolling,
    get sortie() { return SORTIES[S.sortie]; },
    dodge: (d = 1) => {
      P.charges = Math.max(1, P.charges);
      if (P.rollT >= ROLL_TIME) P.rollT = -1;
      return dodge(d);
    },
    fireNow() {
      if (!S.active || S.over || S.cine) return false;
      fire({ source: 'touch' });
      P.fireCd = 0.088;
      return true;
    },
    setAltitude(y) {
      if (!S.active) return;
      if (free()) P.pos.y = (env.heightAt ? env.heightAt(P.pos.x, P.pos.z) : 0) + y;
      else P.v = clamp(y, env.bounds.v0 ?? -env.bounds.r, env.bounds.v1 ?? env.bounds.r);
      P.agl = y;
      P.pitch = 0;
      P.pr = 0;
      if (!free()) env.path.at(P.s, P.u, P.v, P.pos);
      placeCamera(0.016, true);
      for (const t of trails) t.rb.clear();
    },
    rollCharge: () => (P.charges + P.recharge) / ROLL_CHARGES,
    ROLL_CHARGES,
  };
}
