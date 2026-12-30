// Agua Mala: the trail in from the south, one street, a plaza, a bell nobody rings.
import * as THREE from 'three';
import { Site, P, sign, poster, rocks, plants, cactus, agave, terrain, mesa, shaft, clamp, lerp, smooth, mulberry, fbm, xf } from './kit.js';
import { loft, tube, plate } from '../engine/geo.js';
import { M } from '../models/materials.js';

export const trailX = (z) => 20 * Math.sin((z - 60) / 78) * smooth(62, 150, z);

export function groundHeight(x, z) {
  const dt = Math.abs(x - trailX(z));
  const onTrail = z > 56 ? smooth(6, 46, dt) : 1;
  const town = Math.max(smooth(24, 60, Math.abs(x)), smooth(-62, -110, z), z > 56 ? 1 : 0);
  const k = Math.min(onTrail, town);
  const roll = (fbm(x / 70 + 3, z / 70 + 8, 4, 5) - 0.42) * 15 * k;
  const small = (fbm(x / 9, z / 9, 3, 9) - 0.5) * (0.10 + 0.8 * k);
  const lift = z > 56 ? (fbm(3, z / 60, 2, 3) - 0.5) * 3.0 * smooth(70, 150, z) : 0;
  return roll + small * smooth(3, 9, Math.min(dt + (z > 56 ? 0 : 20), 20)) + lift;
}

const DARK = 0x2c2018;

export function createTown(R, fx, q) {
  const root = new THREE.Group();
  const s = new Site();
  const under = (x, y, z) => 0.62 + 0.38 * smooth(0, 1.4, y);
  s.ao = under;
  const signs = [];
  const addSign = (m, x, y, z, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; root.add(m); signs.push(m); return m; };

  // ------------------------------------------------ walls with openings. axis 'x': the wall is a plane of constant x.
  function wall(axis, key, at, a0, a1, y0, y1, open = [], { t = 0.22, color = 0xffffff, ao = null, solid = true, lay = false } = {}) {
    const seg = (u0, u1, v0, v1) => {
      if (u1 - u0 < 0.02 || v1 - v0 < 0.02) return;
      const o = { color, ao, solid: solid && v0 < 2.4, lay, sx: 1, sy: key === 'adobe' ? 4 : 1, wood: key === 'planks' };
      if (axis === 'x') s.block(key, at - t / 2, at + t / 2, v0, v1, u0, u1, o);
      else s.block(key, u0, u1, v0, v1, at - t / 2, at + t / 2, o);
    };
    const cuts = [...open].sort((p, r) => p.a - r.a);
    let u = a0;
    for (const c of cuts) {
      seg(u, c.a, y0, y1);
      seg(c.a, c.b, y0, c.y0);
      seg(c.a, c.b, c.y1, y1);
      u = c.b;
    }
    seg(u, a1, y0, y1);
  }

  /** Sash window or doorway trim on a wall facing dir (+1/-1) along axis. */
  function trim(axis, at, c, y0, y1, w, dir, { glass = true, bars = false, shutters = null, sill = true, color = 0x8a6d4c, door = null, cross = true } = {}) {
    const put = (key, du, y, dv, su, sy, sv, col, lay = false, extra = {}) => {
      const [x, z] = axis === 'x' ? [at + dir * dv, c + du] : [c + du, at + dir * dv];
      const [sx, sz] = axis === 'x' ? [sv, su] : [su, sv];
      s.block(key, x - sx / 2, x + sx / 2, y - sy / 2, y + sy / 2, z - sz / 2, z + sz / 2, { color: col, lay, ...extra });
    };
    const h = y1 - y0;
    const ym = (y0 + y1) / 2;
    for (const k of [-1, 1]) put('planks', (k * (w + 0.12)) / 2, ym, 0.06, 0.13, h + 0.24, 0.26, color);
    put('planks', 0, y1 + 0.07, 0.07, w + 0.38, 0.15, 0.30, color, true);
    if (sill) put('planks', 0, y0 - 0.05, 0.10, w + 0.36, 0.10, 0.36, color, true);
    if (glass) {
      put('glass', 0, ym, 0.045, w, h, 0.03, 0xffffff);
      if (cross) { put('planks', 0, ym, 0.06, 0.05, h, 0.05, color); put('planks', 0, ym + h * 0.08, 0.06, w, 0.05, 0.05, color, true); }
    }
    if (bars) for (let i = -2; i <= 2; i++) put('metal', (i * w) / 5.5, ym, 0.06, 0.035, h, 0.035, 0x4a4642);
    if (shutters) for (const k of [-1, 1]) put('planks', k * (w / 2 + 0.12 + w * 0.26), ym, 0.13, w * 0.5, h + 0.06, 0.05, shutters);
    if (door) { put('planks', 0, ym, 0.035, w, h, 0.09, door); for (const f of [0.2, 0.8]) put('planks', 0, y0 + h * f, 0.09, w * 0.94, 0.15, 0.05, 0x6a4c32, true); put('metal', w * 0.36, y0 + h * 0.46, 0.08, 0.05, 0.05, 0.10, 0x8a7a5c); }
  }

  /** Timber porch along a building's street face at x = at, projecting toward dir. */
  function porch(at, z0, z1, dir, { depth = 2.4, y = 0.28, roofY = 3.15, color = 0xa88c68, posts = 4, rail = false, gap = null, roof = 'planks' } = {}) {
    const x1 = at + dir * depth;
    s.block('planks', Math.min(at, x1), Math.max(at, x1), 0, y, z0, z1, { color, ao: null });
    s.floor(Math.min(at, x1) - 0.1, Math.max(at, x1) + 0.1, z0, z1, y);
    s.block('planks', Math.min(x1, x1 + dir * 0.45), Math.max(x1, x1 + dir * 0.45), 0, y * 0.5, z0 + 0.4, z1 - 0.4, { color: 0x8e7454 });
    s.floor(Math.min(x1, x1 + dir * 0.45), Math.max(x1, x1 + dir * 0.45), z0 + 0.4, z1 - 0.4, y * 0.5);
    for (let i = 0; i < posts; i++) {
      const z = lerp(z0 + 0.15, z1 - 0.15, i / (posts - 1));
      s.beam([x1 - dir * 0.12, y, z], [x1 - dir * 0.12, roofY + 0.1, z], 0.15, { key: 'planks', color: 0x97795a });
      s.solid(x1 - dir * 0.12 - 0.1, x1 - dir * 0.12 + 0.1, z - 0.1, z + 0.1, 0, 3, { wood: true });
      for (const k of [-1, 1]) if (i + k >= 0 && i + k < posts) s.beam([x1 - dir * 0.12, roofY - 0.45, z], [x1 - dir * 0.12, roofY + 0.02, z + k * 0.45], 0.08, { key: 'planks', color: 0x8a6c4c });
    }
    s.beam([x1 - dir * 0.12, roofY + 0.08, z0], [x1 - dir * 0.12, roofY + 0.08, z1], 0.18, { key: 'planks', color: 0x8a6c4c });
    // sloping roof
    const g = new THREE.BoxGeometry(depth + 0.6, 0.09, z1 - z0 + 0.5);
    s.put(roof, g, { m: xf(at + (dir * (depth + 0.3)) / 2, roofY + 0.36, (z0 + z1) / 2, 0, 0, -dir * 0.14), color: roof === 'roof' ? 0xffffff : 0x9a8468, lay: true, ao: (x, yy) => (yy < roofY + 0.32 ? 0.8 : 1) });
    if (rail) {
      const segs = gap ? [[z0, gap[0]], [gap[1], z1]] : [[z0, z1]];
      for (const [a, b] of segs) {
        for (const h of [0.45, 0.95]) s.beam([x1 - dir * 0.12, y + h, a + 0.1], [x1 - dir * 0.12, y + h, b - 0.1], 0.07, { key: 'planks', color: 0x9a7c5c });
        s.solid(x1 - dir * 0.12 - 0.06, x1 - dir * 0.12 + 0.06, a, b, 0, 1.25, { wood: true, ghost: true });
      }
    }
  }

  // ------------------------------------------------ the saloon (enterable): x -21..-8.5, z 6..22
  {
    const X = -8.5;
    const B = -21;
    const wood = 0xb79a78;
    const inA = (x, y) => 0.40 + 0.18 * smooth(3.6, 0.6, y);
    const win = [{ a: 8.6, b: 10.5, y0: 1.15, y1: 2.75 }, { a: 13.05, b: 14.95, y0: 0.28, y1: 2.70 }, { a: 17.5, b: 19.4, y0: 1.15, y1: 2.75 }];
    wall('x', 'planks', X, 6, 22, 0, 4.0, win, { color: wood });
    wall('x', 'planks', X - 0.24, 6.1, 21.9, 0.28, 4.0, win, { color: 0x9a7a56, ao: inA, solid: false, t: 0.05 });
    wall('x', 'planks', B, 6, 22, 0, 4.0, [], { color: 0xa88a66, ao: inA });
    for (const z of [6, 22]) wall('z', 'planks', z, B, X, 0, 4.0, [], { color: 0xa88a66, ao: (x, y, zz) => (Math.abs(zz - 14) < 8 ? inA(x, y) : under(x, y)) });
    s.block('planks', B, X, 0, 0.28, 6, 22, { color: 0x8e7050, ao: () => 0.6 });
    s.floor(B, X + 0.2, 6, 22, 0.28);
    s.block('planks', B, X, 3.95, 4.05, 6, 22, { color: 0x7a5e42, ao: () => 0.42 });
    for (let z = 7.5; z < 22; z += 2.2) s.block('planks', B, X, 3.72, 3.95, z, z + 0.18, { color: 0x6a4e36, ao: () => 0.42, lay: true });
    // upper storey with a gallery and a false front
    s.block('planks', B, X, 4.05, 7.2, 6, 22, { color: wood });
    s.block('planks', X - 0.1, X + 0.12, 7.2, 8.7, 5.8, 22.2, { color: wood });
    s.block('planks', X - 0.15, X + 0.42, 8.6, 8.85, 5.7, 22.3, { color: 0x7c5e42, lay: true });
    s.block('planks', X - 0.15, X + 0.30, 7.1, 7.25, 5.7, 22.3, { color: 0x7c5e42, lay: true });
    for (const z of [8.6, 14, 19.4]) trim('x', X + 0.11, z, 4.75, 6.4, 1.15, 1, { shutters: 0x5f6b58 });
    trim('x', X + 0.11, 9.55, 1.15, 2.75, 1.9, 1, { glass: false });
    trim('x', X + 0.11, 18.45, 1.15, 2.75, 1.9, 1, { glass: false });
    trim('x', X + 0.11, 14, 0.28, 2.70, 1.9, 1, { glass: false, sill: false });
    porch(X, 5.8, 22.2, 1, { depth: 2.7, posts: 6, roofY: 3.35, rail: true, gap: [12.2, 15.8] });
    // gallery rail above the porch
    for (let z = 6.2; z <= 22; z += 0.42) s.beam([X + 2.55, 3.95, z], [X + 2.55, 4.72, z], 0.045, { key: 'planks', color: 0xa88c68 });
    s.beam([X + 2.55, 4.74, 6], [X + 2.55, 4.74, 22], 0.09, { key: 'planks', color: 0x8a6c4c });
    addSign(sign('CANTINA  EL  CUERVO', 9.4, 1.15, { bg: '#4a2a1c', seed: 2 }), X + 0.16, 7.94, 14, Math.PI / 2);
    addSign(sign('WHISKEY  ·  BEDS  ·  NO CREDIT', 5.6, 0.42, { bg: '#58432c', size: 0.5, seed: 5 }), X + 2.80, 3.62, 14, Math.PI / 2);
    // bar, back shelf, bottles
    const dim = () => 0.62;
    s.block('planks', -18.4, -17.7, 0.28, 1.32, 8.2, 19.2, { color: 0x7a4c2c, ao: dim, solid: true, lay: true, wood: true });
    s.block('planks', -18.5, -17.5, 1.32, 1.40, 8.0, 19.4, { color: 0x9c6638, ao: () => 0.85, lay: true });
    s.beam([-17.45, 0.52, 8.2], [-17.45, 0.52, 19.2], 0.05, { key: 'metal', color: 0xb98a3e });
    s.block('planks', -20.85, -20.45, 0.28, 1.2, 8.5, 19, { color: 0x6a4228, ao: dim, solid: true, lay: true, wood: true });
    for (const y of [1.55, 2.05, 2.55]) s.block('planks', -20.85, -20.55, y, y + 0.05, 8.5, 19, { color: 0x7a4c2c, ao: dim, lay: true });
    const r = mulberry(4);
    for (const y of [1.60, 2.10, 2.60]) for (let z = 8.8; z < 18.8; z += 0.17 + r() * 0.16) {
      const h = 0.20 + r() * 0.10;
      const rr = 0.030 + r() * 0.012;
      s.put('glass', new THREE.LatheGeometry([[0, 0], [rr, 0], [rr, h * 0.6], [rr * 0.35, h * 0.78], [rr * 0.35, h], [0, h]].map((v) => new THREE.Vector2(...v)), 9), { m: xf(-20.68, y, z), color: 0xffffff, uv: false });
    }
    // glasses and a bottle left on the bar
    for (const [z, k] of [[10.4, 1], [10.6, 0], [15.8, 1], [17.0, 0]]) s.put(k ? 'glass' : 'plain', new THREE.CylinderGeometry(k ? 0.036 : 0.03, 0.03, k ? 0.24 : 0.08, 12), { m: xf(-17.85, 1.40 + (k ? 0.12 : 0.04), z), color: 0xb5a890, uv: false });
    // tables
    for (const [x, z] of [[-13.4, 9.6], [-12.6, 18.6], [-15.4, 17.0]]) {
      s.put('planks', new THREE.CylinderGeometry(0.62, 0.62, 0.05, 28), { m: xf(x, 1.04, z), color: 0x8a5c38, ao: () => 0.85 });
      s.put('planks', new THREE.CylinderGeometry(0.06, 0.09, 0.75, 10), { m: xf(x, 0.66, z), color: 0x6a4228, ao: dim });
      s.put('planks', new THREE.CylinderGeometry(0.30, 0.34, 0.06, 14), { m: xf(x, 0.31, z), color: 0x6a4228, ao: dim });
      s.solid(x - 0.5, x + 0.5, z - 0.5, z + 0.5, 0.28, 1.1, { wood: true });
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + x;
        const m = xf(x + Math.cos(a) * 0.98, 0.28, z + Math.sin(a) * 0.98, 0, -a + Math.PI / 2 + 0.3 * i, 0);
        const put = (g, mm) => s.put('planks', g, { m: m.clone().multiply(mm), color: 0x7a5232, ao: dim });
        put(new THREE.BoxGeometry(0.42, 0.045, 0.42), xf(0, 0.46, 0));
        for (const u of [-1, 1]) for (const v of [-1, 1]) put(new THREE.BoxGeometry(0.045, 0.46, 0.045), xf(u * 0.17, 0.23, v * 0.17));
        for (const u of [-1, 1]) put(new THREE.BoxGeometry(0.04, 0.52, 0.04), xf(u * 0.17, 0.74, 0.19));
        for (const y of [0.72, 0.92]) put(new THREE.BoxGeometry(0.38, 0.08, 0.03), xf(0, y, 0.19));
      }
      s.put('glass', new THREE.CylinderGeometry(0.036, 0.036, 0.24, 10), { m: xf(x + 0.1, 1.18, z - 0.12), uv: false });
    }
    // piano
    s.block('planks', -10.3, -8.9, 0.28, 1.45, 20.9, 21.7, { color: 0x4a2c1a, ao: dim, solid: true, wood: true });
    s.block('plain', -10.15, -9.05, 1.02, 1.06, 20.62, 20.95, { color: 0xcfc4aa, ao: dim });
    // wagon-wheel lamp
    P.wheel(s, xf(-14.5, 3.15, 13.8, Math.PI / 2, 0, 0), 0.62, 0x6a4a30);
    s.beam([-14.5, 3.15, 13.8], [-14.5, 3.9, 13.8], 0.03, { key: 'metal', color: 0x3a332d });
  }
  const batwings = [];
  for (const k of [-1, 1]) {
    const g = new THREE.Group();
    const site = new Site();
    for (let i = 0; i < 9; i++) site.block('planks', -0.02, 0.02, 0.08 + i * 0.105, 0.155 + i * 0.105, 0.06, 0.82, { color: 0x8a5a36, lay: true });
    site.block('planks', -0.03, 0.03, 0, 1.1, 0, 0.08, { color: 0x7a4c2c });
    site.block('planks', -0.03, 0.03, 0, 1.0, 0.80, 0.88, { color: 0x7a4c2c });
    site.build(g);
    g.position.set(-8.5, 0.80, 14 + k * 0.93);
    g.rotation.y = k > 0 ? Math.PI : 0;
    root.add(g);
    batwings.push({ g, base: g.rotation.y, k, a: 0, v: 0 });
  }

  // ------------------------------------------------ undertaker: x -19..-8.5, z -14..-3
  {
    const X = -8.5;
    const c = 0x8f8474;
    s.block('planks', -19, X, 0, 4.4, -14, -3, { color: c, solid: true, wood: true });
    s.block('planks', X - 0.1, X + 0.1, 4.4, 5.7, -14.2, -2.8, { color: c });
    s.block('planks', X - 0.12, X + 0.36, 5.6, 5.8, -14.3, -2.7, { color: 0x5c4a38, lay: true });
    trim('x', X, -9.9, 0.28, 2.5, 1.15, 1, { glass: false, door: 0x3e3630, sill: false });
    trim('x', X, -6.0, 1.05, 2.5, 1.9, 1, {});
    trim('x', X, -12.6, 1.05, 2.5, 1.0, 1, {});
    porch(X, -14, -3, 1, { depth: 2.2, posts: 4, roofY: 3.0 });
    addSign(sign('J. CRANE', 5.6, 1.0, { bg: '#26221e', fg: '#d8cba8', sub: 'UNDERTAKER  —  MEASURED WHILE YOU WAIT', size: 0.46, seed: 8 }), X + 0.14, 5.0, -8.5, Math.PI / 2);
    // his stock
    for (let i = 0; i < 3; i++) P.coffin(s, xf(X + 0.42, 1.26, -4.1 - i * 0.82, 0, Math.PI / 2, 0).multiply(xf(0, 0, 0, -0.16, 0, 0)), [0xb8986a, 0xa98a60, 0xc2a374][i]);
    P.coffin(s, xf(-4.6, 0.80, -8.6, -Math.PI / 2, 0, 0.12), 0xb8986a, false);
    for (const z of [-9.2, -8.0]) { s.beam([-5.1, 0, z], [-4.75, 0.62, z], 0.07); s.beam([-4.1, 0, z], [-4.45, 0.62, z], 0.07); s.beam([-5.15, 0.60, z], [-4.05, 0.60, z], 0.08); }
    s.solid(-5.1, -4.1, -9.6, -7.6, 0, 1.0, { wood: true });
    P.crate(s, -7.0, -1.9, 0.7, { rot: 0.2 });
  }

  // ------------------------------------------------ sheriff: x 8.5..17, z 4..14 (faces -x)
  {
    const X = 8.5;
    s.block('stone', X, 17, 0, 3.7, 4, 14, { color: 0xffffff, solid: true, sy: 3 });
    s.block('stone', X - 0.12, 17.1, 3.7, 4.1, 3.9, 14.1, { color: 0xe8dcc8 });
    trim('x', X, 9, 0.28, 2.45, 1.2, -1, { glass: false, sill: false });
    trim('x', X, 12.2, 1.15, 2.3, 1.1, -1, { bars: true, cross: false });
    s.block('dark', X - 0.05, X + 0.02, 0.28, 2.45, 8.42, 9.58, { uv: false });
    porch(X, 4, 14, -1, { depth: 2.3, posts: 4, roofY: 2.95 });
    addSign(sign('SHERIFF', 3.6, 0.74, { bg: '#5e4a34', seed: 11 }), X - 2.42, 3.28, 9, -Math.PI / 2);
    // notice board
    s.block('planks', X - 0.16, X - 0.08, 1.05, 2.45, 5.0, 7.4, { color: 0x8a6c4c });
    const wanted = poster([['WANTED', 88, 92], ['DEAD OR ALIVE', 142, 34, 'bold Zilla Slab'], ['"EL TUERTO"', 512, 58], ['SIX MEN AT THE MISSION', 562, 30, 'bold Zilla Slab'], ['$1000', 652, 92], ['PAID BY THE COUNTY OF AGUA MALA', 694, 20, 'bold Zilla Slab']]);
    wanted.position.set(X - 0.175, 1.78, 6.55);
    wanted.rotation.set(0, -Math.PI / 2, 0.03);
    wanted.scale.setScalar(1.35);
    root.add(wanted);
    const old = poster([['REWARD', 88, 80], ['HORSE THIEF', 142, 44], ['CAUGHT', 560, 90], ['PAID', 660, 60]], { seed: 9 });
    old.position.set(X - 0.172, 1.70, 5.45);
    old.rotation.set(0, -Math.PI / 2, -0.06);
    root.add(old);
  }
  const door = new THREE.Group();
  {
    const site = new Site();
    site.block('planks', -0.05, 0.05, 0, 2.15, 0, 1.18, { color: 0x6e5438 });
    for (const y of [0.4, 1.7]) site.block('metal', -0.075, 0.075, y, y + 0.09, 0, 1.0, { color: 0x3a332d, uv: false });
    site.block('metal', -0.11, 0.11, 1.02, 1.08, 1.02, 1.08, { color: 0x8a7a5c, uv: false });
    site.build(door);
    door.position.set(8.44, 0.29, 8.41);
    root.add(door);
  }

  // ------------------------------------------------ general store: x 8.5..19, z 20..34
  {
    const X = 8.5;
    const c = 0x9fa08a;
    s.block('planks', X, 19, 0, 4.6, 20, 34, { color: c, solid: true, wood: true });
    s.block('planks', X - 0.1, X + 0.1, 4.6, 6.3, 19.8, 34.2, { color: c });
    s.block('planks', X - 0.4, X + 0.12, 6.2, 6.42, 19.7, 34.3, { color: 0x6a5a44, lay: true });
    trim('x', X, 27, 0.28, 2.5, 1.3, -1, { glass: false, door: 0x54604e, sill: false });
    for (const z of [23.2, 30.8]) trim('x', X, z, 0.95, 2.6, 2.4, -1, {});
    porch(X, 20, 34, -1, { depth: 2.4, posts: 5, roofY: 3.05 });
    addSign(sign('GENERAL STORE', 8.4, 1.1, { bg: '#3f4a3c', seed: 14 }), X - 0.14, 5.45, 27, -Math.PI / 2);
    addSign(sign('CLOSED  ·  GONE  TO  FUNERAL', 1.2, 0.24, { bg: '#7a6242', fg: '#22160c', size: 0.5, seed: 15 }), X - 0.10, 1.75, 27, -Math.PI / 2);
    P.barrel(s, 7.7, 21.0, { y: 0.28 });
    P.barrel(s, 7.75, 33.2, { y: 0.28 });
    P.crate(s, 7.6, 32.2, 0.7, { y: 0.28, rot: 0.1 });
    P.sack(s, 7.6, 22.0, 0.28, 0.4);
    P.sack(s, 7.85, 22.5, 0.28, 1.4);
  }

  // ------------------------------------------------ livery stable (enterable): x -22..-8.5, z 28..44
  {
    const X = -8.5;
    const c = 0x86705a;
    const inA = (x, y) => 0.50 + 0.15 * smooth(4, 0.5, y);
    wall('x', 'planks', X, 28, 44, 0, 4.4, [{ a: 33.4, b: 38.6, y0: 0, y1: 3.4 }], { color: c });
    wall('x', 'planks', -22, 28, 44, 0, 4.4, [], { color: c, ao: inA });
    for (const z of [28, 44]) wall('z', 'planks', z, -22, X, 0, 4.4, [], { color: c, ao: (x, y, zz) => (Math.abs(zz - 36) < 8 ? inA(x, y) : under(x, y)) });
    // gambrel roof
    for (const [dz, y, w, a] of [[-6.6, 5.0, 4.0, -0.62], [6.6, 5.0, 4.0, 0.62], [-2.9, 6.75, 5.9, -0.24], [2.9, 6.75, 5.9, 0.24]]) s.put('planks', new THREE.BoxGeometry(14.2, 0.12, w), { m: xf(-15.2, y, 36 + dz, a, 0, 0), color: 0x7a6248, ao: (x, yy) => 0.85 });
    s.put('planks', plate([[-8, 4.3], [8, 4.3], [5.6, 5.9], [0, 7.3], [-5.6, 5.9]], 0.2, 0, []), { m: xf(X, 0, 36, 0, Math.PI / 2, 0), color: c });
    s.put('planks', plate([[-8, 4.3], [8, 4.3], [5.6, 5.9], [0, 7.3], [-5.6, 5.9]], 0.2, 0, []), { m: xf(-22, 0, 36, 0, Math.PI / 2, 0), color: c });
    for (const k of [-1, 1]) {
      s.block('planks', X + 0.12, X + 0.2, 0.1, 3.4, 36 + k * 3.95 - 1.3, 36 + k * 3.95 + 1.3, { color: 0x745a40 });
      s.beam([X + 0.24, 0.2, 36 + k * 5.2], [X + 0.24, 3.3, 36 + k * 2.7], 0.14, { key: 'planks', color: 0x8a6c4c });
    }
    addSign(sign('LIVERY', 4.4, 0.95, { bg: '#5a4630', seed: 21 }), X + 0.15, 4.75, 36, Math.PI / 2);
    // stalls
    for (const z of [31.6, 36, 40.4]) { for (const h of [0.5, 0.95, 1.4]) s.block('planks', -21.8, -17.2, h - 0.12, h + 0.12, z - 0.04, z + 0.04, { color: 0x8a7050, lay: true, ao: inA }); s.beam([-17.2, 0, z], [-17.2, 4.3, z], 0.2, { key: 'planks', color: 0x7a5c40 }); s.solid(-21.9, -17.1, z - 0.08, z + 0.08, 0, 1.5, { wood: true }); }
    // hay
    const hay = (x, y, z, ry) => s.put('fleece', new THREE.BoxGeometry(1.15, 0.55, 0.6, 5, 3, 3), { m: xf(x, y, z, 0, ry, 0), color: 0xb39a58, tile: 0.7, ao: () => 0.75 });
    for (const [x, y, z, ry] of [[-12, 0.28, 42.9, 0.05], [-13.3, 0.28, 42.8, -0.08], [-12.6, 0.83, 42.9, 0.1], [-14.6, 0.28, 43.0, 0.02], [-11.0, 0.28, 29.2, 0.1], [-20.5, 0.28, 38.2, 1.4]]) hay(x, y, z, ry);
    s.solid(-15.3, -11.3, 42.5, 43.9, 0, 1.0, { wood: true });
    // forge corner: anvil, stump, bench
    s.put('bark', new THREE.CylinderGeometry(0.30, 0.34, 0.55, 14), { m: xf(-10.8, 0.275, 31.4), color: 0x8a745c });
    s.put('metal', loft([{ p: [-0.36, 0.70, 0], a: 0.02, b: 0.03, u: [0, 1, 0] }, { p: [-0.18, 0.70, 0], a: 0.06, b: 0.06, u: [0, 1, 0] }, { p: [-0.05, 0.69, 0], a: 0.085, b: 0.07, n: 5, u: [0, 1, 0] }, { p: [0.26, 0.69, 0], a: 0.085, b: 0.07, n: 5, u: [0, 1, 0] }], { radial: 14, sub: 3, capA: true, capB: true }), { m: xf(-10.8, 0, 31.4, 0, 0.6, 0), color: 0x4a4642, uv: false });
    s.put('metal', new THREE.BoxGeometry(0.22, 0.10, 0.22), { m: xf(-10.8, 0.60, 31.4, 0, 0.6, 0), color: 0x4a4642, uv: false });
    s.solid(-11.2, -10.4, 31.0, 31.8, 0, 0.9);
    s.block('planks', -16.6, -14.2, 0.82, 0.90, 28.2, 28.95, { color: 0x8a6c4c, lay: true });
    for (const x of [-16.5, -14.3]) for (const z of [28.3, 28.85]) s.beam([x, 0, z], [x, 0.84, z], 0.09, { key: 'planks', color: 0x7a5c40 });
    s.solid(-16.6, -14.2, 28.1, 28.95, 0, 0.9, { wood: true });
    P.barrel(s, -9.6, 42.6);
    P.wheel(s, xf(-7.95, 0.62, 41.6, 0, Math.PI / 2, 0).multiply(xf(0, 0, 0, -0.18, 0, 0)), 0.6);
  }

  // ------------------------------------------------ adobe houses
  function adobeHouse(x0, x1, z0, z1, h, dir, seed, { doorZ, winZ = [], tint = 0xffffff, dome = false } = {}) {
    const X = dir > 0 ? x1 : x0;
    s.block('adobe', x0, x1, 0, h, z0, z1, { color: tint, solid: true, sx: 3, sy: 5, sz: 4, rough: 0.05, seed });
    s.block('adobe', x0 - 0.06, x1 + 0.06, h, h + 0.42, z0 - 0.06, z1 + 0.06, { color: tint, sx: 6, sz: 6, rough: 0.09, seed: seed + 3 });
    for (let z = z0 + 0.8; z < z1 - 0.4; z += 1.05) s.put('bark', new THREE.CylinderGeometry(0.085, 0.085, 0.75, 8).rotateZ(Math.PI / 2), { m: xf(X + dir * 0.28, h - 0.32, z), color: 0x8a745c });
    if (doorZ !== undefined) trim('x', X, doorZ, 0.0, 2.15, 1.1, dir, { glass: false, door: [0x4f6a70, 0x6a4c32, 0x7a5a3c][seed % 3], sill: false });
    for (const z of winZ) trim('x', X, z, 1.15, 2.15, 0.85, dir, { bars: seed % 2 === 0, cross: false, shutters: seed % 2 ? 0x6a7a70 : null });
    if (dome) s.put('adobe', new THREE.SphereGeometry(1.7, 24, 10, 0, 6.283, 0, 1.57), { m: xf((x0 + x1) / 2, h + 0.2, (z0 + z1) / 2, 0, 0, 0, 1, 0.8, 1), color: tint });
  }
  adobeHouse(8.8, 17, -14, -4, 3.6, -1, 3, { doorZ: -9.6, winZ: [-6.2, -12.4], tint: 0xfff4e4 });
  adobeHouse(9.6, 18, -31, -19, 3.9, -1, 6, { doorZ: -23.6, winZ: [-27.8, -20.8], tint: 0xf4e4cc, dome: true });
  adobeHouse(-18, -9.6, -31, -19.5, 3.5, 1, 7, { doorZ: -26.4, winZ: [-22.2, -29.2], tint: 0xfaeedd });
  // washing between two walls
  s.beam([-9.4, 2.7, -20.2], [-8.6, 2.5, -14.0], 0.015, { color: 0xc9b48a });
  for (const [z, w, c] of [[-18.9, 0.8, 0xd8ccb4], [-17.6, 1.0, 0x9a5040], [-16.2, 0.7, 0xcabf9f]]) s.put('cloth', new THREE.PlaneGeometry(w, 0.9, 6, 6), { m: xf(-9.05 - (z + 17) * 0.13, 2.12, z, 0, Math.PI / 2, 0.02), color: c, ao: () => 1 });

  // ------------------------------------------------ bell tower and nave
  const BELL = new THREE.Vector3(0, 10.35, -42.2);
  {
    const t = 0xfff6e8;
    const z1 = -39.4;
    const z0 = -45;
    const wd = 2.8;
    const lvl = (y0, y1, w, d = w) => s.block('adobe', -w, w, y0, y1, -42.2 - d, -42.2 + d, { color: t, sx: 3, sy: 6, sz: 3, rough: 0.05, seed: 11 });
    lvl(0, 8.4, wd);
    s.solid(-wd, wd, z0, z1, 0, 8.4);
    s.block('stone', -wd - 0.14, wd + 0.14, 0, 0.75, z0 - 0.14, z1 + 0.14, { color: 0xe4d6c0 });
    s.block('adobe', -wd - 0.25, wd + 0.25, 8.4, 8.75, -42.2 - wd - 0.25, -42.2 + wd + 0.25, { color: t });
    // belfry: four piers and arches
    const w = 2.35;
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.block('adobe', a > 0 ? w - 0.85 : -w, a > 0 ? w : -w + 0.85, 8.75, 11.9, -42.2 + (b > 0 ? w - 0.85 : -w), -42.2 + (b > 0 ? w : -w + 0.85), { color: t, sy: 3, rough: 0.03, seed: 4 });
    const arch = [];
    const N = 14;
    arch.push([-w, 1.35], [-w, 0]);
    for (let i = 0; i <= N; i++) { const a = Math.PI - (i / N) * Math.PI; arch.push([Math.cos(a) * 1.5, Math.sin(a) * 1.05]); }
    arch.push([w, 0], [w, 1.35]);
    for (const [x, z, ry] of [[0, w - 0.425, 0], [0, -w + 0.425, 0], [w - 0.425, 0, Math.PI / 2], [-w + 0.425, 0, Math.PI / 2]]) s.put('adobe', plate(arch, 0.85, 0), { m: xf(x, 10.9, -42.2 + z, 0, ry, 0), color: t });
    s.block('adobe', -w - 0.2, w + 0.2, 12.2, 12.5, -42.2 - w - 0.2, -42.2 + w + 0.2, { color: t });
    s.put('roof', new THREE.SphereGeometry(2.25, 28, 14, 0, 6.283, 0, 1.57), { m: xf(0, 12.5, -42.2, 0, 0, 0, 1, 0.82, 1), color: 0xffffff, tile: 2.4 });
    s.beam([0, 14.2, -42.2], [0, 15.7, -42.2], 0.09, { key: 'metal', color: 0x3a332d });
    s.beam([-0.42, 15.15, -42.2], [0.42, 15.15, -42.2], 0.09, { key: 'metal', color: 0x3a332d });
    s.beam([-w + 0.4, 11.45, -42.2], [w - 0.4, 11.45, -42.2], 0.24, { color: 0x7a5c40 });
    trim('z', z1, 0, 0, 2.7, 1.5, 1, { glass: false, door: 0x54402c, sill: false });
    trim('z', z1, 0, 5.4, 6.7, 0.8, 1, { cross: false });
    // nave
    s.block('adobe', -6, 6, 0, 6.4, -60, -45, { color: t, solid: true, sx: 4, sy: 5, sz: 4, rough: 0.06, seed: 9 });
    for (const k of [-1, 1]) s.put('roof', new THREE.BoxGeometry(6.9, 0.14, 15.8), { m: xf(k * 3.15, 7.35, -52.5, 0, 0, -k * 0.30), color: 0xffffff });
    s.put('adobe', plate([[-6, 6.3], [6, 6.3], [0, 8.2]], 0.3, 0), { m: xf(0, 0, -45.1), color: t });
    // town walls and the two gates
    for (const [a, b] of [[-26, -15.2], [-10.8, -6], [6, 10.8], [15.2, 26]]) { s.block('adobe', a, b, 0, 2.7, -38.35, -37.65, { color: 0xf2e2ca, solid: true, sx: 6, sy: 2, rough: 0.09, seed: Math.round(a) }); }
    for (const x of [-15.2, -10.8, 10.8, 15.2]) { s.block('stone', x - 0.42, x + 0.42, 0, 3.4, -38.5, -37.5, { color: 0xe8dcc8, solid: true }); s.block('stone', x - 0.52, x + 0.52, 3.4, 3.6, -38.6, -37.4, { color: 0xd8c8b0 }); }
    s.beam([-15.4, 3.95, -38], [-10.6, 3.95, -38], 0.26, { color: 0x8a745c });
  }
  addSign(sign('TO THE MISSION', 2.9, 0.5, { bg: '#6b5236', seed: 31, size: 0.56 }), -13, 3.55, -37.84);
  // the bell itself, hung so it can swing
  const bell = new THREE.Group();
  {
    const prof = [[0, 0.02], [0.12, 0.0], [0.24, -0.04], [0.30, -0.14], [0.34, -0.38], [0.42, -0.66], [0.56, -0.86], [0.58, -0.92], [0.50, -0.92], [0.36, -0.66], [0.28, -0.36], [0.22, -0.14], [0, -0.08]].map((v) => new THREE.Vector2(...v));
    const g = new THREE.LatheGeometry(prof, 36);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x8a6a34, metalness: 0.95, roughness: 0.42, side: THREE.DoubleSide, envMapIntensity: 1.5 }));
    m.castShadow = true;
    const cl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), M.dark());
    cl.position.y = -0.84;
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.16, 0.16), new THREE.MeshStandardMaterial({ color: 0x4a3420, roughness: 0.9 }));
    yoke.position.y = 0.08;
    bell.add(m, cl, yoke);
    bell.scale.setScalar(1.25);
    bell.position.set(0, 11.20, -42.2);
    root.add(bell);
  }
  const mkGate = (iron, x) => {
    const g = new THREE.Group();
    const leaves = [];
    for (const k of [-1, 1]) {
      const site = new Site();
      const L = 1.76;
      if (iron) {
        for (let i = 0; i <= 8; i++) site.b.add('metal', tube([[k * -i * (L / 8), 0.1, 0], [k * -i * (L / 8), 2.2 + 0.5 * Math.sin((i / 8) * Math.PI * 0.5), 0]], 0.016, { seg: 2, radial: 6 }), { color: 0x2b2826 });
        for (const y of [0.25, 1.2, 2.1]) site.b.add('metal', tube([[0, y, 0], [k * -L, y, 0]], 0.02, { seg: 2, radial: 6 }), { color: 0x2b2826 });
      } else {
        const a = k > 0 ? -L : 0;
        site.block('planks', a, a + L, 0.12, 2.75, -0.05, 0.05, { color: 0x85694a });
        for (const y of [0.5, 2.2]) site.block('planks', a + 0.03, a + L - 0.03, y, y + 0.22, 0.05, 0.11, { color: 0x6a4e36, lay: true });
        site.beam([a + 0.1, 0.65, 0.09], [a + L - 0.1, 2.2, 0.09], 0.15, { key: 'planks', color: 0x6a4e36 });
      }
      const leaf = new THREE.Group();
      site.build(leaf);
      leaf.position.set(x + k * L, 0, -38);
      g.add(leaf);
      leaves.push({ leaf, k });
    }
    // chain and lock
    const ch = new THREE.Group();
    for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.010, 6, 12), new THREE.MeshStandardMaterial({ color: 0x5a544c, metalness: 0.9, roughness: 0.5 })); l.scale.y = 1.5; l.position.set(x - 0.24 + i * 0.06, 1.25 - Math.sin((i / 8) * Math.PI) * 0.10, -37.86); l.rotation.set(i % 2 ? 1.2 : 0, 0, 1.4); ch.add(l); }
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.05), new THREE.MeshStandardMaterial({ color: 0x8a6a34, metalness: 0.9, roughness: 0.4 }));
    lock.position.set(x, 1.04, -37.84);
    ch.add(lock);
    g.add(ch);
    root.add(g);
    const solid = s.solid(x - 1.8, x + 1.8, -38.15, -37.85, 0, 3);
    return { leaves, chain: ch, solid, open: 0, want: 0, x };
  };
  const gates = { mission: mkGate(false, -13), graves: mkGate(true, 13) };

  // ------------------------------------------------ the well, the plaza, the street furniture
  s.put('stone', new THREE.CylinderGeometry(1.15, 1.22, 0.86, 30, 1, true), { m: xf(0, 0.43, -27), color: 0xffffff });
  s.put('stone', new THREE.CylinderGeometry(0.86, 0.86, 0.84, 30, 1, true).scale(-1, 1, 1), { m: xf(0, 0.44, -27), color: 0x6a5a48 });
  s.put('stone', new THREE.RingGeometry(0.84, 1.24, 30).rotateX(-Math.PI / 2), { m: xf(0, 0.88, -27), color: 0xf0e4d0 });
  s.put('dark', new THREE.CircleGeometry(0.88, 24).rotateX(-Math.PI / 2), { m: xf(0, 0.2, -27), uv: false });
  s.solid(-1.05, 1.05, -28.05, -25.95, 0, 0.95);
  for (const k of [-1, 1]) { s.beam([k * 1.0, 0.8, -27], [k * 1.0, 2.55, -27], 0.14); s.put('roof', new THREE.BoxGeometry(1.7, 0.08, 1.25), { m: xf(0, 2.75, -27 + k * 0.52, k * 0.55, 0, 0) }); }
  s.beam([-1.15, 2.05, -27], [1.15, 2.05, -27], 0.13);
  s.beam([0.15, 1.25, -27], [0.15, 2.0, -27], 0.03, { color: 0xc9ac78 });
  s.put('planks', new THREE.CylinderGeometry(0.17, 0.14, 0.28, 14), { m: xf(0.15, 1.10, -27), color: 0x8a6c4c });
  // a bench for the old ringer
  s.block('planks', 2.4, 4.2, 0.44, 0.50, -29.6, -29.1, { color: 0x8a6c4c, lay: true });
  for (const x of [2.55, 4.05]) s.block('stone', x - 0.14, x + 0.14, 0, 0.44, -29.55, -29.15, { color: 0xd8c8b0 });

  P.hitch(s, -5.2, 7.4, -5.2, 11.4);
  P.hitch(s, -5.2, 17, -5.2, 21);
  P.hitch(s, 5.6, 21.5, 5.6, 25.5);
  P.hitch(s, -6.2, 46, -6.2, 50.4);
  P.trough(s, -6.9, 48.2, 'z', 2.2);
  P.trough(s, 5.2, 16.4, 'z', 1.8);
  P.wagon(s, 4.6, 40.6, 0.16, { cover: true });
  P.wagon(s, -5.4, -16.6, 1.5);
  P.barrel(s, -6.4, 5.3);
  P.barrel(s, -7.0, 4.75);
  P.crate(s, 6.7, 15.4, 0.75, { rot: 0.3 });
  P.crate(s, 7.4, -1.4, 0.9, { rot: 0.15 });
  P.crate(s, 7.5, -1.5, 0.6, { rot: 0.5, y: 0.9, solid: false });
  P.barrel(s, 7.8, -2.7);
  P.barrel(s, 7.6, -17.4);
  // saloon back yard, reached by the alley; a dead end that pays
  P.fence(s, [[-24.4, 4.8], [-24.4, -2.2]]);
  P.fence(s, [[-24.4, -2.2], [-19, -2.2]]);
  s.solid(-24.6, -21, 5.6, 6.2, 0, 3, { ghost: true });
  P.barrel(s, -21.6, 4.7);
  P.barrel(s, -22.3, 4.95);
  P.crate(s, -23.4, 3.9, 0.85, { rot: 0.2 });
  P.crate(s, -23.5, 2.6, 0.7, { rot: -0.2 });
  P.crate(s, -23.4, 3.9, 0.55, { rot: 0.7, y: 0.85, solid: false });
  // undertaker's yard
  P.fence(s, [[-19, -18.2], [-24.6, -18.2]]);
  P.fence(s, [[-24.6, -18.2], [-24.6, -3.2]]);
  P.fence(s, [[-19.2, -3.0], [-24.6, -3.0]]);
  s.solid(-10, -8.4, -19.6, -19.2, 0, 3);
  P.coffin(s, xf(-20.6, 0.24, -6.6, -Math.PI / 2, 0, 0.1), 0xa98a60);
  P.coffin(s, xf(-20.6, 0.72, -6.5, -Math.PI / 2, 0, -0.06), 0xb8986a);
  s.solid(-21.1, -20.0, -7.7, -5.5, 0, 1, { wood: true });
  for (const [x, z, r] of [[-22.8, -9, 0.2], [-23.2, -11.2, -0.3], [-22.4, -13.2, 0.1]]) P.cross(s, x, z, { rot: Math.PI / 2 + r, tilt: r * 0.4 });
  P.crate(s, -19.9, -15.8, 0.8, { rot: 0.1 });
  // close the town
  P.fence(s, [[-8.4, 44.4], [-8.4, 53]]);
  P.fence(s, [[-8.4, 53], [-3.6, 54]]);
  P.fence(s, [[3.6, 54], [9, 53]]);
  P.fence(s, [[9, 53], [9, 34.4]]);
  P.fence(s, [[8.6, 19.8], [8.6, 14.4]]);
  P.fence(s, [[8.8, 3.8], [8.8, -3.8]]);
  P.fence(s, [[9.2, -14.2], [9.6, -18.8]]);
  P.fence(s, [[-8.6, 22.4], [-8.6, 27.6]]);
  s.solid(9.8, 26, -38, -31, 0, 3);
  s.solid(-26, -9.8, -38, -31.2, 0, 3, { ghost: true });
  s.solids.pop();
  s.solids.pop();
  P.fence(s, [[-18.2, -31], [-18.2, -37.6]]);
  P.fence(s, [[18.2, -31], [18.2, -37.6]]);
  // the arch
  for (const x of [-3.6, 3.6]) { s.beam([x, -0.2, 54], [x, 5.0, 54], 0.26); s.solid(x - 0.2, x + 0.2, 53.8, 54.2, 0, 5, { wood: true }); }
  s.beam([-4.2, 4.95, 54], [4.2, 4.95, 54], 0.28);
  s.beam([-3.4, 4.0, 54], [3.4, 4.0, 54], 0.16);
  addSign(sign('AGUA MALA', 4.6, 0.95, { bg: '#57432c', seed: 41 }), 0, 4.46, 54.02);
  P.lantern(s, -3.6, 3.4, 54.3);

  // ------------------------------------------------ along the trail
  const tr = (z, off) => [trailX(z) + off, z];
  const gy = (x, z) => groundHeight(x, z);
  {
    const [x, z] = tr(112, 7.5);
    const y = gy(x, z);
    s.beam([x, y - 0.3, z], [x + 0.08, y + 2.2, z], 0.14);
    addSign(sign('AGUA MALA', 1.9, 0.62, { bg: '#6b5236', sub: 'POP.  214   96   31', size: 0.44, seed: 52 }), x, y + 1.85, z + 0.12, 0.12);
    const [wx, wz] = tr(196, -10);
    s.ao = null;
    P.wagon(s, wx, wz, 0.9);
    const [cx, cz] = tr(196, -13);
    for (let i = 0; i < 4; i++) P.cross(s, cx - i * 1.3, cz + (i % 2) * 1.4, { y: gy(cx - i * 1.3, cz), rot: 0.2 * i, tilt: 0.08 * (i % 3) });
    P.tree(s, ...tr(262, 13), { y: gy(...tr(262, 13)), h: 6.5, seed: 6 });
    P.tree(s, ...tr(150, -17), { y: gy(...tr(150, -17)), h: 5.5, seed: 9 });
    // telegraph line
    let prev = null;
    for (let zz = 66; zz < 440; zz += 34) {
      const [px, pz] = tr(zz, 11.5);
      const py = gy(px, pz);
      s.beam([px, py - 0.5, pz], [px, py + 6.4, pz], 0.17);
      s.beam([px - 0.8, py + 5.9, pz], [px + 0.8, py + 5.9, pz], 0.11);
      const top = [px + 0.65, py + 6.05, pz];
      if (prev) s.b.add('bark', tube([prev, [(prev[0] + top[0]) / 2, (prev[1] + top[1]) / 2 - 0.9, (prev[2] + top[2]) / 2], top], 0.010, { seg: 10, radial: 3 }), { color: 0x3a2f26 });
      prev = top;
    }
    const cac = mulberry(77);
    for (let i = 0; i < 26; i++) {
      const zz = 74 + cac() * 350;
      const side = cac() < 0.5 ? -1 : 1;
      const [px, pz] = tr(zz, side * (13 + cac() * 48));
      cactus(s, px, pz, gy(px, pz), 2.6 + cac() * 2.4, i + 1);
    }
    for (let i = 0; i < 22; i++) {
      const zz = 60 + cac() * 330;
      const side = cac() < 0.5 ? -1 : 1;
      const [px, pz] = tr(zz, side * (6.5 + cac() * 12));
      agave(s, px, pz, gy(px, pz) - 0.05, 0.5 + cac() * 0.5, i);
    }
    s.ao = under;
  }

  s.build(root);

  // ------------------------------------------------ ground, rocks, plants, horizon
  terrain(root, {
    x0: -230, x1: 230, z0: -190, z1: 480, step: q.foliage > 0.9 ? 2.8 : 3.8, height: groundHeight,
    road: (x, z) => (z > 56 ? smooth(7.5, 2.4, Math.abs(x - trailX(z)) + (fbm(x / 5, z / 5, 2, 4) - 0.5) * 3) : Math.max(smooth(10, 5, Math.abs(x)) * smooth(-40, -34, z), smooth(16, 11, Math.hypot(x, z + 27)))),
  });
  const r = mulberry(12);
  const rk = [];
  const pl = [];
  const free = (x, z) => z > 58 || Math.abs(x) > 28 || z < -64;
  for (let i = 0; i < 260; i++) {
    const z = -120 + r() * 560;
    const x = trailX(z) + (r() < 0.5 ? -1 : 1) * (8 + r() ** 1.6 * 130);
    if (free(x, z)) rk.push({ x, z, s: 0.25 + r() ** 4 * 3.6 });
  }
  const dens = Math.round(3400 * q.foliage);
  for (let i = 0; i < dens; i++) {
    const near = r() < 0.6;
    const z = -90 + r() * 530;
    const x = trailX(z) + (r() < 0.5 ? -1 : 1) * (near ? 4.2 + r() * 20 : 20 + r() * 110);
    if (!free(x, z)) continue;
    const k = r() < 0.42 ? 0 : r() < 0.45 ? 1 : r() < 0.7 ? 2 : 3;
    pl.push({ x, z, k, s: (k === 1 ? 0.75 : 0.5) + r() * 0.6 });
  }
  // weeds that have taken the edges of town
  for (let i = 0; i < 260 * Math.max(0.5, q.foliage); i++) {
    const side = r() < 0.5 ? -1 : 1;
    const z = -37 + r() * 90;
    const x = side * (r() < 0.45 ? 6.0 + r() * 0.5 : 18.5 + r() * 6);
    if (s.solids.some((b) => x > b.x0 - 0.1 && x < b.x1 + 0.1 && z > b.z0 - 0.1 && z < b.z1 + 0.1) || (x < -17 && z > 5 && z < 45) || (Math.abs(x) < 7 && Math.abs(z - 14) < 9)) continue;
    pl.push({ x, z, k: r() < 0.7 ? 3 : 2, s: 0.22 + r() * 0.32 });
  }
  rocks(root, rk, groundHeight);
  plants(root, pl, groundHeight, q.foliage > 0.5);
  for (const [x, z, rr, h, sd] of [[-250, -330, 70, 74, 1], [-60, -470, 95, 96, 2], [170, -400, 62, 82, 3], [330, -240, 80, 70, 4], [-390, -120, 85, 88, 5], [-330, 190, 70, 66, 6], [380, 120, 90, 92, 7], [60, -560, 60, 120, 8], [-170, -520, 40, 104, 9], [300, 420, 80, 60, 10]]) mesa(root, x, z, rr, h, sd);

  // ------------------------------------------------ light in the saloon
  const L = R.lightDir;
  const shafts = [];
  const travel = new THREE.Vector3();
  function placeShafts() {
    for (const m of shafts) m.removeFromParent();
    shafts.length = 0;
    travel.copy(L).negate();
    const zAx = travel.clone().normalize();
    const xAx = new THREE.Vector3(0, 1, 0).cross(zAx).normalize();
    const yAx = zAx.clone().cross(xAx);
    for (const [z, y, w, h, p] of [[9.55, 1.95, 1.9, 1.5, 0.34], [18.45, 1.95, 1.9, 1.5, 0.34], [14, 1.95, 1.7, 1.2, 0.26]]) shafts.push(shaft(root, w * Math.abs(xAx.z) + 0.05, h, 9.5, new THREE.Matrix4().makeBasis(xAx, yAx, zAx).setPosition(-8.6, y, z), p));
  }
  const lamps = [new THREE.PointLight(0xff9a48, 0, 13, 1.7), new THREE.PointLight(0xff9040, 0, 9, 1.8)];
  lamps[0].position.set(-14.5, 2.9, 13.8);
  lamps[1].position.set(-19.6, 2.4, 13.6);
  const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.3, 0.45) });
  for (const [x, y, z] of [[-14.5, 3.0, 13.18], [-14.5, 3.0, 14.42], [-13.88, 3.0, 13.8], [-15.12, 3.0, 13.8], [-20.4, 1.9, 13.4], [-3.6, 3.4, 54.3], [8.0, 2.3, 10.6]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), bulb); m.scale.y = 2.4; m.position.set(x, y, z); root.add(m); }

  R.scene.add(root);
  let bellV = 0;
  const level = {
    name: 'town', root, solids: s.solids, floors: s.floors, ground: groundHeight, bell, BELL, gates, door, doorOpen: 0, lamps,
    bounds: { x0: -24.2, x1: 24, z0: -37.4, z1: 53.2 },
    placeShafts,
    ringBell(v = 1.6) { bellV += v; },
    openGate(k) { gates[k].want = 1; gates[k].solid.y1 = -1; },
    inside: (p) => p.x < -8.5 && p.x > -21 && p.z > 6 && p.z < 22,
    update(dt, t, who) {
      bellV += -bell.rotation.x * 9 * dt;
      bellV *= Math.exp(-0.35 * dt);
      bell.rotation.x += bellV * dt;
      for (const g of Object.values(gates)) {
        g.open = lerp(g.open, g.want, 1 - Math.exp(-dt * 1.6));
        for (const { leaf, k } of g.leaves) leaf.rotation.y = g.open * k * 1.45;
        g.chain.visible = g.want === 0;
      }
      door.rotation.y = lerp(door.rotation.y, level.doorOpen * 1.7, 1 - Math.exp(-dt * 3));
      for (const b of batwings) {
        let push = 0;
        if (who && Math.abs(who.z - 14) < 1.3 && Math.abs(who.x + 8.5) < 1.1) push = clamp((who.x + 8.5) * -1.6 + (who.vx || 0) * -0.4, -1.4, 1.4) || 0.9;
        b.v += ((push - b.a) * 46 - b.v * 4.2) * dt;
        b.a += b.v * dt;
        b.g.rotation.y = b.base + b.a * b.k;
      }
      const inn = who && level.inside(who) ? 1 : 0.35;
      lamps[0].intensity = 46 * inn * (0.94 + 0.06 * Math.sin(t * 11) * Math.sin(t * 7.3));
      lamps[1].intensity = 22 * inn;
      const vis = !who || Math.hypot(who.x + 14, who.z - 14) < 26;
      for (const m of shafts) m.visible = vis;
    },
    dispose() { disposeLevel(R, root); },
  };
  for (const l of lamps) root.add(l);
  return level;
}

export function disposeLevel(R, root) {
  R.scene.remove(root);
  root.traverse((o) => {
    if (o.isInstancedMesh) { o.dispose(); return; }
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    if (o.material?.isShaderMaterial) o.material.dispose();
  });
}
