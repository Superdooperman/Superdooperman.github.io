// The bay: baked sculpt, western tack, and a gait that blends stand, walk and lope. Faces +Z.
import * as THREE from 'three';
import { mesh, tex } from '../engine/assets.js';
import { loft, tube, plate, xf, Bucket } from '../engine/geo.js';
import { lerp, smooth, damp, vnoise } from '../engine/noise.js';
import { M } from './materials.js';

/** Sheet draped over the barrel: half-angle ang, from z0 to z1. */
function drape(z0, z1, ang, lift, { nz = 16, na = 28, tile = 0.4, drop = 0 } = {}) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= nz; i++) {
    const z = z0 + ((z1 - z0) * i) / nz;
    const a = 0.262 - 0.05 * Math.abs(z) ** 2 + lift;
    const b = 0.335 + lift + 0.02 * smooth(0.1, 0.4, z);
    for (let j = 0; j <= na; j++) {
      const f = j / na;
      const th = (f * 2 - 1) * ang;
      const hang = Math.max(0, Math.abs(th) - 1.45);
      const s = Math.sin(Math.max(-1.5, Math.min(1.5, th)));
      const c = Math.cos(Math.max(-1.5, Math.min(1.5, th)));
      const r = 1 + (vnoise(z * 9, f * 9, 5) - 0.5) * 0.02;
      pos.push(s * a * r, 1.205 + c * b * r - hang * 0.28 - drop * Math.abs(s), z);
      uv.push((z - z0) / tile, (f * ang * 0.6) / tile);
      if (i && j) {
        const q = i * (na + 1) + j;
        idx.push(q - na - 2, q - 1, q - na - 1, q - na - 1, q - 1, q);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

let tackGeo = null;
function tack() {
  if (tackGeo) return tackGeo;
  const b = new Bucket();
  const L = 0x6b3c1f;
  const D = 0x3a2213;
  // blanket with woven stripes
  b.add('cloth', drape(-0.36, 0.36, 1.32, 0.012), { color: 0x7e2c20 });
  for (const z of [-0.33, -0.27, 0.27, 0.33]) b.add('cloth', drape(z - 0.012, z + 0.012, 1.325, 0.0145, { nz: 2 }), { color: 0xcdb98c });
  for (const z of [-0.30, 0.30]) b.add('cloth', drape(z - 0.010, z + 0.010, 1.325, 0.0145, { nz: 2 }), { color: 0x2b3a44 });
  // saddle: skirt, seat, swell, horn, cantle
  b.add('leather', drape(-0.25, 0.25, 1.05, 0.026, { nz: 10 }), { color: L });
  b.add('leather', loft([
    { p: [0, 1.665, -0.235], a: 0.10, b: 0.008, n: 2.2 }, { p: [0, 1.640, -0.205], a: 0.135, b: 0.030, n: 2.4 }, { p: [0, 1.585, -0.13], a: 0.135, b: 0.034, n: 2.4 }, { p: [0, 1.570, -0.02], a: 0.095, b: 0.032, n: 2.4 },
    { p: [0, 1.580, 0.08], a: 0.080, b: 0.034, n: 2.4 }, { p: [0, 1.615, 0.145], a: 0.105, b: 0.044, n: 2.2 }, { p: [0, 1.625, 0.185], a: 0.085, b: 0.036, n: 2.2 }, { p: [0, 1.60, 0.215], a: 0.04, b: 0.02 }].map((k) => ({ ...k, u: [0, 1, 0] })), { radial: 26, sub: 4, tile: 0.3, capA: true, capB: true, flip: true }), { color: L });
  b.add('leather', loft([{ p: [0, 1.63, 0.175], a: 0.020, b: 0.022 }, { p: [0, 1.685, 0.195], a: 0.014, b: 0.015 }, { p: [0, 1.705, 0.203], a: 0.028, b: 0.030 }, { p: [0, 1.715, 0.205], a: 0.024, b: 0.026 }], { radial: 16, sub: 3, tile: 0.2, capB: true, flip: true }), { color: D });
  for (const s of [1, -1]) {
    // fenders and stirrups
    b.add('leather', loft([{ p: [s * 0.225, 1.47, 0.02], a: 0.008, b: 0.055, n: 4 }, { p: [s * 0.295, 1.28, 0.03], a: 0.007, b: 0.090, n: 4 }, { p: [s * 0.325, 1.12, 0.06], a: 0.006, b: 0.055, n: 4 }, { p: [s * 0.332, 1.02, 0.08], a: 0.005, b: 0.022, n: 4 }], { radial: 14, sub: 4, tile: 0.3 }), { color: L });
    b.add('grip', tube([[s * 0.332, 1.015, 0.085], [s * 0.382, 0.99, 0.09], [s * 0.398, 0.93, 0.095], [s * 0.392, 0.895, 0.097], [s * 0.335, 0.888, 0.098], [s * 0.278, 0.895, 0.097], [s * 0.272, 0.93, 0.095], [s * 0.285, 0.99, 0.09]], 0.011, { seg: 40, radial: 8, closed: true }), { m: xf(0, 0, 0), color: 0x7a5432 });
    // saddlebags
    b.add('leather', loft([{ p: [s * 0.215, 1.44, -0.40], a: 0.03, b: 0.10, n: 4 }, { p: [s * 0.265, 1.36, -0.40], a: 0.052, b: 0.125, n: 3.5 }, { p: [s * 0.285, 1.22, -0.40], a: 0.056, b: 0.125, n: 3.5 }, { p: [s * 0.280, 1.13, -0.40], a: 0.038, b: 0.110, n: 3.2 }], { radial: 24, sub: 4, tile: 0.3, capA: true, capB: true }), { color: 0x5a351c });
    b.add('leather', plate([[-0.115, 0], [0.115, 0], [0.105, -0.13], [0, -0.17], [-0.105, -0.13]], 0.010, 0.003), { m: xf(s * 0.318, 1.41, -0.40, 0, (s * Math.PI) / 2, s * -0.10), color: 0x6b3f22 });
    b.add('metal', new THREE.TorusGeometry(0.012, 0.0026, 6, 14), { m: xf(s * 0.338, 1.275, -0.40, 0, Math.PI / 2, 0), color: 0xb98a3e });
  }
  b.add('leather', drape(-0.47, -0.33, 1.05, 0.020, { nz: 4 }), { color: 0x5a351c });
  // bedroll and rope
  const roll = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8 - 0.5; roll.push({ p: [t * 0.56, 1.665 - t * t * 0.42, -0.335], a: 0.066, b: 0.066, u: [0, 1, 0] }); }
  b.add('cloth', loft(roll, { radial: 20, sub: 2, tile: 0.4, capA: true, capB: true, disp: (f, t) => Math.sin(t * 60) * 0.002 }), { color: 0x8b8168 });
  for (const x of [-0.17, 0.17]) b.add('leather', new THREE.TorusGeometry(0.070, 0.005, 6, 28), { m: xf(x, 1.655, -0.335, 0, Math.PI / 2, 0), color: D });
  for (let i = 0; i < 4; i++) b.add('fleece', new THREE.TorusGeometry(0.095 - i * 0.004, 0.0065, 7, 36), { m: xf(0.205 + i * 0.010, 1.50 - i * 0.004, 0.195, 0.1, Math.PI / 2 - 0.5, 0.2 * i), color: 0xc9ac78 });
  // cinch and breast collar
  const ring = (z, lift, w, color, a0 = 0) => {
    const k = [];
    for (let i = 0; i <= 30; i++) { const th = a0 + ((Math.PI * 2 - a0 * 2) * i) / 30; k.push({ p: [Math.sin(th) * (0.262 + lift), 1.20 + Math.cos(th) * (Math.cos(th) > 0 ? 0.34 : 0.305 + lift), z], a: w, b: 0.005, n: 5, u: [Math.sin(th), Math.cos(th), 0] }); }
    b.add('leather', loft(k, { radial: 8, sub: 1, tile: 0.3 }), { color });
  };
  ring(0.12, 0.022, 0.028, D, 0.9);
  b.add('leather', tube([[0.235, 1.42, 0.22], [0.262, 1.28, 0.46], [0.17, 1.18, 0.69], [0, 1.15, 0.765], [-0.17, 1.18, 0.69], [-0.262, 1.28, 0.46], [-0.235, 1.42, 0.22]], 0.010, { seg: 60, radial: 7 }), { color: L });
  tackGeo = b.merge();
  return tackGeo;
}

let bridleGeo = null;
function bridle() {
  if (bridleGeo) return bridleGeo;
  const b = new Bucket();
  const c = 0x3a2213;
  const o = [0, 1.90, 1.00]; // head joint
  const loop = (pts, r, col = c) => b.add('leather', tube(pts.map((p) => [p[0] - o[0], p[1] - o[1], p[2] - o[2]]), r, { seg: 44, radial: 6, closed: true }), { color: col });
  loop([[0.071, 1.655, 1.225], [0.030, 1.715, 1.270], [-0.030, 1.715, 1.270], [-0.071, 1.655, 1.225], [-0.045, 1.585, 1.225], [0.045, 1.585, 1.225]], 0.0065); // noseband
  loop([[0.094, 1.86, 1.02], [0.050, 1.955, 1.035], [0, 1.965, 1.04], [-0.050, 1.955, 1.035], [-0.094, 1.86, 1.02], [-0.076, 1.73, 1.02], [0, 1.695, 1.03], [0.076, 1.73, 1.02]], 0.0060); // brow and throat
  for (const s of [1, -1]) {
    b.add('leather', tube([[s * 0.088, 1.90 - 1.90, 0.02], [s * 0.096, -0.10, 0.08], [s * 0.080, -0.24, 0.225], [s * 0.066, -0.315, 0.335]], 0.0058, { seg: 30, radial: 6 }), { color: c });
    b.add('metal', new THREE.TorusGeometry(0.020, 0.0035, 8, 22), { m: xf(s * 0.064, -0.322, 0.345, 0, Math.PI / 2, 0), color: 0xb7b0a4 });
    b.add('metal', new THREE.SphereGeometry(0.013, 12, 8), { m: xf(s * 0.095, -0.035, 0.030, 0, 0, 0, 0.5, 1, 1), color: 0xb98a3e });
    // the eye
    b.add('glass', new THREE.SphereGeometry(0.0205, 16, 12), { m: xf(s * 0.070, 1.838 - 1.90, 0.082) });
  }
  bridleGeo = b.merge();
  return bridleGeo;
}

export function createHorse({ coat = null, saddled = true } = {}) {
  const geo = mesh('horse');
  const root = new THREE.Group();
  const bones = [];
  const B = {};
  const abs = [];
  for (const [name, parent, x, y, z] of geo.userData.meta.bones) {
    const b = new THREE.Bone();
    const p = new THREE.Vector3(x, y, z);
    abs.push(p);
    if (parent >= 0) {
      b.position.copy(p).sub(abs[parent]);
      bones[parent].add(b);
    } else {
      b.position.copy(p);
      root.add(b);
    }
    B[name] = b;
    bones.push(b);
  }
  root.updateMatrixWorld(true);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.70, side: THREE.DoubleSide, normalMap: tex('leather_n'), normalScale: new THREE.Vector2(0.22, 0.22), envMapIntensity: 0.85 });
  if (coat) mat.color.set(coat);
  const body = new THREE.SkinnedMesh(geo, mat);
  body.castShadow = body.receiveShadow = true;
  body.frustumCulled = false;
  root.add(body);
  body.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
  const add = (parts, parent, off) => {
    for (const [k, g] of parts) {
      const m = new THREE.Mesh(g, M[k]());
      m.castShadow = m.receiveShadow = true;
      m.position.copy(off);
      parent.add(m);
    }
  };
  add(bridle(), B.head, new THREE.Vector3());
  if (saddled) add(tack(), B.body, new THREE.Vector3(0, -1.24, 0));
  const seat = new THREE.Object3D();
  seat.position.set(0, 0.375, -0.02);
  B.body.add(seat);

  // reins: from the bit to the rider's left hand (or the horn)
  const reinMat = M.leather();
  const N = 18;
  const reinGeo = new THREE.BufferGeometry();
  const rp = new Float32Array(N * 2 * 2 * 3);
  reinGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  reinGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(rp.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  reinGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * 2 * 2 * 2), 2));
  reinGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(rp.length).fill(0.05), 3));
  const ri = [];
  for (let s = 0; s < 2; s++) for (let i = 0; i < N - 1; i++) { const a = (s * N + i) * 2; ri.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  reinGeo.setIndex(ri);
  const reins = new THREE.Mesh(reinGeo, reinMat);
  reins.frustumCulled = false;
  reins.castShadow = true;
  root.add(reins);

  const bit = [new THREE.Vector3(), new THREE.Vector3()];
  const hand = new THREE.Vector3();
  const im = new THREE.Matrix4();
  const h = {
    root, B, seat, body,
    speed: 0, phase: Math.random(), t: Math.random() * 20, turn: 0, headDrop: 0, hand: null, step: null, last: 0,
    update(dt) {
      h.t += dt;
      const t = h.t;
      const v = h.speed;
      const go = smooth(0.05, 0.8, v);
      const lope = smooth(3.2, 5.4, v);
      const stride = lerp(1.75, 4.3, lope);
      h.phase = (h.phase + (v * dt) / stride) % 1;
      const ph = h.phase;
      if (h.step && go > 0.3) for (const o of lope > 0.5 ? [0.05, 0.32, 0.38, 0.62] : [0, 0.25, 0.5, 0.75]) if (h.last < o && ph >= o || (ph < h.last && (o < ph || o > h.last))) h.step(o);
      h.last = ph;
      const w = ph * Math.PI * 2;
      const bob = go * (1 - lope) * Math.sin(w * 2) * 0.016 + lope * Math.sin(w + 0.6) * 0.070;
      const pitch = go * (1 - lope) * Math.sin(w * 2 + 1) * 0.012 + lope * Math.sin(w - 0.5) * 0.085;
      const idle = 1 - go;
      B.body.position.y = 1.24 + bob - lope * 0.03;
      B.body.rotation.set(pitch, h.turn * 0.12, h.turn * 0.10 + go * Math.sin(w) * 0.012);
      const graze = h.headDrop;
      B.neck1.rotation.set(-pitch * 0.9 + go * Math.sin(w * 2 + 2) * 0.045 * (1 - lope) + lope * (0.24 + Math.sin(w + 2) * 0.10) + idle * Math.sin(t * 0.5) * 0.02 + graze * 1.0, h.turn * 0.25 + idle * Math.sin(t * 0.23) * 0.06, 0);
      B.neck2.rotation.set(lope * 0.08 + graze * 0.55 + idle * Math.sin(t * 0.5 + 1) * 0.02, h.turn * 0.2 + idle * Math.sin(t * 0.23 + 0.4) * 0.10, 0);
      B.head.rotation.set(-lope * 0.20 - graze * 0.35 + go * Math.sin(w * 2 + 3) * 0.03, idle * Math.sin(t * 0.31) * 0.05, idle * Math.sin(t * 0.7) * 0.015);
      B.jaw.rotation.x = Math.max(0, Math.sin(t * 1.9)) * 0.05 * idle;
      const swish = Math.sin(t * 1.1) * 0.12 + Math.max(0, Math.sin(t * 0.37)) * Math.sin(t * 5) * 0.22 * idle;
      B.tail1.rotation.set(-lope * 0.55 - go * 0.08, swish, 0);
      B.tail2.rotation.set(-lope * 0.35 + Math.sin(w * 2) * 0.05 * go, swish * 0.9, 0);
      const legs = [['f', 'L', lerp(0.25, 0.62, lope)], ['f', 'R', lerp(0.75, 0.40, lope)], ['h', 'L', lerp(0, 0.28, lope)], ['h', 'R', lerp(0.5, 0.02, lope)]];
      for (const [k, S, off] of legs) {
        const p = (ph - off + 2) % 1;
        const st = lerp(0.62, 0.36, lope);
        const A = lerp(0.30, 0.56, lope) * go;
        let a;
        let fold = 0;
        if (p < st) a = lerp(-A, A, p / st);
        else {
          const q = (p - st) / (1 - st);
          a = lerp(A, -A, q * q * (3 - 2 * q));
          fold = Math.sin(Math.PI * q ** 0.85) * go;
        }
        const press = p < st ? Math.sin((p / st) * Math.PI) * go : 0;
        const comp = pitch; // keep the feet under a rocking body
        if (k === 'f') {
          B[`fu${S}`].rotation.set(a * 0.85 - fold * lerp(0.18, 0.55, lope) - comp, 0, 0);
          B[`fl${S}`].rotation.set(a * 0.10 - fold * lerp(0.15, 0.35, lope), 0, 0);
          B[`fc${S}`].rotation.set(fold * lerp(0.85, 1.75, lope), 0, 0);
          B[`fh${S}`].rotation.set(fold * 0.7 - press * 0.24, 0, 0);
        } else {
          const rest = S === 'L' ? idle * 0 : 0;
          B[`hu${S}`].rotation.set(a * 0.85 - fold * lerp(0.25, 0.50, lope) - comp + rest, 0, 0);
          B[`hl${S}`].rotation.set(fold * lerp(0.55, 0.95, lope) + a * 0.10, 0, 0);
          B[`hc${S}`].rotation.set(-fold * lerp(0.60, 0.95, lope) + a * 0.06, 0, 0);
          B[`hh${S}`].rotation.set(fold * 0.9 - press * 0.22, 0, 0);
        }
      }
      h.reinsUpdate();
    },
    reinsUpdate() {
      root.updateMatrixWorld(true);
      im.copy(root.matrixWorld).invert();
      if (h.hand) h.hand.getWorldPosition(hand).applyMatrix4(im);
      else hand.set(0, 1.70, 0.22);
      let o = 0;
      for (let s = 0; s < 2; s++) {
        const k = s ? -1 : 1;
        bit[s].set(k * 0.066, -0.33, 0.345).applyMatrix4(B.head.matrixWorld).applyMatrix4(im);
        for (let i = 0; i < N; i++) {
          const t = i / (N - 1);
          const sag = Math.sin(t * Math.PI);
          const x = lerp(bit[s].x, hand.x + k * 0.012, t) + k * sag * 0.085;
          const y = lerp(bit[s].y, hand.y, t) - sag * 0.12;
          const z = lerp(bit[s].z, hand.z, t);
          rp.set([x, y + 0.008, z, x, y - 0.008, z], o);
          o += 6;
        }
      }
      reinGeo.attributes.position.needsUpdate = true;
    },
  };
  void damp;
  h.update(0);
  return h;
}
