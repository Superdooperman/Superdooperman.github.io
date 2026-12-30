// The ring at Sad Hollow: a paved circle, and everyone who ever stood in it.
import * as THREE from 'three';
import { Site, P, rocks, plants, terrain, mesa, clamp, lerp, smooth, mulberry, fbm, xf, roughen } from './kit.js';
import { plate } from '../engine/geo.js';
import { M } from '../models/materials.js';
import { disposeLevel } from './town.js';

export const RING = 14;

export function groundHeight(x, z) {
  const d = Math.hypot(x, z);
  const bowl = 3.2 * smooth(20, 62, d) + 9 * smooth(60, 130, d) * (0.4 + fbm(x / 50, z / 50, 3, 4));
  return bowl + (fbm(x / 10, z / 10, 3, 9) - 0.5) * (0.12 + 1.6 * smooth(30, 90, d)) * smooth(RING + 0.4, RING + 4, d);
}

export function createGraveyard(R, fx, q) {
  const root = new THREE.Group();
  const s = new Site();
  const r = mulberry(19);
  const tone = (l = 0.62) => new THREE.Color().setHSL(0.085, 0.16, l + r() * 0.13).getHex();

  // ------------------------------------------------ paving laid in rings
  for (let i = 0; i < 11; i++) {
    const r0 = i * 1.28 + 0.62;
    const r1 = r0 + 1.23;
    const n = Math.max(6, Math.round((Math.PI * 2 * (r0 + 0.6)) / 1.75));
    const off = r() * 6;
    for (let k = 0; k < n; k++) {
      if (r() < 0.012 && i > 2) continue;
      const g0 = 0.030 / (r0 + 0.5);
      const a0 = off + (k / n) * Math.PI * 2 + g0;
      const a1 = off + ((k + 1) / n) * Math.PI * 2 - g0;
      const o = [];
      for (let j = 0; j <= 4; j++) { const a = lerp(a0, a1, j / 4); o.push([Math.cos(a) * r0, Math.sin(a) * r0]); }
      for (let j = 4; j >= 0; j--) { const a = lerp(a0, a1, j / 4); o.push([Math.cos(a) * r1, Math.sin(a) * r1]); }
      const sink = r() < 0.08 ? 0.02 : 0;
      s.put('flag', plate(o, 0.12, 0.014), { m: xf(0, 0.0 - sink + r() * 0.014, 0, -Math.PI / 2, 0, 0), color: tone(0.64 + (r() - 0.5) * 0.16) });
    }
  }
  s.put('flag', new THREE.CylinderGeometry(0.60, 0.60, 0.12, 24), { m: xf(0, 0.02, 0), color: 0xe8dcc6 });
  s.put('metal', new THREE.TorusGeometry(0.34, 0.03, 6, 28).rotateX(Math.PI / 2), { m: xf(0, 0.085, 0), color: 0x4a4038, uv: false });

  // ------------------------------------------------ the low wall, three ways in
  const gaps = [Math.PI / 2, Math.PI / 2 + (Math.PI * 2) / 3, Math.PI / 2 + (Math.PI * 4) / 3];
  const W = 66;
  for (let i = 0; i < W; i++) {
    const a = ((i + 0.5) / W) * Math.PI * 2;
    if (gaps.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < 0.10)) continue;
    const rr = RING + 0.95;
    const h = 0.62 + (r() < 0.12 ? -0.24 : 0) + r() * 0.04;
    const g = roughen(new THREE.BoxGeometry((Math.PI * 2 * rr) / W + 0.03, h, 0.62, 2, 2, 2), 0.03, i);
    s.put('stone', g, { m: xf(Math.cos(a) * rr, h / 2 - 0.04, Math.sin(a) * rr, 0, -a + Math.PI / 2, 0), color: tone(0.64), ao: (x, y) => 0.66 + 0.34 * smooth(0, 0.4, y) });
    const x = Math.cos(a) * rr;
    const z = Math.sin(a) * rr;
    s.solid(x - 0.5, x + 0.5, z - 0.5, z + 0.5, 0, 0.62);
  }
  for (const g of gaps) for (const k of [-1, 1]) {
    const a = g + k * 0.125;
    const x = Math.cos(a) * (RING + 0.95);
    const z = Math.sin(a) * (RING + 0.95);
    s.put('stone', roughen(new THREE.BoxGeometry(0.74, 1.55, 0.74, 2, 4, 2), 0.03, k + g), { m: xf(x, 0.75, z, 0, -a, 0), color: 0xe8dcc6 });
    s.put('stone', new THREE.SphereGeometry(0.30, 16, 12), { m: xf(x, 1.72, z), color: 0xe0d2ba });
  }

  // ------------------------------------------------ the dead, in circles around it
  const rk = [];
  const way = (a) => gaps.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < 0.085);
  let row = 0;
  for (let rr = RING + 4.2; rr < 58; rr += 3.5 + row * 0.07) {
    row++;
    const n = Math.round((Math.PI * 2 * rr) / (rr > 34 ? 2.9 : 2.2));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + row * 0.7 + (r() - 0.5) * 0.02;
      if (way(a) || r() < 0.10 + (rr > 40 ? 0.12 : 0)) continue;
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      const y = groundHeight(x, z);
      const face = Math.atan2(-x, -z);
      const kind = r();
      if (kind < 0.70) P.cross(s, x, z, { h: 0.85 + r() * 0.55, y, rot: face + (r() - 0.5) * 0.3, tilt: (r() - 0.5) * 0.30, color: new THREE.Color().setHSL(0.08, 0.18, 0.50 + r() * 0.16).getHex() });
      else if (kind < 0.90) {
        const h = 0.7 + r() * 0.35;
        const o = [[-0.27, 0], [0.27, 0], [0.27, h - 0.22]];
        for (let j = 0; j <= 6; j++) { const t = (j / 6) * Math.PI; o.push([Math.cos(t) * 0.27, h - 0.22 + Math.sin(t) * 0.22]); }
        s.put('flag', plate(o, 0.12, 0.012), { m: xf(x, y - 0.06, z, (r() - 0.5) * 0.18, face, (r() - 0.5) * 0.14), color: tone(0.60) });
      } else s.put('flag', roughen(new THREE.BoxGeometry(0.8, 0.22, 1.7, 2, 1, 3), 0.02, k), { m: xf(x, y + 0.08, z, 0, face, 0), color: tone(0.60) });
      if (rr < 40 || k % 3 === 0) {
        const f = 1.0;
        const mx = x - Math.sin(face) * -f;
        const mz = z - Math.cos(face) * -f;
        rk.push({ x: mx, z: mz, s: 0.62, sx: 0.62, sy: 0.34, rot: face, y: groundHeight(mx, mz) - 0.10 });
      }
    }
  }

  // ------------------------------------------------ the bell frame, and a tree nobody cut down
  const BELL = new THREE.Vector3(0, 3.0, -20.5);
  for (const k of [-1, 1]) { s.beam([k * 1.25, -0.2, -20.5], [k * 1.05, 3.9, -20.5], 0.24, { color: 0x8a745c }); s.beam([k * 1.2, 0.9, -21.4], [k * 1.1, 2.6, -20.6], 0.15, { color: 0x8a745c }); s.solid(k * 1.15 - 0.2, k * 1.15 + 0.2, -20.8, -20.2, 0, 3); }
  s.beam([-1.5, 3.85, -20.5], [1.5, 3.85, -20.5], 0.26, { color: 0x7a6248 });
  s.block('stone', -1.9, 1.9, -0.2, 0.22, -21.7, -19.3, { color: 0xe4d6c0, sx: 3, sz: 2, rough: 0.03 });
  const bell = new THREE.Group();
  {
    const prof = [[0, 0.02], [0.12, 0.0], [0.24, -0.04], [0.30, -0.14], [0.34, -0.38], [0.42, -0.66], [0.56, -0.86], [0.58, -0.92], [0.50, -0.92], [0.36, -0.66], [0.28, -0.36], [0.22, -0.14], [0, -0.08]].map((v) => new THREE.Vector2(...v));
    const m = new THREE.Mesh(new THREE.LatheGeometry(prof, 36), new THREE.MeshStandardMaterial({ color: 0x8a6a34, metalness: 0.95, roughness: 0.42, side: THREE.DoubleSide, envMapIntensity: 1.5 }));
    m.castShadow = true;
    const cl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), M.dark());
    cl.position.y = -0.84;
    bell.add(m, cl);
    bell.position.set(0, 3.68, -20.5);
    root.add(bell);
  }
  P.tree(s, -19.5, -15.5, { h: 8, seed: 21, y: groundHeight(-19.5, -15.5) });
  P.tree(s, 34, 8, { h: 6.5, seed: 25, y: groundHeight(34, 8) });
  P.tree(s, -30, 30, { h: 6, seed: 28, y: groundHeight(-30, 30) });
  // an open grave, and Crane's shovel
  s.block('dark', -18.6, -17.7, 0.02, 0.05, 5.4, 7.4, { uv: false });
  rk.push({ x: -19.6, z: 6.4, s: 0.8, sx: 0.8, sy: 0.6, y: 0.05 });
  s.beam([-19.5, 0.3, 6.2], [-19.1, 1.7, 6.0], 0.035, { color: 0xb09a80 });
  P.coffin(s, xf(-16.95, 0.26, 6.4, -Math.PI / 2, 0, 0.05), 0xb8986a);
  s.build(root);

  terrain(root, { x0: -170, x1: 170, z0: -170, z1: 170, step: q.foliage > 0.9 ? 2.2 : 3, height: groundHeight,
    road: (x, z) => { const a = Math.atan2(z, x); const d = Math.hypot(x, z); return Math.max(smooth(RING + 3.6, RING + 2, d), smooth(1.9, 0.7, Math.min(...gaps.map((g) => (Math.cos(a - g) > 0 ? Math.abs(Math.sin(a - g)) * d : 99))))); } });
  for (let i = 0; i < 110; i++) { const a = r() * 6.28; const d = 60 + r() * 80; rk.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, s: 0.4 + r() ** 3 * 4 }); }
  rocks(root, rk, groundHeight);
  const pl = [];
  for (let i = 0; i < 2300 * q.foliage; i++) {
    const a = r() * 6.28;
    const d = RING + 1.7 + r() ** 1.3 * 80;
    if (way(a) && d < 60) continue;
    const k = r() < 0.55 ? 0 : r() < 0.25 ? 1 : 2;
    pl.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, k: d < 58 && k === 1 ? 3 : k, s: (d < 58 ? 0.24 : 0.5) + r() * 0.45 });
  }
  plants(root, pl, groundHeight, q.foliage > 0.5);
  for (const [x, z, rr, h, sd] of [[-250, -260, 80, 80, 1], [40, -340, 100, 96, 2], [280, -200, 70, 76, 3], [340, 120, 90, 88, 7], [-340, 60, 80, 84, 5], [-160, 320, 80, 70, 6], [190, 330, 90, 78, 9]]) mesa(root, x, z, rr, h, sd);

  const lamps = [new THREE.PointLight(0xff8a3a, 0, 9, 1.8), new THREE.PointLight(0xff9a50, 0, 5, 2)];
  for (const l of lamps) root.add(l);
  R.scene.add(root);
  let v = 0;
  const at = (a, d) => ({ x: Math.cos(a) * d, z: Math.sin(a) * d });
  return {
    name: 'graveyard', root, solids: s.solids, floors: s.floors, ground: (x, z) => (Math.hypot(x, z) < RING + 0.5 ? 0.075 : groundHeight(x, z)), bell, BELL, lamps,
    bounds: { x0: -24, x1: 24, z0: -24, z1: 40 },
    marks: { stranger: at(gaps[0], 8.6), vane: at(gaps[1], 8.6), cuervo: at(gaps[2], 8.6) },
    start: { x: 0, z: 34, yaw: Math.PI },
    ringBell(k = 1.8) { v += k; },
    update(dt) {
      v += -bell.rotation.x * 9 * dt;
      v *= Math.exp(-0.5 * dt);
      bell.rotation.x = clamp(bell.rotation.x + v * dt, -1, 1);
    },
    dispose() { disposeLevel(R, root); },
  };
}
