// The table everything sits on: one hero, one horse, one level at a time, and a scene that knows what happens in it.
import * as THREE from 'three';
import settings, { setSetting, onSetting } from '../settings.js';
import { audio } from '../audio.js';
import { createDirector } from './director.js';
import { Player } from './player.js';
import { rayWorld, rayPerson, groundAt } from './physics.js';
import { Person, FACES, faceName, faceMeshes } from '../models/people.js';
import { createHorse } from '../models/horse.js';
import { createTown } from '../world/town.js';
import { createMission } from '../world/mission.js';
import { createGraveyard } from '../world/graveyard.js';
import { wind as windU } from '../world/kit.js';
import { damp, lerp, angDelta, clamp } from '../engine/noise.js';
import * as assets from '../engine/assets.js';
import { TitleScene, EndingScene } from './scene-title.js';
import { RideScene } from './scene-ride.js';
import { TownScene } from './scene-town.js';
import { MissionScene } from './scene-mission.js';
import { DuelScene } from './scene-duel.js';

const LEVELS = { town: createTown, mission: createMission, graveyard: createGraveyard };
const SCENES = { title: TitleScene, ride: RideScene, town: TownScene, mission: MissionScene, duel: DuelScene, ending: EndingScene };
const FRESH = { step: 'ride', money: 0, ammo: 6, spare: 18, health: 100, flask: 0, plate: false, oil: false, deaths: 0, took: {}, met: {} };
const KEY = 'drifter-western-save';

/** Somebody with somewhere to stand and something to say. */
export class Townsperson {
  constructor(G, kind, x, z, yaw, stance = 'idle') {
    this.G = G;
    const F = G.R.quality.foliage;
    this.person = new Person(kind, { q: F > 0.5 ? 0.7 : 0.45, quality: settings.quality, lod: F < 0.5 ? 2 : F < 0.9 && !/vane|cuervo/.test(kind) ? 1 : 0 });
    this.pos = new THREE.Vector3(x, groundAt(G.level, x, z, 0.6), z);
    this.home = this.yaw = yaw;
    this.person.actor.stance = this.stance = stance;
    this.scare = 0;
    this.go = null;
    this.speed = 0;
    this.turns = true;
    this.person.actor.step = () => audio.step(this.pos, this.pos.y > 0.2, kind === 'sheriff', 0.6);
    G.R.scene.add(this.person.root);
  }

  walkTo(x, z, yaw) { this.go = { x, z, yaw }; }
  update(dt) {
    const a = this.person.actor;
    const p = this.G.player.pos;
    const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    this.scare -= dt;
    if (this.go) {
      const dx = this.go.x - this.pos.x;
      const dz = this.go.z - this.pos.z;
      const L = Math.hypot(dx, dz);
      if (L < 0.12) { this.home = this.go.yaw ?? this.yaw; this.go = null; } else {
        this.speed = lerp(this.speed, 1.25, damp(5, dt));
        this.yaw += angDelta(this.yaw, Math.atan2(dx, dz)) * damp(7, dt);
        this.pos.x += (dx / L) * this.speed * dt;
        this.pos.z += (dz / L) * this.speed * dt;
        this.pos.y = lerp(this.pos.y, groundAt(this.G.level, this.pos.x, this.pos.z, this.pos.y), damp(14, dt));
      }
    } else {
      this.speed = lerp(this.speed, 0, damp(9, dt));
      const want = this.turns && this.facing ? Math.atan2(p.x - this.pos.x, p.z - this.pos.z) : this.home;
      this.yaw += angDelta(this.yaw, want) * damp(4, dt);
    }
    a.vz = this.speed < 0.05 ? 0 : this.speed;
    a.stance = this.scare > 0 ? 'cower' : this.go ? 'idle' : this.talking ? (this.stance === 'sit' ? 'sit' : 'talk') : this.stance;
    const look = d < 6 ? clamp(angDelta(this.yaw, Math.atan2(p.x - this.pos.x, p.z - this.pos.z)), -1.05, 1.05) : 0;
    a.headYaw = lerp(a.headYaw, Math.abs(look) > 1.04 ? 0 : look, damp(4, dt));
    this.person.root.position.copy(this.pos);
    this.person.root.rotation.y = this.yaw;
    this.person.update(dt);
  }

  dispose() { this.person.dispose(); }
}

export function createGame(R, sky, fx, input, hud) {
  const G = {
    R, sky, fx, input, hud, settings, audio, time: 0, slow: 1, slowWant: 1, paused: false, held: false, fast: false,
    save: { ...structuredClone(FRESH) }, level: null, scene: null, people: [], horse: null, player: null, spots: [], goal: '', loading: false,
  };
  G.dir = createDirector(G);
  const wv = new THREE.Vector3();
  const V = new THREE.Vector3();

  // ---------------------------------------------------------------- saves: whole chapters only
  G.checkpoint = (step) => { G.save.step = step; G.saved = structuredClone(G.save); try { localStorage.setItem(KEY, JSON.stringify(G.save)); } catch { /* private mode */ } };
  G.canContinue = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.step && s.step !== 'ride' ? s : null; } catch { return null; } };
  G.restore = () => { const d = G.save.deaths; G.save = structuredClone(G.saved || FRESH); G.save.deaths = d; };
  G.newGame = () => { G.save = structuredClone(FRESH); G.saved = null; G.checkpoint('ride'); return G.go('ride'); };
  G.resumeSave = () => { const s = G.canContinue(); G.save = { ...structuredClone(FRESH), ...s }; G.saved = structuredClone(G.save); return G.goStep(s.step); };
  const STEP = { ride: ['ride'], arrive: ['town'], writ: ['town'], mission: ['mission'], nave: ['mission', { nave: true }], return: ['town'], paid: ['town'], duel: ['duel'], ending: ['ending'] };
  G.goStep = (s) => { const [n, o] = STEP[s] || STEP.ride; return G.go(n, o); };

  // ---------------------------------------------------------------- people and the horse
  G.boot = () => {
    G.hero = new Person('stranger', { q: R.quality.foliage > 0.5 ? 1 : 0.7, quality: settings.quality, lod: R.quality.foliage < 0.5 ? 1 : 0, face: settings.face });
    G.hero.fx = fx;
    G.player = new Player(G, G.hero);
    G.horse = createHorse({});
    G.horse.step = () => { const p = G.horse.root.position; const f = G.horse.speed > 3; audio.play(Math.random() < 0.5 ? 'hoof0' : 'hoof1', { pos: p, gain: f ? 0.75 : 0.45, wet: 0.08, vary: 0.12 }); if (f && Math.random() < 0.7) fx.dust(V.copy(p).setX(p.x + (Math.random() - 0.5) * 0.6), 1.1, 2, 0.5); };
    R.scene.add(G.hero.root, G.horse.root);
  };
  /** Swap the Stranger's face wherever he is standing. The last one asked for wins. */
  let facing = 0;
  G.setFace = async (want) => {
    const face = faceName(want);
    const mine = ++facing;
    try {
      await assets.loadMeshes(faceMeshes(face));
      G.hero.readyFace(face);
      await assets.texturesReady();
    } catch (e) {
      console.warn(e.message);
      if (mine === facing) { hud.toast('That face is out of reach. Try again with a signal.'); if (settings.face !== G.hero.face) setSetting('face', G.hero.face); }
      return G.hero.face;
    }
    if (mine === facing) G.hero.setFace(face);
    return G.hero.face;
  };
  G.faces = FACES;
  onSetting((k, v) => { if (k === 'face' && G.hero && v !== G.hero.face) G.facing = G.setFace(v); else if (k === 'face') facing++; });
  G.mount = () => {
    const h = G.horse;
    const p = G.hero;
    p.draw(false);
    G.player.reset();
    h.seat.add(p.root);
    p.root.position.set(0, -0.90, 0);
    p.root.rotation.set(0, 0, 0);
    p.actor.stance = 'ride';
    p.actor.stanceK.ride = 1;
    h.hand = p.hands.L.holder;
    p.fistL(true);
    G.riding = true;
  };
  G.dismount = () => { R.scene.add(G.hero.root); G.hero.actor.stance = 'idle'; G.hero.actor.stanceK.ride = 0; G.horse.hand = null; G.hero.fistL(false); G.riding = false; G.horse.speed = 0; };
  G.spawn = (...a) => { const p = new Townsperson(G, ...a); G.people.push(p); return p; };
  G.clearPeople = () => { for (const p of G.people) p.dispose(); G.people.length = 0; };
  G.targets = () => (G.scene?.gang || []).filter((g) => g.alive);
  G.mercy = () => Math.max(0.5, 1 - G.save.deaths * 0.14) * (settings.quality === 'low' ? 0.92 : 1);

  // ---------------------------------------------------------------- bullets
  G.bullet = (o, d, max, skip) => {
    let best = rayWorld(G.level, o, d, max);
    const lim = () => (best ? best.t : max);
    const B = G.level.BELL;
    if (B) {
      const t = V.subVectors(B, o).dot(d);
      if (t > 0 && t < lim() + 1.2 && V.copy(o).addScaledVector(d, t).distanceTo(B) < 0.95) best = { t, kind: 'bell', p: V.clone(), n: d.clone().negate() };
    }
    for (const g of G.targets()) if (g.person !== skip) { const h = rayPerson(g.person, o, d, lim()); if (h) best = { ...h, kind: 'man', man: g }; }
    for (const n of G.people) { const h = rayPerson(n.person, o, d, lim()); if (h) best = { ...h, kind: 'friend', man: n }; }
    return best;
  };
  G.strike = (h, dir, by) => {
    if (!h) return;
    if (h.kind === 'man') {
      if (by !== 'player') return;
      fx.hit(h.p, dir);
      audio.play('flesh', { pos: h.p, gain: 0.9, ref: 14 });
      const dead = h.man.hurt(h.part, dir);
      hud.hitmark(dead);
      return;
    }
    if (h.kind === 'friend') { h.man.scare = 3; hud.toast(['You missed on purpose. Good.', 'They have enough funerals here.'][Math.floor(Math.random() * 2)]); return; }
    if (h.kind === 'bell') { audio.play('bell', { pos: h.p, gain: 1.6, wet: 0.7, ref: 40, vary: 0 }); audio.play('metal', { pos: h.p, gain: 1, ref: 30 }); fx.impact(h.p, h.n, 'metal'); G.level.ringBell?.(); G.scene.onBell?.(); return; }
    const b = G.level.barrels?.find((x) => x.solid === h.solid);
    if (b) { G.explode(b); return; }
    fx.impact(h.p, h.n, h.kind);
    audio.play(h.kind, { pos: h.p, gain: 0.7 });
    if (h.kind !== 'wood' && Math.random() < 0.4) audio.play(`ric${Math.floor(Math.random() * 3)}`, { pos: h.p, gain: 0.45, wet: 0.5 });
  };
  G.explode = (b) => {
    if (!b.live) return;
    b.live = false;
    b.g.visible = false;
    b.solid.y0 = 90; b.solid.y1 = 91;
    const c = new THREE.Vector3(b.x, 0.5, b.z);
    fx.explode(c);
    audio.play('boom', { pos: c, gain: 1.7, wet: 0.7, ref: 20 });
    const near = (p) => Math.hypot(p.x - c.x, p.z - c.z);
    for (const g of G.targets()) { const d = near(g.pos); if (d < 5) { g.alarm(); const dead = g.hurt('body', V.set(g.pos.x - c.x, 0, g.pos.z - c.z).normalize(), d < 3.4 ? 300 : 80); if (dead) hud.hitmark(true); } }
    const pd = near(G.player.pos);
    if (pd < 4.2) G.player.hurt(Math.round(52 * (1 - pd / 5)), c);
    if (pd < 25) G.player.shake = Math.max(G.player.shake, 1.6 - pd / 18);
    for (const o of G.level.barrels) if (o.live && near(o) < 3.5) G.dir.wait(0.18 + Math.random() * 0.2).then(() => G.explode(o)).catch(() => {});
    G.noise(c);
  };
  G.noise = (p) => { for (const g of G.targets()) if (Math.hypot(g.pos.x - p.x, g.pos.z - p.z) < 34) g.alarm(Math.random() * 0.5); G.scene?.alarm?.(); for (const n of G.people) if (Math.hypot(n.pos.x - p.x, n.pos.z - p.z) < 11 && !n.brave) n.scare = 2.2; };

  // ---------------------------------------------------------------- things you can put a hand on
  G.spot = (o) => { G.spots.push(o); return o; };
  G.near = () => {
    if (!G.player.enabled || !G.player.alive || G.dir.active) return null;
    let best = null;
    let bs = 1e9;
    const p = G.player;
    for (const s of G.spots) {
      if (s.gone || (s.when && !s.when())) continue;
      const pos = s.who ? s.who.pos : s;
      const dx = pos.x - p.pos.x;
      const dz = pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > (s.r || 2)) continue;
      const off = Math.abs(angDelta(p.camYaw, Math.atan2(dx, dz)));
      if (off > 1.5 && d > 0.9) continue;
      const k = d + off * 0.8;
      if (k < bs) { bs = k; best = s; }
    }
    return best;
  };

  // ---------------------------------------------------------------- moving between places
  const nextFrame = () => (G.held ? Promise.resolve() : new Promise((r) => { let done = false; const f = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(f); setTimeout(f, 80); }));
  let levelQuality = null;
  G.level_ = (name, preset) => {
    if (G.level?.name !== name || levelQuality !== R.quality) {
      G.level?.dispose();
      fx.clear();
      G.level = LEVELS[name](R, fx, R.quality);
      levelQuality = R.quality;
      sky.preset = null;
    }
    if (sky.preset !== preset) { sky.set(preset); G.level.placeShafts?.(); }
  };
  let ticket = 0;
  G.go = async (name, opts = {}) => {
    const mine = ++ticket;
    G.loading = true;
    G.dir.cancel();
    G.scene?.exit?.();
    G.scene = null;
    G.clearPeople();
    G.spots.length = 0;
    fx.clear();
    hud.closeMenu();
    hud.creditsStop();
    hud.duel(false);
    hud.men(0, 0);
    hud.prompt(null);
    hud.hint(null);
    hud.goal('');
    hud.play(false);
    input.playing = false;
    input.resetTouch();
    G.slow = G.slowWant = 1;
    Object.assign(R.look, { fade: 0, hurt: 0, slow: 0, sepia: 0, flash: 0, dof: 0, fill: 0 });
    fx.moteK.value = 1;
    G.dismount();
    G.player.reset();
    G.player.noGun = false;
    G.hero.root.visible = G.horse.root.visible = true;
    const S = SCENES[name];
    const card = S.card?.(G) || (name !== 'title' && G.level?.name !== S.level ? ['Agua Mala', ''] : null);
    if (card) hud.card(...card);
    const t0 = performance.now();
    await nextFrame();
    await nextFrame();
    if (mine !== ticket) return;
    G.level_(S.level, typeof S.sky === 'function' ? S.sky(G) : S.sky);
    await assets.texturesReady();
    if (mine !== ticket) return;
    const scene = new S(G, opts);
    G.scene = scene;
    G.sceneName = name;
    scene.enter();
    hud.device();
    if (!G.held) { G.frame(0.016); await nextFrame(); }
    if (card && !G.fast) await new Promise((r) => setTimeout(r, Math.max(0, 1900 - (performance.now() - t0))));
    if (mine !== ticket) return;
    hud.card(null);
    G.loading = false;
    scene.start?.();
  };

  // ---------------------------------------------------------------- pause
  G.pause = () => {
    if (G.paused || G.loading || !G.scene?.pausable) return;
    G.paused = true;
    audio.suspend(true);
    input.resetTouch();
    const menu = () => hud.panel('Paused', G.goal ? `<p>${G.goal}</p>` : '', [
      { label: 'Ride on', go: G.resume }, { label: 'From the last checkpoint', go: () => { G.unpause(); G.restore(); G.goStep(G.save.step); } },
      { label: 'Controls', go: () => hud.controls(menu) }, { label: 'Settings', go: () => hud.settings(menu) }, { label: 'Leave it here', go: () => { G.unpause(); G.go('title'); } },
    ], G.resume);
    menu();
  };
  G.unpause = () => { G.paused = false; hud.closeMenu(); audio.suspend(false); input.flush(); };
  G.resume = () => { G.unpause(); if (input.device === 'kbm' && G.scene?.pausable) input.lock(); };
  input.onLockLost = () => G.pause();
  addEventListener('blur', () => { if (!G.held) G.pause(); });

  G.setGoal = (t) => { G.goal = t; hud.goal(t); };

  // ---------------------------------------------------------------- one frame
  let exhale = 6;
  G.update = (raw) => {
    input.poll(raw);
    if (hud.menuInput()) { if (G.paused) return; } else if (input.hit.pause) { G.pause(); if (G.paused) return; }
    hud.creditsTick(raw);
    if (G.loading || !G.scene) return;
    G.slow = lerp(G.slow, G.slowWant, damp(G.slowWant < G.slow ? 26 : 5, raw));
    const dt = raw * G.slow;
    G.time += dt;
    const t = G.time;
    windU.value = t;
    G.dir.update(dt);
    if (G.loading || !G.scene) return;
    G.scene.update(dt, raw);
    if (G.loading || !G.scene) return;
    // whoever is on stage
    const gust = 0.55 + 0.45 * Math.sin(t * 0.37) * Math.sin(t * 0.61 + 1) + 0.12 * Math.sin(t * 2.7);
    fx.wind.set(0.9 + gust * 0.9, 0, 0.35 + gust * 0.3);
    if (G.hero.root.visible) {
      wv.copy(fx.wind).multiplyScalar(0.5 + gust * 0.35);
      if (G.riding) wv.addScaledVector(V.set(-Math.sin(G.horse.root.rotation.y), 0.06, -Math.cos(G.horse.root.rotation.y)), G.horse.speed * 0.55); else wv.addScaledVector(G.player.vel, -0.45);
      G.hero.update(dt, wv);
      if (G.hero.actor.dead < 0) {
        fx.cigar(G.hero.cigar.tip, dt);
        G.hero.cigar.ember.material.emissiveIntensity = 4.2 + Math.sin(t * 1.3) * 1.6 + Math.sin(t * 7) * 0.4;
        exhale -= dt;
        if (exhale < 0) { exhale = 7 + Math.random() * 5; const g = G.hero.head.group; g.updateWorldMatrix(true, false); fx.exhale(V.set(0.01, -0.075, 0.115).applyMatrix4(g.matrixWorld), wv.set(0.1, -0.1, 1).transformDirection(g.matrixWorld)); }
      }
    }
    for (const p of G.people) p.update(dt);
    if (G.horse.root.visible) G.horse.update(dt);
    G.level.update(dt, t, G.riding ? null : { x: G.player.pos.x, z: G.player.pos.z, vx: G.player.vel.x });
    if (Math.random() < dt * 0.9) fx.haze(R.camera.position, 16);
    sky.update(dt);
    fx.update(dt, t);
    if (!G.dir.apply(raw * G.slow)) G.scene.camera(dt);
    R.look.hurt = Math.max(0, R.look.hurt - raw * 0.9);
    R.look.flash = Math.max(0, R.look.flash - raw * 2.5);
    R.look.slow = lerp(R.look.slow, G.slowWant < 0.9 ? 0.8 : 0, damp(9, raw));
    G.scene.lights ? G.scene.lights() : G.focus(G.player.pos);
    R.camera.updateMatrixWorld();
    audio.listen(R.camera);

    // the flat things
    const S = G.save;
    const live = !G.dir.active && G.scene.play;
    const spot = live ? G.near() : null;
    hud.prompt(spot ? (typeof spot.label === 'function' ? spot.label() : spot.label) : null);
    if (spot && input.hit.use) { input.hit.use = false; spot.act(spot); if (!G.scene) return; } // that may have been the way out
    hud.health(S.health / 100, raw);
    hud.kit(S.plate, S.flask);
    hud.ammo(S.ammo, S.spare, !!G.scene.play && !G.riding && (G.player.combat || G.hero.armed));
    hud.money(S.money, raw);
    const aim = live && G.player.aiming && !G.player.rolling;
    hud.cross(aim, 7 + G.player.spread * 13 + G.player.vel.length() * 2.2, aim && !!G.player.nearest(0.022));
    hud.aiming(input.aimToggle);
    hud.tick(raw);
    R.tick(raw);
  };
  /** Shadows follow a point a little ahead of the lens. */
  G.focus = (p, range) => {
    const cam = R.camera;
    cam.getWorldDirection(V);
    const r = range || R.quality.range;
    wv.copy(p).addScaledVector(V.setY(0).normalize(), r * 0.45);
    R.focusLights(wv, range);
  };
  G.frame = (dt) => { G.update(dt); if (G.level && (G.scene || !G.loading)) R.render(); };
  return G;
}
