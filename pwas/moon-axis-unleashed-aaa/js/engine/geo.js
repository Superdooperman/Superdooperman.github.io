// Geometry kit: lofted fuselages, airfoil wings, and material-bucketed merging.
import * as THREE from 'three';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

/** Compose a transform matrix from plain numbers. */
export function xf(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _q.setFromEuler(_e.set(rx, ry, rz));
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(sx, sy, sz));
}

export const box = (w, h, d, sw = 1, sh = 1, sd = 1) => new THREE.BoxGeometry(w, h, d, sw, sh, sd);
export const cyl = (rt, rb, h, seg = 16, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
/** Cylinder whose axis runs along Z (rt at -Z / nose side). */
export const cylZ = (rFront, rBack, len, seg = 16, open = false) => new THREE.CylinderGeometry(rFront, rBack, len, seg, 1, open).rotateX(-Math.PI / 2);
export const sphere = (r, a = 18, b = 12) => new THREE.SphereGeometry(r, a, b);
export const torus = (r, t, a = 10, b = 28, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, a, b, arc);

function catmull(a, b, c, d, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
}

/**
 * Skin a body from cross sections ordered nose (-Z) to tail (+Z).
 * Section: { z, w, h, y=0, n=2, top=1, bot=1 }. w/h are half extents; n is the superellipse power.
 * UV: u runs nose to tail, v runs around from the belly via +X.
 */
export function loft(sections, { radial = 28, smooth = 4, capNose = true, capTail = true } = {}) {
  const s = sections.map((q) => ({ y: 0, x: 0, n: 2, top: 1, bot: 1, ...q }));
  const rings = [];
  const keys = ['z', 'w', 'h', 'y', 'x', 'n', 'top', 'bot'];
  for (let i = 0; i < s.length - 1; i++) {
    const p0 = s[Math.max(0, i - 1)];
    const p1 = s[i];
    const p2 = s[i + 1];
    const p3 = s[Math.min(s.length - 1, i + 2)];
    const steps = p1.hard || p2.hard ? 1 : smooth;
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const r = {};
      for (const key of keys) r[key] = steps === 1 ? p1[key] : catmull(p0[key], p1[key], p2[key], p3[key], t);
      r.w = Math.max(0.002, r.w);
      r.h = Math.max(0.002, r.h);
      rings.push(r);
    }
  }
  rings.push({ ...s[s.length - 1] });
  const z0 = rings[0].z;
  const len = rings[rings.length - 1].z - z0 || 1;
  const pos = [];
  const uv = [];
  const idx = [];
  const cols = radial + 1;
  for (const r of rings) {
    for (let j = 0; j <= radial; j++) {
      const th = (j / radial) * Math.PI * 2;
      const sn = Math.sin(th);
      const cs = -Math.cos(th);
      const p = 2 / r.n;
      const x = Math.sign(sn) * Math.pow(Math.abs(sn), p) * r.w;
      const y = Math.sign(cs) * Math.pow(Math.abs(cs), p) * r.h * (cs > 0 ? r.top : r.bot);
      pos.push(r.x + x, r.y + y, r.z);
      uv.push((r.z - z0) / len, j / radial);
    }
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = a + cols;
      idx.push(a, b, c, b, c + 1, c);
    }
  }
  const cap = (ri, flip) => {
    const r = rings[ri];
    const c = pos.length / 3;
    pos.push(r.x, r.y, r.z);
    uv.push((r.z - z0) / len, 0.5);
    for (let j = 0; j < radial; j++) {
      const a = ri * cols + j;
      if (flip) idx.push(c, a, a + 1);
      else idx.push(c, a + 1, a);
    }
  };
  if (capNose) cap(0, false);
  if (capTail) cap(rings.length - 1, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const nrm = g.attributes.normal;
  for (let i = 0; i < rings.length; i++) {
    const a = i * cols;
    const b = a + radial;
    const nx = nrm.getX(a) + nrm.getX(b);
    const ny = nrm.getY(a) + nrm.getY(b);
    const nz = nrm.getZ(a) + nrm.getZ(b);
    const l = Math.hypot(nx, ny, nz) || 1;
    nrm.setXYZ(a, nx / l, ny / l, nz / l);
    nrm.setXYZ(b, nx / l, ny / l, nz / l);
  }
  return g;
}

const PROFILE = (() => {
  // NACA-style half thickness for a unit chord, thickest near 30 %.
  const n = 9;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const x = 0.5 * (1 - Math.cos((Math.PI * i) / n));
    const y = 5 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    pts.push([x, y]);
  }
  return pts;
})();

/**
 * Airfoil surface through stations ordered root to tip.
 * Station: { x, y, z, c, t=0.12 }: leading-edge position, chord (toward +Z) and thickness ratio.
 * UV: u root to tip; v 0..0.5 upper surface leading to trailing edge, 0.5..1 lower surface.
 */
export function wing(stations, { smooth = 3, roundTip = true } = {}) {
  let st = stations.map((q) => ({ t: 0.12, ...q }));
  if (smooth > 1 && st.length > 2) {
    const out = [];
    for (let i = 0; i < st.length - 1; i++) {
      const p0 = st[Math.max(0, i - 1)];
      const p1 = st[i];
      const p2 = st[i + 1];
      const p3 = st[Math.min(st.length - 1, i + 2)];
      const steps = p1.hard || p2.hard ? 1 : smooth;
      for (let k = 0; k < steps; k++) {
        const r = {};
        for (const key of ['x', 'y', 'z', 'c', 't']) r[key] = steps === 1 ? p1[key] : catmull(p0[key], p1[key], p2[key], p3[key], k / steps);
        out.push(r);
      }
    }
    out.push({ ...st[st.length - 1] });
    st = out;
  }
  if (roundTip) {
    const a = st[st.length - 2];
    const b = st[st.length - 1];
    const dl = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1;
    const ux = (b.x - a.x) / dl;
    const uy = (b.y - a.y) / dl;
    const e = b.c * 0.3;
    for (const [k, cs] of [[0.4, 0.93], [0.75, 0.7], [0.95, 0.4], [1, 0.12]]) {
      st.push({ x: b.x + ux * e * k, y: b.y + uy * e * k, z: b.z + b.c * (1 - cs) * 0.42, c: b.c * cs, t: b.t * (1 - k * 0.55) });
    }
  }
  const n = PROFILE.length;
  const cols = n * 2;
  const pos = [];
  const uv = [];
  const idx = [];
  let span = 0;
  const acc = [0];
  for (let i = 1; i < st.length; i++) {
    span += Math.hypot(st[i].x - st[i - 1].x, st[i].y - st[i - 1].y);
    acc.push(span);
  }
  for (let i = 0; i < st.length; i++) {
    const s = st[i];
    const a = st[Math.max(0, i - 1)];
    const b = st[Math.min(st.length - 1, i + 1)];
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    // chord (0,0,1) x span (dx,dy,0) = (-dy, dx, 0)
    for (let k = 0; k < cols; k++) {
      const upper = k < n;
      const p = upper ? PROFILE[n - 1 - k] : PROFILE[k - n];
      const h = p[1] * s.t * s.c * (upper ? 1 : -0.72);
      pos.push(s.x - dy * h, s.y + dx * h, s.z + p[0] * s.c);
      uv.push(acc[i] / (span || 1), upper ? p[0] * 0.5 : 0.5 + p[0] * 0.5);
    }
  }
  for (let i = 0; i < st.length - 1; i++) {
    for (let k = 0; k < cols - 1; k++) {
      if (k === n - 1) continue;
      const a = i * cols + k;
      const b = a + cols;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const nrm = g.attributes.normal;
  for (let i = 0; i < st.length; i++) {
    const a = i * cols + n - 1;
    const b = a + 1;
    const nx = nrm.getX(a) + nrm.getX(b);
    const ny = nrm.getY(a) + nrm.getY(b);
    const nz = nrm.getZ(a) + nrm.getZ(b);
    const l = Math.hypot(nx, ny, nz) || 1;
    nrm.setXYZ(a, nx / l, ny / l, nz / l);
    nrm.setXYZ(b, nx / l, ny / l, nz / l);
  }
  return g;
}

/** Merge geometries (position, normal, uv, optional colour), applying a matrix to each. */
export function merge(items) {
  let nv = 0;
  let ni = 0;
  for (const it of items) {
    nv += it.geo.attributes.position.count;
    ni += it.geo.index ? it.geo.index.count : it.geo.attributes.position.count;
  }
  const pos = new Float32Array(nv * 3);
  const nor = new Float32Array(nv * 3);
  const uv = new Float32Array(nv * 2);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const nm = new THREE.Matrix3();
  const v = new THREE.Vector3();
  let vo = 0;
  let io = 0;
  for (const { geo, m, uvs } of items) {
    const p = geo.attributes.position;
    const n = geo.attributes.normal;
    const t = geo.attributes.uv;
    const mat = m || _m.identity();
    nm.getNormalMatrix(mat);
    const flip = mat.determinant() < 0;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mat);
      pos[(vo + i) * 3] = v.x;
      pos[(vo + i) * 3 + 1] = v.y;
      pos[(vo + i) * 3 + 2] = v.z;
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      nor[(vo + i) * 3] = v.x;
      nor[(vo + i) * 3 + 1] = v.y;
      nor[(vo + i) * 3 + 2] = v.z;
      if (t) {
        uv[(vo + i) * 2] = t.getX(i) * (uvs ? uvs[0] : 1) + (uvs?.[2] || 0);
        uv[(vo + i) * 2 + 1] = t.getY(i) * (uvs ? uvs[1] : 1) + (uvs?.[3] || 0);
      }
    }
    const cnt = geo.index ? geo.index.count : p.count;
    for (let i = 0; i < cnt; i += 3) {
      const a = geo.index ? geo.index.getX(i) : i;
      const b = geo.index ? geo.index.getX(i + 1) : i + 1;
      const c = geo.index ? geo.index.getX(i + 2) : i + 2;
      idx[io + i] = vo + a;
      idx[io + i + 1] = vo + (flip ? c : b);
      idx[io + i + 2] = vo + (flip ? b : c);
    }
    vo += p.count;
    io += cnt;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

const MIRROR = new THREE.Matrix4().makeScale(-1, 1, 1);

/** Collects parts by material key and bakes one mesh per material. uvs = [scaleU, scaleV, offsetU, offsetV]. */
export class Kit {
  constructor() {
    this.parts = new Map();
  }

  add(key, geo, m = null, uvs = null) {
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key).push({ geo, m, uvs });
    return this;
  }

  /** Add a part and its mirror image across X. */
  pair(key, geo, m = null, uvs = null) {
    this.add(key, geo, m, uvs);
    const mm = m ? MIRROR.clone().multiply(m) : MIRROR.clone();
    return this.add(key, geo, mm, uvs);
  }

  /** Box whose UVs follow its real size, so tiled plating keeps an even scale. */
  plate(key, w, h, d, m = null, tile = 20) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv;
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) {
      for (let i = 0; i < 4; i++) uv.setXY(f * 4 + i, (uv.getX(f * 4 + i) * dims[f][0]) / tile, (uv.getY(f * 4 + i) * dims[f][1]) / tile);
    }
    return this.add(key, g, m);
  }

  build(mats, { cast = true, receive = true } = {}) {
    const group = new THREE.Group();
    for (const [key, items] of this.parts) {
      const mat = mats[key];
      if (!mat) throw new Error(`Kit: no material "${key}"`);
      const mesh = new THREE.Mesh(merge(items), mat);
      mesh.name = key;
      const solid = !mat.transparent;
      mesh.castShadow = cast && solid && !mat.isMeshBasicMaterial;
      mesh.receiveShadow = receive && solid;
      group.add(mesh);
    }
    return group;
  }
}
