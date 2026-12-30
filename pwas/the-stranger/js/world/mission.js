// Misión San Judas: a box canyon, a courtyard, and a roofless nave with six men in it.
import * as THREE from 'three';
import { Site, P, sign, rocks, plants, cactus, agave, terrain, mesa, shaft, clamp, lerp, smooth, mulberry, fbm, vnoise, xf, roughen } from './kit.js';
import { plate } from '../engine/geo.js';
import { M } from '../models/materials.js';
import { disposeLevel } from './town.js';

const half = (z) => 22 + 4 * Math.sin(z / 13) + (fbm(z / 11, 4, 3, 6) - 0.5) * 9 - 11 * smooth(26, 44, z) + 8 * smooth(6, -8, z);

export function groundHeight(x, z) {
  const w = half(z);
  const out = Math.max(Math.abs(x) - w, -40 - z);
  const flat = (fbm(x / 8, z / 8, 3, 9) - 0.5) * 0.14 * smooth(0, 6, Math.abs(x) + Math.max(0, z - 20));
  if (out <= -3) return flat;
  const n = fbm(x / 13 + 7, z / 13, 4, 3);
  // cliffs in three benches
  const o = out + (n - 0.5) * 7;
  const cliff = 9 * smooth(0, 2.6, o) + 8 * smooth(6, 8.4, o) + 9 * smooth(13, 17, o) + 5 * smooth(20, 60, o);
  return flat + cliff * (0.75 + n * 0.55) * smooth(100, 66, z) + smooth(-3, 1, out) * 0.7 * n;
}

export function createMission(R, fx, q) {
  const root = new THREE.Group();
  const s = new Site();
  s.ao = (x, y) => 0.62 + 0.38 * smooth(0, 1.3, y);
  const T = 0xfff0dc;

  /** A wall that time has been at: the top follows a broken profile. */
  function ruin(axis, at, a0, a1, h, { t = 0.7, seed = 1, jag = 0.35, top = null, key = 'adobe', y0 = 0 } = {}) {
    const L = a1 - a0;
    const n = Math.max(2, Math.round(L / 0.45));
    const g = new THREE.BoxGeometry(L, 1, t, n, Math.max(2, Math.round(h / 0.6)), 2);
    const p = g.attributes.position;
    let lo = 1e9;
    for (let i = 0; i < p.count; i++) {
      const u = (p.getX(i) / L + 0.5);
      const w = a0 + u * L;
      const e = (Math.round(vnoise(w * 0.32 + seed * 7, seed, seed) * 6) / 6 - 0.5) * 1.7 * jag + (vnoise(w * 1.1 + seed, seed * 3, seed) - 0.5) * jag * 0.45;
      const H = Math.max(0.35, (top ? top(u) : h) * (1 + e));
      if (Math.abs(p.getY(i) - 0.5) < 0.01) lo = Math.min(lo, H);
      p.setY(i, y0 + (p.getY(i) + 0.5) * H);
      p.setX(i, w);
    }
    roughen(g, 0.05, seed);
    if (axis === 'x') g.applyMatrix4(new THREE.Matrix4().set(0, 0, -1, at, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
    else g.translate(0, 0, at);
    s.put(key, g, { color: T });
    if (axis === 'x') s.solid(at - t / 2, at + t / 2, a0, a1, y0, y0 + lo * 0.92);
    else s.solid(a0, a1, at - t / 2, at + t / 2, y0, y0 + lo * 0.92);
  }
  const arch = (w, h, r) => {
    const o = [[-w / 2, h], [-w / 2, 0]];
    for (let i = 0; i <= 14; i++) { const a = Math.PI - (i / 14) * Math.PI; o.push([Math.cos(a) * r, Math.sin(a) * r * 0.92]); }
    o.push([w / 2, 0], [w / 2, h]);
    return plate(o, 0.75, 0);
  };
  const column = (x, z, h, seed, broken = true) => {
    const g = new THREE.CylinderGeometry(0.34, 0.38, h, 18, 6);
    const p = g.attributes.position;
    if (broken) for (let i = 0; i < p.count; i++) if (p.getY(i) > h / 2 - 0.05) p.setY(i, h / 2 + (vnoise(p.getX(i) * 4 + seed, p.getZ(i) * 4, seed) - 0.6) * 0.5);
    roughen(g, 0.02, seed);
    s.put('stone', g, { m: xf(x, h / 2 + 0.2, z), color: 0xf0e2cc });
    s.block('stone', x - 0.52, x + 0.52, 0, 0.24, z - 0.52, z + 0.52, { color: 0xe4d6c0 });
    s.solid(x - 0.40, x + 0.40, z - 0.40, z + 0.40, 0, h + 0.1);
  };

  // ------------------------------------------------ the courtyard: z 24 .. 0
  ruin('z', 24, -17, -9.5, 1.5, { seed: 2, jag: 0.45 });
  ruin('z', 24, -6.2, -2.6, 1.15, { seed: 3, jag: 0.25 });
  ruin('z', 24, 2.6, 7.4, 1.1, { seed: 4, jag: 0.25 });
  ruin('z', 24, 10.4, 17, 1.7, { seed: 5, jag: 0.5 });
  for (const x of [-2.2, 2.2]) { s.block('stone', x - 0.45, x + 0.45, 0, 3.3, 23.5, 24.5, { color: 0xf0e2cc, solid: true, sy: 4, rough: 0.03 }); s.block('stone', x - 0.58, x + 0.58, 3.3, 3.52, 23.4, 24.6, { color: 0xe0d0b8 }); }
  s.beam([-2.6, 3.8, 24], [2.6, 3.8, 24], 0.24, { color: 0x8a745c });
  const board = sign('SAN JUDAS', 2.6, 0.55, { bg: '#5e4a34', seed: 61, size: 0.6 });
  board.position.set(0, 3.36, 24.04);
  board.rotation.z = -0.07;
  root.add(board);
  ruin('x', -17, 3, 24, 2.3, { seed: 7, jag: 0.55 });
  ruin('x', 17, 3, 24, 2.3, { seed: 8, jag: 0.55 });
  // west arcade: a walkway with half its arches down
  for (let i = 0; i < 5; i++) {
    const z = 19.6 - i * 3.6;
    s.block('stone', -12.75, -12.0, 0, 2.55, z - 0.38, z + 0.38, { color: 0xf0e2cc, solid: true, sy: 3, rough: 0.03, seed: i });
    if (i < 4 && i !== 1) s.put('adobe', arch(3.6, 1.95, 1.42), { m: xf(-12.38, 2.5, z - 1.8, 0, Math.PI / 2, 0), color: T });
  }
  for (const z of [17.8, 10.6, 7.0]) s.put('roof', new THREE.BoxGeometry(5.0, 0.13, 3.7), { m: xf(-14.7, 4.75, z, 0, 0, 0.13), color: 0xffffff });
  for (let z = 6; z < 20; z += 1.5) if (Math.abs(z - 14) > 1.6) s.beam([-17, 4.3, z], [-12.2, 4.85, z], 0.13, { color: 0x7a6248 });
  // the fountain, dry
  s.put('stone', new THREE.CylinderGeometry(2.0, 2.12, 0.72, 34, 1, true), { m: xf(0, 0.36, 12.4), color: 0xf4e8d4 });
  s.put('stone', new THREE.CylinderGeometry(1.66, 1.66, 0.7, 34, 1, true).scale(-1, 1, 1), { m: xf(0, 0.37, 12.4), color: 0xb0a08a });
  s.put('stone', new THREE.RingGeometry(1.62, 2.10, 34).rotateX(-Math.PI / 2), { m: xf(0, 0.73, 12.4), color: 0xffffff });
  s.put('sand' in M ? 'sand' : 'plain', new THREE.CircleGeometry(1.7, 30).rotateX(-Math.PI / 2), { m: xf(0, 0.22, 12.4), color: 0xa88462 });
  s.put('stone', new THREE.CylinderGeometry(0.22, 0.32, 1.5, 14), { m: xf(0, 0.75, 12.4), color: 0xf0e2cc });
  s.put('stone', new THREE.CylinderGeometry(0.72, 0.25, 0.26, 22), { m: xf(0, 1.6, 12.4), color: 0xf0e2cc });
  s.solid(-1.9, 1.9, 10.6, 14.2, 0, 0.75);
  s.solid(-0.35, 0.35, 12.0, 12.8, 0, 1.7);
  // what the gang dragged in
  P.wagon(s, 8.2, 16.6, 1.25, {});
  P.crate(s, -6.4, 17.4, 1.0, { rot: 0.12 });
  P.crate(s, -5.3, 17.7, 0.85, { rot: -0.2 });
  P.crate(s, -6.0, 17.5, 0.65, { rot: 0.5, y: 1.0, solid: false });
  P.crate(s, 6.6, 7.6, 1.05, { rot: 0.1 });
  P.barrel(s, 7.7, 7.9);
  P.barrel(s, 7.3, 6.9);
  P.sack(s, 5.7, 7.9, 0, 0.6);
  ruin('z', 6.4, -9.4, -5.2, 1.05, { seed: 21, jag: 0.2, key: 'stone', t: 0.6 });
  s.block('stone', 11.4, 12.6, 0, 0.95, 9.0, 11.4, { color: 0xe8dac4, solid: true, sx: 2, sy: 2, sz: 3, rough: 0.07, seed: 5 });
  // camp fire and bedrolls under the arcade
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; s.put('stone', new THREE.IcosahedronGeometry(0.13, 1), { m: xf(12.8 + Math.cos(a) * 0.45, 0.05, 15.8 + Math.sin(a) * 0.45, i, i * 2, 0), color: 0x9a8a78 }); }
  for (let i = 0; i < 5; i++) s.beam([12.8 + Math.cos(i * 1.3) * 0.35, 0.05, 15.8 + Math.sin(i * 1.3) * 0.35], [12.8, 0.28, 15.8], 0.06, { color: 0x3a2a1e });
  for (const [x, z, c] of [[14.6, 14.2, 0x7a4a3a], [14.8, 17.6, 0x5a6470]]) s.put('cloth', new THREE.CapsuleGeometry(0.28, 1.3, 4, 12).rotateX(Math.PI / 2), { m: xf(x, 0.10, z, 0, 0.1, 0, 1, 0.45, 1), color: c });

  // ------------------------------------------------ the church front: z = 0, bell gable above
  const F = 0;
  ruin('z', F, -9.2, -1.7, 6.6, { t: 0.9, seed: 31, jag: 0.10, top: (u) => lerp(4.4, 7.6, smooth(0.1, 0.95, u)) });
  ruin('z', F, 1.7, 9.2, 6.6, { t: 0.9, seed: 32, jag: 0.14, top: (u) => lerp(7.4, 3.6, smooth(0.05, 0.75, u)) });
  s.put('adobe', arch(3.4, 4.4, 1.68).scale(1, 1, 1.2), { m: xf(0, 3.1, F), color: T });
  for (const x of [-1, 1]) s.block('adobe', x > 0 ? 1.25 : -2.0, x > 0 ? 2.0 : -1.25, 7.3, 9.4, -0.42, 0.42, { color: T, sy: 3, rough: 0.04, seed: 2 });
  s.put('adobe', arch(4.0, 1.7, 1.24).scale(1, 1, 1.1), { m: xf(0, 9.1, F), color: T });
  s.beam([0, 10.7, 0], [0, 12.3, 0], 0.13, { color: 0x7a6248 });
  s.beam([-0.45, 11.7, 0], [0.45, 11.7, 0], 0.11, { color: 0x7a6248 });
  s.block('stone', -2.6, 2.6, 0, 0.14, 0.4, 2.0, { color: 0xe4d6c0 });
  s.floor(-2.6, 2.6, -0.4, 2.0, 0.14);
  // ledge for the man with the rifle
  s.block('planks', 3.2, 8.2, 3.0, 3.12, -2.4, -0.4, { color: 0x9a7c5c });
  for (const x of [3.4, 8.0]) s.beam([x, 0, -2.2], [x, 3.0, -2.2], 0.16, { color: 0x8a6c4c });

  // ------------------------------------------------ the nave: z 0 .. -30, roof long gone
  const sides = (x, seed) => {
    const W = [[-6.2, -4.4], [-13.4, -11.6], [-20.6, -18.8]];
    let z = -30;
    for (const [a, b] of [...W].reverse()) { ruin('x', x, z, a, 5.2, { t: 0.8, seed: seed + z, jag: 0.16 }); ruin('x', x, a, b, 1.5, { t: 0.8, seed: seed + z + 1, jag: 0.06 }); z = b; }
    ruin('x', x, z, 0, 5.2, { t: 0.8, seed: seed + 40, jag: 0.16 });
  };
  sides(-9.2, 3);
  sides(9.2, 11);
  ruin('z', -30, -9.2, 9.2, 6.5, { t: 0.9, seed: 51, jag: 0.10, top: (u) => 5.0 + 2.6 * Math.exp(-(((u - 0.5) * 5) ** 2)) });
  [[-4.7, -7.6, 4.6], [4.7, -7.6, 1.5], [-4.7, -13.2, 1.4], [4.7, -13.2, 4.8], [-4.7, -18.8, 4.9], [4.7, -18.8, 2.4]].forEach(([x, z, h], i) => column(x, z, h, i + 2));
  // fallen column drums
  for (const [x, z, r] of [[3.0, -10.4, 0.5], [2.0, -9.8, 0.9], [-2.6, -15.8, -0.3]]) { s.put('stone', roughen(new THREE.CylinderGeometry(0.36, 0.36, 1.25, 16, 3).rotateZ(Math.PI / 2), 0.03, x), { m: xf(x, 0.34, z, 0, r, 0), color: 0xe8dac4 }); s.solid(x - 0.65, x + 0.65, z - 0.5, z + 0.5, 0, 0.7); }
  // flagged floor, broken
  const r = mulberry(8);
  for (let x = -8.4; x < 8.4; x += 1.4) for (let z = -29; z < -0.6; z += 1.4) if (r() > 0.13) s.put('flag', new THREE.BoxGeometry(1.35, 0.1, 1.35), { m: xf(x + 0.7, -0.028 + r() * 0.03, z + 0.7, (r() - 0.5) * 0.02, 0, (r() - 0.5) * 0.02), color: new THREE.Color().setHSL(0.08, 0.16, 0.62 + r() * 0.2).getHex(), ao: () => 1 });
  // pews, some thrown up as barricades
  const pew = (x, z, rot, tip = 0) => { const m = xf(x, tip ? 0.34 : 0, z, tip, rot, 0); const put = (g, mm) => s.put('planks', g, { m: m.clone().multiply(mm), color: 0x7a5a3c, lay: true }); put(new THREE.BoxGeometry(2.4, 0.06, 0.42), xf(0, 0.46, 0)); put(new THREE.BoxGeometry(2.4, 0.5, 0.05), xf(0, 0.78, -0.22, -0.12, 0, 0)); for (const k of [-1.15, 0, 1.15]) put(new THREE.BoxGeometry(0.06, 0.95, 0.44), xf(k, 0.475, 0)); const c = Math.abs(Math.cos(rot)); const n = Math.abs(Math.sin(rot)); s.solid(x - 1.2 * c - 0.25 * n, x + 1.2 * c + 0.25 * n, z - 0.25 * c - 1.2 * n, z + 0.25 * c + 1.2 * n, 0, 0.95, { wood: true }); };
  pew(-2.2, -6.6, 0.1);
  pew(-6.9, -10.2, 0.05);
  pew(0.8, -14.0, -0.08);
  pew(6.9, -10.6, 0.1);
  pew(-6.8, -16.4, -0.1);
  pew(3.0, -18.2, 0.06);
  // sanctuary
  s.block('stone', -7.4, 7.4, 0, 0.32, -29.4, -23.4, { color: 0xe4d6c0 });
  s.floor(-7.4, 7.4, -29.6, -23.4, 0.32);
  s.block('stone', -7.4, 7.4, 0, 0.16, -23.4, -22.9, { color: 0xe4d6c0 });
  s.floor(-7.4, 7.4, -23.4, -22.9, 0.16);
  s.block('stone', -1.5, 1.5, 0.32, 1.35, -26.6, -25.6, { color: 0xf4e8d4, solid: true, sx: 3, sy: 2, rough: 0.03 });
  s.block('stone', -1.75, 1.75, 1.35, 1.5, -26.75, -25.45, { color: 0xffffff });
  P.crate(s, 4.9, -25.4, 0.9, { y: 0.32, rot: 0.2 });
  P.crate(s, 5.8, -26.0, 0.8, { y: 0.32, rot: -0.1 });
  P.barrel(s, -5.0, -25.6, { y: 0.32 });
  P.cross(s, 0, -29.1, { h: 3.4, y: 0.5 });
  // strongbox
  s.block('planks', -0.42, 0.42, 0.32, 0.74, -28.3, -27.8, { color: 0x5a3c26, solid: true, lay: true, wood: true });
  for (const x of [-0.3, 0.3]) s.block('metal', x - 0.03, x + 0.03, 0.32, 0.76, -28.32, -27.78, { color: 0x3a332d, uv: false });
  // rafters that did not fall all the way
  s.beam([-9, 5.0, -10], [2.5, 0.2, -11.6], 0.24, { color: 0x6a5440 });
  s.beam([-9, 5.1, -16], [9, 5.0, -16.4], 0.24, { color: 0x6a5440 });
  s.beam([-9, 5.2, -21.4], [9, 5.2, -21], 0.24, { color: 0x6a5440 });

  // ------------------------------------------------ canyon dressing
  const c = mulberry(31);
  P.tree(s, -8.6, 31.5, { h: 5.2, seed: 12 });
  P.tree(s, 14.2, 28, { h: 4.4, seed: 15 });
  for (let i = 0; i < 9; i++) { const z = 28 + c() * 30; const x = (c() < 0.5 ? -1 : 1) * (half(z) - 3.0 - c() * 3); cactus(s, x, z, groundHeight(x, z), 2.4 + c() * 2, 40 + i); }
  for (let i = 0; i < 16; i++) { const z = 3 + c() * 56; const x = (c() < 0.5 ? -1 : 1) * (half(z) - 1.6 - c() * 2.4); if (Math.abs(x) > 18 || z > 26) agave(s, x, z, groundHeight(x, z) - 0.04, 0.5 + c() * 0.4, i); }
  // skulls on the gate posts say what the sign does not
  P.cross(s, -4.6, 27.2, { h: 1.3, rot: 0.2, tilt: 0.1 });
  P.cross(s, -5.9, 27.9, { h: 1.1, rot: -0.1, tilt: -0.12 });
  P.cross(s, 5.0, 27.6, { h: 1.2, rot: 0.1, tilt: 0.05 });
  // approach cover
  const big = [[-3.8, 37.5, 1.5], [4.6, 33.2, 1.3], [-6.8, 30.2, 1.1], [7.6, 39.6, 1.7]];
  for (const [x, z, k] of big) s.solid(x - k * 0.78, x + k * 0.78, z - k * 0.72, z + k * 0.72, 0, k * 0.8);

  s.build(root);
  terrain(root, {
    x0: -75, x1: 75, z0: -88, z1: 100, step: q.foliage > 0.9 ? 1.25 : 1.7, height: groundHeight,
    road: (x, z) => smooth(5, 2.2, Math.abs(x) + (fbm(x / 4, z / 4, 2, 4) - 0.5) * 3) * smooth(0, 6, z),
    rock: (x, z, ny) => smooth(0.90, 0.72, ny),
  });
  const rk = big.map(([x, z, k]) => ({ x, z, s: k, sy: 1.25 }));
  for (let i = 0; i < 150; i++) {
    const z = -40 + c() * 105;
    const e = half(z);
    const x = (c() < 0.5 ? -1 : 1) * (e - 4.2 + c() * 3.2);
    rk.push({ x, z, s: 0.3 + c() ** 3 * 2.6 });
  }
  for (let i = 0; i < 60; i++) rk.push({ x: (c() - 0.5) * 30, z: 26 + c() * 34, s: 0.08 + c() * 0.16 });
  rocks(root, rk, groundHeight);
  const pl = [];
  for (let i = 0; i < 520 * q.foliage; i++) {
    const z = -36 + c() * 100;
    const x = (c() < 0.5 ? -1 : 1) * (half(z) * (0.35 + c() * 0.62));
    if (s.solids.some((b) => x > b.x0 - 0.2 && x < b.x1 + 0.2 && z > b.z0 - 0.2 && z < b.z1 + 0.2) || (Math.abs(x) < 9 && z < 0.5) || (Math.abs(x) < 3 && z > 3)) continue;
    const k = c() < 0.35 ? 0 : c() < 0.3 ? 1 : c() < 0.6 ? 2 : 3;
    pl.push({ x, z, k, s: 0.28 + c() * 0.6 });
  }
  plants(root, pl, groundHeight, q.foliage > 0.5);
  mesa(root, -110, 210, 60, 60, 3);
  mesa(root, 90, 260, 80, 80, 5);
  mesa(root, 0, -170, 70, 74, 8);

  // ------------------------------------------------ lamp-oil barrels: hinted at the cantina, stacked by the chapel wall
  const barrels = [];
  for (const [x, z] of [[10.9, 1.6], [11.5, 2.3], [-3.2, 1.4], [6.9, -14.6]]) {
    const site = new Site();
    P.barrel(site, 0, 0, { oil: true, solid: false });
    const g = new THREE.Group();
    site.build(g);
    g.position.set(x, 0, z);
    root.add(g);
    const solid = s.solid(x - 0.29, x + 0.29, z - 0.29, z + 0.29, 0, 0.9, { wood: true });
    barrels.push({ g, x, z, solid, live: true });
  }

  const shafts = [];
  function placeShafts() {
    const zAx = R.lightDir.clone().negate().normalize();
    const xAx = new THREE.Vector3(0, 1, 0).cross(zAx).normalize();
    const yAx = zAx.clone().cross(xAx);
    for (const z of [-5.3, -12.5, -19.7]) shafts.push(shaft(root, 1.4, 3.0, 13, new THREE.Matrix4().makeBasis(xAx, yAx, zAx).setPosition(9.2, 3.0, z), 0.16));
  }
  const lamps = [new THREE.PointLight(0xff8a3a, 10, 9, 1.8), new THREE.PointLight(0xff9a50, 0, 5, 2)];
  lamps[0].position.set(12.8, 0.5, 15.8);
  for (const l of lamps) root.add(l);
  R.scene.add(root);
  let fireT = 0;
  const level = {
    name: 'mission', root, solids: s.solids, floors: s.floors, ground: groundHeight, barrels, lamps, shafts, placeShafts,
    bounds: { x0: -16.2, x1: 16.2, z0: -29.4, z1: 52 },
    // where men stand, and what they hide behind
    posts: {
      yard: [
        { kind: 'banditB', x: 5.9, z: 15.4, cover: [[7.6, 14.9], [6.6, 6.3], [2.6, 10.0]] },
        { kind: 'banditA', x: -6.0, z: 12.6, cover: [[-6.0, 16.0], [-7.2, 5.4], [-2.6, 11.4]] },
        { kind: 'banditC', x: 5.4, z: -1.3, y: 3.12, hold: true, cover: [[5.4, -1.3]] },
      ],
      nave: [
        { kind: 'banditB', x: -2.2, z: -8.0, cover: [[-2.2, -7.6], [-4.7, -14.4], [-6.8, -17.4]] },
        { kind: 'shotgunner', x: 3.2, z: -15.4, cover: [[0.8, -15.0], [4.7, -14.6], [3.0, -19.2]] },
        { kind: 'banditA', boss: true, x: 0, z: -24.4, cover: [[0, -27.2], [4.9, -26.6], [-4.7, -20.2]] },
      ],
    },
    start: { x: 0, z: 48, yaw: Math.PI },
    update(dt, t) {
      lamps[0].intensity = 9 + Math.sin(t * 13) * 1.6 + Math.sin(t * 8.1) * 1.8;
      fireT += dt;
      if (fireT > 0.16) {
        fireT = 0;
        const x = 12.8 + (Math.random() - 0.5) * 0.3;
        const z = 15.8 + (Math.random() - 0.5) * 0.3;
        fx.puff({ x, y: 0.22, z, vy: 1.1 + Math.random() * 0.5, s0: 0.11, s1: 0.03, r: 4.2, g: 1.5, b: 0.3, a: 0.55, life: 0.4, kind: 2, fadeIn: 0 });
        if (Math.random() < 0.4) fx.puff({ x, y: 0.7, z, vx: 0.3, vy: 0.9, vz: 0.1, s0: 0.12, s1: 0.9, r: 0.35, g: 0.30, b: 0.26, a: 0.16, life: 3.4, drag: 0.2 });
      }
    },
    dispose() { disposeLevel(R, root); },
  };
  return level;
}
void clamp;
