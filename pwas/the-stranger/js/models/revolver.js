// Single-action revolver in the 1873 pattern with a silver snake coiled down each side of the grip. Also a coach gun and a Winchester-style rifle.
// Gun space: muzzle toward +Z, sights toward +Y, origin where the web of the hand meets the grip.
import * as THREE from 'three';
import { Bucket, loft, tube, plate, xf } from '../engine/geo.js';
import { M } from './materials.js';

const STEEL = 0x3b3e44;
const BLUED = 0x24272d;
const CASE = 0x5b5650;
const SILVER = 0xd9d4c8;
const BRASS = 0xb98a3e;

// A point set drawn in (z, y) becomes a plate lying in the gun's vertical plane.
const side = (pts, w, bevel, holes) => plate(pts, w, bevel, holes).rotateY(-Math.PI / 2);

function cylinderGeo() {
  const R = 0.0212;
  const L = 0.041;
  const g = new THREE.CylinderGeometry(R, R, L, 72, 14, false).rotateX(Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const r = Math.hypot(x, y);
    if (r < R * 0.9) continue;
    const a = Math.atan2(y, x) * 6;
    const flute = Math.max(0, Math.cos(a)) ** 3 * THREE.MathUtils.smoothstep(z, -0.004, 0.006);
    const k = 1 - flute * 0.17;
    p.setXYZ(i, x * k, y * k, z);
  }
  g.computeVertexNormals();
  return g;
}

function snake(sideX) {
  // S-coils down the grip with the head raised at the top.
  const pts = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    const y = 0.006 - t * 0.076;
    const lean = -0.010 - 0.030 * t * t - 0.004 * t;
    const amp = 0.0068 * Math.sin(Math.min(1, t * 5) * Math.PI * 0.5) * (1 - t * 0.35);
    pts.push([sideX * (0.0168 - 0.0012 * Math.cos(t * 9)), y, lean + Math.sin(t * Math.PI * 4.6) * amp + 0.006]);
  }
  return tube(pts, (t) => 0.00245 * (0.55 + 0.6 * Math.sin(Math.min(1, t * 2.4 + 0.25) * Math.PI * 0.62)) * (1 - t * 0.72) + 0.0004, { radial: 8, seg: 96 });
}

let gunGeo = null;
function geometries() {
  if (gunGeo) return gunGeo;
  const b = new Bucket();
  const by = 0.034; // bore line
  // frame with the cylinder window
  const window_ = [[0.018, 0.012], [0.062, 0.012], [0.062, 0.0565], [0.018, 0.0565]];
  b.add('gun', side([[-0.006, 0.006], [-0.010, 0.022], [-0.002, 0.043], [0.010, 0.058], [0.020, 0.0615], [0.070, 0.0615], [0.0755, 0.057], [0.0755, 0.016], [0.070, 0.004], [0.040, 0.0005], [0.008, -0.004]], 0.0205, 0.0022, [window_.reverse()]), { color: CASE });
  b.add('gun', new THREE.CylinderGeometry(0.0205, 0.0205, 0.009, 40).rotateX(Math.PI / 2), { m: xf(0, by, 0.0145), color: CASE }); // recoil shield
  b.add('gun', cylinderGeo(), { m: xf(0, by, 0.0405), color: STEEL });
  b.add('gun', new THREE.CylinderGeometry(0.0021, 0.0021, 0.052, 10).rotateX(Math.PI / 2), { m: xf(0, by, 0.044), color: SILVER });
  // barrel, front sight, ejector rod
  const L = 0.137;
  const bar = new THREE.LatheGeometry([[0.0046, L], [0.0074, L], [0.0082, L - 0.0012], [0.0088, 0.004], [0.0104, 0.0], [0.0046, 0.0]].map((v) => new THREE.Vector2(...v)), 32).rotateX(Math.PI / 2);
  b.add('gun', bar, { m: xf(0, by + 0.0085, 0.0745), color: BLUED });
  b.add('gun', new THREE.CylinderGeometry(0.0046, 0.0046, 0.004, 16).rotateX(Math.PI / 2), { m: xf(0, by + 0.0085, 0.0745 + L - 0.010), color: 0x030303 });
  b.add('gun', side([[0, 0], [0.017, 0], [0.013, 0.0072], [0.006, 0.0082]], 0.0022, 0.0004), { m: xf(0, by + 0.0163, 0.0745 + L - 0.022), color: BLUED });
  b.add('gun', new THREE.CapsuleGeometry(0.0043, 0.098, 6, 14).rotateX(Math.PI / 2), { m: xf(-0.0072, by - 0.0052, 0.133), color: BLUED });
  b.add('gun', new THREE.SphereGeometry(0.0046, 12, 10), { m: xf(-0.0125, by - 0.0045, 0.172, 0, 0, 0, 1, 1, 0.6), color: STEEL });
  // loading gate, screws, base pin
  b.add('gun', new THREE.SphereGeometry(0.0095, 16, 12), { m: xf(-0.0125, by - 0.002, 0.0135, 0, 0, 0, 0.55, 1.1, 0.8), color: CASE });
  for (const [z, y] of [[0.030, 0.006], [0.052, 0.0062], [0.012, 0.010]]) b.add('gun', new THREE.CylinderGeometry(0.0021, 0.0021, 0.0222, 12).rotateZ(Math.PI / 2), { m: xf(0, y, z), color: SILVER });
  // trigger guard, backstrap, trigger
  b.add('gun', tube([[0, 0.001, 0.060], [0, -0.012, 0.0615], [0, -0.024, 0.052], [0, -0.0275, 0.036], [0, -0.022, 0.018], [0, -0.007, 0.010]], 0.0026, { seg: 40, radial: 8 }), { m: xf(0, 0, 0, 0, 0, 0, 1.6, 1, 1), color: BRASS });
  b.add('gun', tube([[0, 0.002, 0.034], [0, -0.010, 0.0365], [0, -0.0185, 0.0315]], (t) => 0.0021 - t * 0.0006, { seg: 14 }), { color: STEEL });
  // walnut grip, plough-handle flare
  const grip = loft([
    { p: [0, 0.012, 0.002], a: 0.0118, b: 0.0150, n: 2.5 }, { p: [0, -0.006, -0.004], a: 0.0140, b: 0.0165, n: 2.5 }, { p: [0, -0.028, -0.011], a: 0.0152, b: 0.0170, n: 2.5 },
    { p: [0, -0.052, -0.021], a: 0.0160, b: 0.0180, n: 2.5 }, { p: [0, -0.072, -0.034], a: 0.0168, b: 0.0205, n: 2.6 }, { p: [0, -0.080, -0.040], a: 0.0150, b: 0.0190, n: 2.6 },
  ], { radial: 28, sub: 4, tile: 0.06, capB: true });
  b.add('grip', grip, { color: 0x8a4a26 });
  b.add('gun', tube([[0, 0.030, -0.012], [0, 0.012, -0.0150], [0, -0.010, -0.0225], [0, -0.034, -0.0300], [0, -0.058, -0.0420], [0, -0.078, -0.0590], [0, -0.0835, -0.050], [0, -0.0815, -0.026], [0, -0.066, -0.0125], [0, -0.040, 0.0010], [0, -0.012, 0.0110]], 0.0021, { seg: 70, radial: 8 }), { m: xf(0, 0, 0, 0, 0, 0, 3.4, 1, 1), color: BRASS });
  const sn = new Bucket(); // only one man carries this
  for (const s of [1, -1]) {
    sn.add('gun', snake(s), { color: SILVER });
    sn.add('gun', new THREE.SphereGeometry(0.0039, 14, 10), { m: xf(s * 0.0166, 0.0075, -0.0042, 0.5, 0, 0, 0.62, 1.35, 1), color: SILVER }); // the head
    sn.add('gun', new THREE.SphereGeometry(0.0007, 6, 6), { m: xf(s * 0.0189, 0.0095, -0.0036), color: 0x2a0606 });
    sn.add('gun', tube([[s * 0.0170, 0.0125, -0.004], [s * 0.0172, 0.0155, -0.0030]], 0.0004, { seg: 4, radial: 5 }), { color: 0x7c1a12 });
  }
  const merged = b.merge();
  const h = new Bucket();
  h.add('gun', side([[0, 0], [0.007, 0.002], [0.006, 0.020], [-0.001, 0.030], [-0.014, 0.036], [-0.0155, 0.032], [-0.006, 0.025], [-0.003, 0.012]], 0.0062, 0.001), { color: STEEL });
  gunGeo = { body: merged, hammer: h.merge(), snake: sn.merge().get('gun') };
  return gunGeo;
}

export function createRevolver({ snakes = false } = {}) {
  const g = new THREE.Group();
  const { body, hammer, snake: coil } = geometries();
  if (snakes) g.add(new THREE.Mesh(coil, M.gun()));
  for (const [k, geo] of body) {
    const m = new THREE.Mesh(geo, M[k]());
    m.castShadow = true;
    g.add(m);
  }
  const ham = new THREE.Mesh(hammer.get('gun'), M.gun());
  ham.position.set(0, 0.032, 0.0);
  g.add(ham);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.0425, 0.222);
  g.add(muzzle);
  return { group: g, muzzle, hammer: ham, cock(k) { ham.rotation.x = -k * 0.75; } };
}

let longGeo = {};
export function createLongGun(kind = 'rifle') {
  if (!longGeo[kind]) {
    const b = new Bucket();
    const shot = kind === 'shotgun';
    const L = shot ? 0.50 : 0.62;
    b.add('grip', loft([
      { p: [0, 0.018, 0.05], a: 0.014, b: 0.018, n: 2.4 }, { p: [0, 0.004, -0.01], a: 0.013, b: 0.016 }, { p: [0, -0.012, -0.07], a: 0.0145, b: 0.022 }, { p: [0, -0.034, -0.20], a: 0.018, b: 0.045, n: 2.4 },
      { p: [0, -0.046, -0.30], a: 0.019, b: 0.060, n: 2.6 }], { radial: 20, sub: 4, tile: 0.12, capB: true, flip: true }), { color: 0x7a4424 });
    b.add('gun', side([[0.02, -0.004], [0.15, -0.004], [0.15, 0.040], [0.05, 0.043], [0.02, 0.030]], 0.030, 0.003), { color: shot ? CASE : BRASS });
    for (const x of shot ? [-0.0115, 0.0115] : [0]) b.add('gun', new THREE.CylinderGeometry(shot ? 0.0112 : 0.0088, shot ? 0.0122 : 0.0098, L, 20).rotateX(Math.PI / 2), { m: xf(x, 0.030, 0.15 + L / 2), color: BLUED });
    if (!shot) b.add('gun', new THREE.CylinderGeometry(0.0078, 0.0078, L * 0.93, 16).rotateX(Math.PI / 2), { m: xf(0, 0.012, 0.15 + L * 0.465), color: BLUED });
    b.add('grip', loft([{ p: [0, 0.012, 0.15], a: 0.019, b: 0.018, n: 2.6 }, { p: [0, 0.012, 0.28], a: 0.021, b: 0.020, n: 2.6 }, { p: [0, 0.014, 0.38], a: 0.017, b: 0.015, n: 2.6 }], { radial: 18, sub: 3, tile: 0.12, capA: true, capB: true, flip: true }), { color: 0x7a4424 });
    b.add('gun', tube([[0, 0.0, 0.09], [0, -0.022, 0.08], [0, -0.030, 0.04], [0, -0.020, -0.03], [0, -0.004, -0.045]], 0.0028, { seg: 30 }), { color: shot ? STEEL : BRASS });
    b.add('gun', new THREE.BoxGeometry(0.003, 0.010, 0.012), { m: xf(0, 0.045, 0.14 + L), color: BLUED });
    longGeo[kind] = { geo: b.merge(), L };
  }
  const { geo, L } = longGeo[kind];
  const g = new THREE.Group();
  for (const [k, ge] of geo) {
    const m = new THREE.Mesh(ge, M[k]());
    m.castShadow = true;
    g.add(m);
  }
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.030, 0.17 + L);
  g.add(muzzle);
  return { group: g, muzzle, hammer: null, cock() {}, long: true };
}
