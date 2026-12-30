// Geometry kit: smooth lofts, tubes, plates and a bucket that merges parts by material.
import * as THREE from 'three';

const e = new THREE.Euler();
const q = new THREE.Quaternion();
/** Transform from plain numbers. */
export const xf = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

export const cat = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/**
 * Skin rings into a tube. Ring: { p:[x,y,z], a, b, n=2, d?:[dx,dy,dz], u?:[..] }.
 * a is the half-width across, b the half-depth toward u; n is the superellipse power.
 * from/to (turns, 0 = front, + toward the figure's left) leave an open front or back.
 */
export function loft(keys, { radial = 24, sub = 3, tile = 0.45, disp = null, from = 0, to = 1, capA = false, capB = false, flip = false } = {}) {
  const rings = [];
  const F = ['a', 'b', 'n'];
  const K = keys.map((k) => ({ n: 2, ...k }));
  for (let i = 0; i < K.length; i++) {
    const last = i === K.length - 1;
    const p0 = K[Math.max(0, i - 1)];
    const p1 = K[i];
    const p2 = K[Math.min(K.length - 1, i + 1)];
    const p3 = K[Math.min(K.length - 1, i + 2)];
    const steps = last ? 1 : p1.hard ? 1 : sub;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const r = { p: [0, 1, 2].map((c) => cat(p0.p[c], p1.p[c], p2.p[c], p3.p[c], t)) };
      for (const f of F) r[f] = Math.max(1e-4, cat(p0[f], p1[f], p2[f], p3[f], t));
      r.u = p1.u && p2.u ? [0, 1, 2].map((c) => p1.u[c] + (p2.u[c] - p1.u[c]) * t) : null;
      r.d = p1.d && p2.d ? [0, 1, 2].map((c) => p1.d[c] + (p2.d[c] - p1.d[c]) * t) : null;
      rings.push(r);
    }
  }
  const n = rings.length;
  const cols = radial + 1;
  const pos = new Float32Array(n * cols * 3 + 6);
  const uv = new Float32Array(n * cols * 2 + 4);
  const dir = new THREE.Vector3();
  const up = new THREE.Vector3();
  const rt = new THREE.Vector3();
  let len = 0;
  let peri = 0;
  for (const r of rings) peri += (r.a + r.b) * Math.PI;
  const reps = Math.max(1, Math.round(peri / n / tile));
  const [e0, e1] = [rings[0].p, rings[n - 1].p];
  const alongZ = Math.abs(e1[2] - e0[2]) > 0.9 * Math.hypot(e1[0] - e0[0], e1[1] - e0[1], e1[2] - e0[2]); // +Z cannot be "up" for these
  for (let i = 0; i < n; i++) {
    const r = rings[i];
    const A = rings[Math.max(0, i - 1)].p;
    const B = rings[Math.min(n - 1, i + 1)].p;
    if (r.d) dir.set(...r.d);
    else dir.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
    dir.normalize();
    if (r.u) up.set(...r.u);
    else if (alongZ) up.set(0, 1, 0);
    else up.set(0, 0, 1);
    up.addScaledVector(dir, -up.dot(dir)).normalize();
    rt.crossVectors(up, dir).normalize(); // for a tube running down, +rt is the figure's left
    if (i) len += Math.hypot(r.p[0] - rings[i - 1].p[0], r.p[1] - rings[i - 1].p[1], r.p[2] - rings[i - 1].p[2]);
    for (let j = 0; j < cols; j++) {
      const f = from + ((to - from) * j) / radial;
      const th = f * Math.PI * 2;
      const c = Math.cos(th);
      const s = Math.sin(th);
      const pw = 2 / r.n;
      let cu = Math.sign(c) * Math.abs(c) ** pw;
      let cs = Math.sign(s) * Math.abs(s) ** pw;
      if (disp) {
        const k = 1 + disp(f, i / (n - 1), len, r) / ((r.a + r.b) / 2);
        cu *= k;
        cs *= k;
      }
      const o = (i * cols + j) * 3;
      pos[o] = r.p[0] + rt.x * cs * r.a + up.x * cu * r.b;
      pos[o + 1] = r.p[1] + rt.y * cs * r.a + up.y * cu * r.b;
      pos[o + 2] = r.p[2] + rt.z * cs * r.a + up.z * cu * r.b;
      const w = (i * cols + j) * 2;
      uv[w] = f * reps;
      uv[w + 1] = -len / tile;
    }
  }
  const idx = [];
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * cols + j;
      const c = a + cols;
      idx.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }
  let vc = n * cols;
  const cap = (ri, rev) => {
    pos.set(rings[ri].p, vc * 3);
    uv.set([0.5, 0], vc * 2);
    for (let j = 0; j < radial; j++) {
      const a = ri * cols + j;
      if (rev) idx.push(vc, a, a + 1);
      else idx.push(vc, a + 1, a);
    }
    vc++;
  };
  if (capA) cap(0, true);
  if (capB) cap(n - 1, false);
  if (flip) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, vc * 3).slice(), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv.subarray(0, vc * 2).slice(), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (to - from > 0.999) {
    const N = g.attributes.normal;
    for (let i = 0; i < n; i++) {
      const a = i * cols;
      const b = a + radial;
      dir.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize();
      N.setXYZ(a, dir.x, dir.y, dir.z);
      N.setXYZ(b, dir.x, dir.y, dir.z);
    }
  }
  return g;
}

/** Round tube through points; r may be a number or (t) => radius. */
export function tube(points, r, { radial = 8, seg = 24, closed = false, tile = 0.2 } = {}) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))), closed);
  const g = new THREE.TubeGeometry(c, seg, 1, radial, closed);
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const uv = g.attributes.uv;
  const L = c.getLength();
  const cols = radial + 1;
  for (let i = 0; i < pos.count; i++) {
    const t = Math.floor(i / cols) / seg;
    const k = typeof r === 'function' ? r(t) : r;
    pos.setXYZ(i, pos.getX(i) + nor.getX(i) * (k - 1), pos.getY(i) + nor.getY(i) * (k - 1), pos.getZ(i) + nor.getZ(i) * (k - 1));
    uv.setXY(i, (t * L) / tile, uv.getY(i));
  }
  if (typeof r === 'function') g.computeVertexNormals();
  return g;
}

/** Extrude a [x, y] outline along z, centred, with a small bevel. */
export function plate(pts, depth, bevel = 0.001, holes = []) {
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(...p))));
  const g = new THREE.ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -depth / 2 + bevel);
  return g;
}

/** Collects geometries per material key and merges each bucket once. */
export class Bucket {
  constructor() { this.m = new Map(); }

  add(key, g, { m = null, color = null, uv = 1, ao = null } = {}) {
    let geo = g;
    if (m) geo = g.clone().applyMatrix4(m);
    if (m && m.determinant() < 0) flipWinding(geo);
    if (!this.m.has(key)) this.m.set(key, []);
    this.m.get(key).push({ geo, color: color === null ? null : new THREE.Color(color), uv, ao });
    return this;
  }

  /** key -> merged geometry with position, normal, uv and color. */
  merge() {
    const out = new Map();
    for (const [key, parts] of this.m) out.set(key, mergeParts(parts));
    return out;
  }

  /** Adds one mesh per material to a parent. */
  build(parent, mats, { cast = true, receive = true } = {}) {
    const res = {};
    for (const [key, geo] of this.merge()) {
      const mat = mats[key];
      if (!mat) throw new Error(`no material ${key}`);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = cast && !mat.userData.noCast;
      mesh.receiveShadow = receive;
      mesh.name = key;
      parent.add(mesh);
      res[key] = mesh;
    }
    return res;
  }
}

export function flipWinding(g) {
  const ix = g.index;
  if (ix) {
    for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i);
      ix.setX(i, ix.getX(i + 1));
      ix.setX(i + 1, a);
    }
  } else {
    for (const k of Object.keys(g.attributes)) {
      const at = g.attributes[k];
      const s = at.itemSize;
      for (let i = 0; i < at.count; i += 3) {
        for (let c = 0; c < s; c++) {
          const x = at.array[i * s + c];
          at.array[i * s + c] = at.array[(i + 1) * s + c];
          at.array[(i + 1) * s + c] = x;
        }
      }
    }
  }
  return g;
}

export function mergeParts(parts) {
  let nv = 0;
  let ni = 0;
  for (const { geo } of parts) {
    nv += geo.attributes.position.count;
    ni += geo.index ? geo.index.count : geo.attributes.position.count;
  }
  const pos = new Float32Array(nv * 3);
  const nor = new Float32Array(nv * 3);
  const uv = new Float32Array(nv * 2);
  const col = new Float32Array(nv * 3).fill(1);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0;
  let k = 0;
  for (const { geo, color, uv: us, ao } of parts) {
    const P = geo.attributes.position;
    const n = P.count;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    pos.set(P.array.subarray ? P.array.subarray(0, n * 3) : P.array, v * 3);
    nor.set(geo.attributes.normal.array.subarray(0, n * 3), v * 3);
    const U = geo.attributes.uv;
    if (U) for (let i = 0; i < n; i++) uv.set([U.getX(i) * us, U.getY(i) * us], (v + i) * 2);
    const C = geo.attributes.color;
    for (let i = 0; i < n; i++) {
      const a = ao ? ao(P.getX(i), P.getY(i), P.getZ(i)) : 1;
      const o = (v + i) * 3;
      col[o] = (C ? C.getX(i) : 1) * (color ? color.r : 1) * a;
      col[o + 1] = (C ? C.getY(i) : 1) * (color ? color.g : 1) * a;
      col[o + 2] = (C ? C.getZ(i) : 1) * (color ? color.b : 1) * a;
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) idx[k++] = geo.index.array[i] + v;
    else for (let i = 0; i < n; i++) idx[k++] = v + i;
    v += n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
