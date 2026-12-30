// Tailoring: every garment is lofted around the bind pose and skinned to the rig, then merged into a few draw calls per person.
import * as THREE from 'three';
import { loft, tube, plate, xf, mergeParts, flipWinding } from '../engine/geo.js';
import { vnoise, smooth, clamp, mulberry } from '../engine/noise.js';
import { BI, BP } from './rig.js';
import { M } from './materials.js';

const A30 = [0.5, -0.8660254];
const ridge = (x, y, s) => 1 - Math.abs(vnoise(x, y, s) * 2 - 1);

// ---------------------------------------------------------------- skin weights: each returns [[bone, weight], ...]
export const W = {
  bone: (n) => () => [[BI[n], 1]],
  torso(x, y, z) {
    const chest = smooth(1.14, 1.32, y);
    const hips = 1 - smooth(0.99, 1.15, y);
    const c = smooth(0.09, 0.18, Math.abs(x)) * smooth(1.34, 1.46, y) * 0.75;
    const nk = smooth(1.515, 1.56, y) * 0.8 * (1 - c);
    const r = (1 - c) * (1 - nk);
    return [[BI.hips, hips * r], [BI.spine, (1 - hips - chest) * r], [BI.chest, chest * r + 1e-5], [BI[x > 0 ? 'clavL' : 'clavR'], c], [BI.neck, nk]];
  },
  arm: (S) => (x, y, z) => {
    const s = S === 'L' ? 1 : -1;
    const t = (x * s - 0.195) * A30[0] + (y - 1.468) * A30[1];
    const up = smooth(0.0, 0.105, t);
    const fo = smooth(0.29 - 0.045, 0.29 + 0.045, t);
    const ha = smooth(0.548, 0.566, t);
    return [[BI[`clav${S}`], 1 - up], [BI[`arm${S}`], up * (1 - fo)], [BI[`fore${S}`], fo * (1 - ha) + 1e-5], [BI[`hand${S}`], ha]];
  },
  leg: (S) => (x, y, z) => {
    const th = 1 - smooth(0.86, 1.0, y + Math.max(0, -z) * 0.35);
    const sh = 1 - smooth(0.45, 0.55, y);
    const ft = 1 - smooth(0.075, 0.125, y);
    return [[BI.hips, 1 - th], [BI[`thigh${S}`], th * (1 - sh) + 1e-5], [BI[`shin${S}`], sh * (1 - ft)], [BI[`foot${S}`], ft]];
  },
  foot: (S) => (x, y, z) => {
    const t = smooth(0.09, 0.14, z);
    const sh = smooth(0.09, 0.14, y);
    return [[BI[`foot${S}`], (1 - t) * (1 - sh) + 1e-5], [BI[`toe${S}`], t * (1 - sh)], [BI[`shin${S}`], sh]];
  },
  /** Coat tails and skirts: hang from the hips, nudged by whichever leg is underneath. */
  tails: (follow = 0.6) => (x, y, z) => {
    if (y > 0.99) return W.torso(x, y, z);
    const d = smooth(0.99, 0.70, y);
    const l = smooth(-0.10, 0.10, x);
    const low = smooth(0.62, 0.36, y) * 0.55;
    const k = d * follow;
    return [[BI.hips, 1 - k], [BI.thighL, k * l * (1 - low)], [BI.thighR, k * (1 - l) * (1 - low)], [BI.shinL, k * l * low], [BI.shinR, k * (1 - l) * low]];
  },
};

/** Gathers skinned parts by material and builds one SkinnedMesh per bucket. */
export class Suit {
  constructor() { this.parts = new Map(); }

  add(key, geo, weight, color, { m = null, uv = 1, ao = null } = {}) {
    let g = geo;
    if (m) {
      g = geo.clone().applyMatrix4(m);
      if (m.determinant() < 0) flipWinding(g);
    }
    const P = g.attributes.position;
    const si = new Uint8Array(P.count * 4);
    const sw = new Float32Array(P.count * 4);
    for (let i = 0; i < P.count; i++) {
      const w = weight(P.getX(i), P.getY(i), P.getZ(i)).filter((e) => e[1] > 0.002).sort((a, b) => b[1] - a[1]).slice(0, 4);
      let t = 0;
      for (const e of w) t += e[1];
      w.forEach((e, k) => {
        si[i * 4 + k] = e[0];
        sw[i * 4 + k] = e[1] / t;
      });
    }
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key).push({ geo: g, color: new THREE.Color(color), uv, ao, si, sw });
    return this;
  }

  build(rig) {
    const out = [];
    for (const [key, parts] of this.parts) {
      const g = mergeParts(parts);
      const n = g.attributes.position.count;
      const si = new Uint8Array(n * 4);
      const sw = new Float32Array(n * 4);
      let o = 0;
      for (const p of parts) {
        si.set(p.si, o);
        sw.set(p.sw, o);
        o += p.si.length;
      }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      const mesh = new THREE.SkinnedMesh(g, M[key]());
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.name = key;
      rig.tilt.add(mesh);
      mesh.bind(rig.skeleton, new THREE.Matrix4());
      out.push(mesh);
    }
    return out;
  }
}

// ---------------------------------------------------------------- garments

const occTorso = (x, y, z) => 1 - 0.45 * smooth(0.10, 0.19, Math.abs(x)) * smooth(1.22, 1.38, y) * (1 - smooth(1.40, 1.46, y));

/** The collar's leaves shade the yoke just below them. */
const occCollar = (x, y, z) => occTorso(x, y, z) * (1 - 0.42 * smooth(1.462, 1.505, y - 0.10 * Math.max(0, 0.06 - Math.abs(x)) + (z < 0 ? -0.045 : 0)));

/** Fold displacement: soft diagonal ridges that bunch near the given stations (0..1 along the loft). */
const folds = (seed, amp, bunch = [], fx = 3, fy = 16) => (f, t) => {
  let k = 0.35;
  for (const [at, w, g] of bunch) k += g * Math.exp(-(((t - at) / w) ** 2));
  const a = Math.cos(f * Math.PI * 2);
  const b = Math.sin(f * Math.PI * 2);
  const n = ridge(a * fx * 0.5 + t * 2.0 + seed, t * fy + b * 1.6, seed) + 0.5 * ridge(b * fx + seed, t * fy * 1.9 + a * 2.2, seed + 3);
  return (n - 0.75) * amp * k;
};

// Where the shirt's yoke lies near the neck: [height, half-width, half-depth, centre z].
const YOKE = [[1.470, 0.171, 0.095, -0.008], [1.492, 0.142, 0.086, -0.012], [1.512, 0.110, 0.079, -0.014], [1.528, 0.090, 0.082, -0.012], [1.543, 0.079, 0.081, -0.010], [1.600, 0.071, 0.071, -0.020]];
function yoke(y) {
  let i = 0;
  while (i < YOKE.length - 2 && y > YOKE[i + 1][0]) i++;
  const t = clamp((y - YOKE[i][0]) / (YOKE[i + 1][0] - YOKE[i][0]));
  return YOKE[i].map((v, k) => v + (YOKE[i + 1][k] - v) * t);
}

/** Turn-down collar in one piece: a closed band round the neck that folds over and falls to two points on the yoke. */
function turnover(s, color, q) {
  const cols = Math.round(64 * q);
  const leaf = q >= 1 ? 9 : 5;
  const pos = [];
  const uv = [];
  const idx = [];
  const put = (f, y, a, b, z) => {
    const th = f * Math.PI * 2;
    pos.push(Math.sin(th) * a, y, Math.cos(th) * b + z);
    uv.push(f * 1.1, y / 0.45);
  };
  const rows = 5 + leaf + 1;
  for (let r = 0; r < rows; r++) {
    for (let j = 0; j <= cols; j++) {
      const t = clamp((r - 4) / leaf); // 0 at the fold, 1 at the edge of the leaf
      const open = r < 3 ? 0 : 0.005 + 0.062 * t; // the leaves part below the button
      const f = open + ((1 - 2 * open) * j) / cols;
      const d = Math.min(f, 1 - f);
      const top = 1.584 - 0.022 * smooth(0.34, 0.02, d) + (vnoise(f * 7, 1, 5) - 0.5) * 0.004 * smooth(0, 0.1, d);
      if (r === 0) put(f, 1.530, 0.078, 0.078, -0.015);
      else if (r === 1) put(f, top - 0.014, 0.0705, 0.0705, -0.0215);
      else if (r === 2) put(f, top - 0.003, 0.0710, 0.0710, -0.0215);
      else if (r === 3) put(f, top, 0.0728, 0.0722, -0.0205);
      else {
        const low = 1.548 - 0.056 * smooth(0.24, 0.075, d);
        const hem = r === rows - 1;
        const y = top - 0.0025 + (low - top + 0.0025) * t + (hem ? 0.0012 : 0);
        const Y = yoke(y);
        const puff = 0.0050 * Math.sin(Math.min(1, t * 1.15) * Math.PI) ** 0.7 * (0.7 + 0.6 * vnoise(f * 9, t * 2, 9)) + (hem ? 0.0012 : 0.0042);
        const lie = 1 - 0.7 * smooth(0.24, 0.40, d); // flat at the nape, where the poncho rides on it
        put(f, y, Math.max(0.0745, Y[1]) + puff * lie, Math.max(0.0738, Y[2]) + puff * lie, Y[3]);
      }
    }
  }
  const n = cols + 1;
  for (let r = 0; r < rows - 1; r++) for (let j = 0; j < cols; j++) { const a = r * n + j; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // shade inside the band, a worn pale fold and a stitched, darker hem
  s.add('cloth', g, W.torso, color, { ao: (x, y, z) => (Math.hypot(x, z + 0.0205) < 0.0722 ? 0.62 : 0.92 + 0.14 * smooth(1.545, 1.575, y)) });
  s.collar = [s.parts.get('cloth').at(-1)];
  s.add('leather', new THREE.SphereGeometry(0.0052, 10, 8), W.torso, 0x3a2c20, { m: xf(0, 1.536, 0.0725, -0.15, 0, 0, 1, 1, 0.4) });
  s.collar.push(s.parts.get('leather').at(-1));
}

export function shirt(s, color, { q = 1, fat = 0, collar = true, fem = false } = {}) {
  const R = Math.round(30 * q);
  const w = fat * 0.03;
  s.add('cloth', loft([
    { p: [0, 0.90, 0], a: (fem ? 0.140 : 0.166) + w, b: (fem ? 0.100 : 0.120) + w, n: 2.2 }, { p: [0, 1.00, 0.002], a: (fem ? 0.134 : 0.160) + w * 1.3, b: (fem ? 0.098 : 0.119) + w * 2, n: 2.2 }, { p: [0, 1.10, 0.004], a: (fem ? 0.128 : 0.156) + w * 1.3, b: (fem ? 0.098 : 0.114) + w * 2.4, n: 2.2 },
    { p: [0, 1.22, 0.004], a: (fem ? 0.146 : 0.172) + w, b: (fem ? 0.118 : 0.120) + w * 1.8, n: 2.3 }, { p: [0, 1.33, fem ? 0.018 : 0.006], a: (fem ? 0.158 : 0.186) + w * 0.7, b: (fem ? 0.136 : 0.126) + w, n: 2.4 },
    { p: [0, 1.42, 0.0], a: fem ? 0.166 : 0.188, b: 0.113 + w * 0.4, n: 2.3 }, { p: [0, 1.448, -0.004], a: fem ? 0.166 : 0.186, b: 0.105 + w * 0.2, n: 2.2 }, { p: [0, 1.470, -0.008], a: fem ? 0.156 : 0.171, b: 0.095, n: 2.1 }, ...(fem ? [{ p: [0, 1.482, -0.008], a: 0.146, b: 0.094, n: 2.1 }] : [{ p: [0, 1.492, -0.012], a: 0.142, b: 0.086, n: 2 }, { p: [0, 1.512, -0.014], a: 0.110, b: 0.079, n: 2 }, { p: [0, 1.528, -0.012], a: 0.090, b: 0.082, n: 2 }, { p: [0, 1.543, -0.010], a: 0.079, b: 0.081, n: 2 }, { p: [0, 1.548, -0.010], a: 0.074, b: 0.076, n: 2 }]),
  ].reverse(), { radial: R, sub: q >= 1 ? 4 : 2, disp: folds(3, 0.007, [[0.85, 0.12, 1.2], [0.5, 0.1, 0.4]], 3, 9) }), W.torso, color, { ao: collar ? occCollar : occTorso });
  for (const S of ['L', 'R']) sleeve(s, S, 'cloth', color, { q });
  if (collar) turnover(s, color, q);
  if (fem) return;
  // placket and buttons
  s.add('cloth', loft([{ p: [0, 1.50, 0.068], a: 0.013, b: 0.004, n: 4 }, { p: [0, 1.42, 0.115], a: 0.014, b: 0.004, n: 4 }, { p: [0, 1.32, 0.131 + w], a: 0.014, b: 0.004, n: 4 }, { p: [0, 1.20, 0.125 + w * 1.8], a: 0.014, b: 0.004, n: 4 }, { p: [0, 1.04, 0.121 + w * 2], a: 0.014, b: 0.004, n: 4 }], { radial: 8, sub: 3 }), W.torso, color);
}

export function sleeve(s, S, key, color, { q = 1, puff = 0, cuff = true, len = 1 } = {}) {
  const k = S === 'L' ? 1 : -1;
  const o = [0.195 * k, 1.468, -0.02];
  const at = (t, z = 0) => [o[0] + A30[0] * k * t, o[1] + A30[1] * t, o[2] + z];
  const rings = [
    { p: [k * 0.095, 1.424, -0.012], a: 0.032 + puff, b: 0.056 + puff, d: [k * 0.94, -0.34, 0] }, { p: [k * 0.152, 1.412, -0.014], a: 0.040 + puff, b: 0.066 + puff, d: [k * 0.80, -0.60, 0] },
    { p: [k * 0.194, 1.416, -0.016], a: 0.046 + puff, b: 0.069 + puff, d: [k * 0.62, -0.785, 0] }, { p: at(0.078, 0.002), a: 0.051 + puff, b: 0.066 + puff }, { p: at(0.13), a: 0.054 + puff, b: 0.061 + puff }, { p: at(0.22), a: 0.053 + puff, b: 0.056 + puff }, { p: at(0.29), a: 0.051 + puff, b: 0.054 + puff },
    { p: at(0.38), a: 0.049 + puff, b: 0.051 + puff }, { p: at(0.47), a: 0.043 + puff * 1.4, b: 0.044 + puff * 1.4 }, { p: at(0.522), a: 0.040 + puff, b: 0.040 + puff },
  ];
  if (cuff) rings.push({ p: at(0.528), a: 0.036, b: 0.035 }, { p: at(0.562), a: 0.036, b: 0.034 });
  s.add(key, loft(rings.slice(0, Math.max(5, Math.round(rings.length * len))), { radial: Math.max(14, Math.round(24 * q)), sub: q >= 1 ? 4 : 3, disp: folds(k > 0 ? 7 : 13, 0.0075, [[0.52, 0.10, 1.5], [0.12, 0.08, 0.8], [0.86, 0.08, 1.0]], 3, 17) }), W.arm(S), color, { ao: (x, y) => 0.75 + 0.25 * smooth(0.12, 0.24, Math.abs(x)) });
}

export function trousers(s, color, { q = 1, fat = 0, wide = 0, stripe = null } = {}) {
  const w = fat * 0.03;
  s.add('cloth', loft([
    { p: [0, 1.045, 0], a: 0.160 + w * 1.3, b: 0.120 + w * 2, n: 2.2 }, { p: [0, 1.00, 0], a: 0.166 + w * 1.2, b: 0.124 + w * 1.8, n: 2.3 }, { p: [0, 0.94, -0.004], a: 0.172 + w, b: 0.130 + w, n: 2.4 }, { p: [0, 0.885, -0.004], a: 0.168 + w, b: 0.122 + w, n: 2.5 }, { p: [0, 0.845, -0.002], a: 0.12, b: 0.085, n: 2.4 }, { p: [0, 0.825, 0], a: 0.05, b: 0.05 },
  ], { radial: Math.round(30 * q), sub: 3, disp: folds(21, 0.005, [[0.6, 0.2, 1]], 3, 5) }), (x, y, z) => { const t = (1 - smooth(0.84, 0.97, y)) * 0.55; const l = smooth(-0.06, 0.06, x); return [[BI.hips, 1 - t], [BI.thighL, t * l], [BI.thighR, t * (1 - l)]]; }, color, { ao: (x, y) => 0.6 + 0.4 * smooth(0.83, 0.93, y) });
  for (const S of ['L', 'R']) {
    const k = S === 'L' ? 1 : -1;
    const c = (y, a, b, z = 0, x = 0.095) => ({ p: [k * x, y, z], a, b, n: 2.1 });
    s.add('cloth', loft([
      c(0.965, 0.070 + w, 0.108 + w, -0.004, 0.086), c(0.90, 0.084 + w, 0.108 + w, -0.004, 0.090), c(0.80, 0.086 + w * 0.8, 0.098 + w * 0.8, 0), c(0.66, 0.074 + w * 0.4 + wide * 0.5, 0.082 + wide * 0.5, 0.004), c(0.52, 0.063 + wide, 0.068 + wide, 0.008), c(0.42, 0.062 + wide, 0.068 + wide, -0.002),
      c(0.32, 0.063 + wide, 0.069 + wide, -0.012), c(0.20, 0.062 + wide * 1.2, 0.067 + wide * 1.2, -0.008), c(0.11, 0.066 + wide * 1.4, 0.074 + wide * 1.4, 0.0),
    ], { radial: Math.round(24 * q), sub: q >= 1 ? 5 : 3, disp: folds(k > 0 ? 31 : 47, 0.008, [[0.52, 0.07, 1.3], [0.96, 0.10, 2.2], [0.10, 0.08, 0.7]], 3, 20) }), W.leg(S), color, { ao: (x, y, z) => 0.62 + 0.38 * Math.max(smooth(0.86, 0.70, y), smooth(0.05, 0.13, Math.abs(x))) });
    if (stripe) s.add('cloth', loft([c(0.97, 0.004, 0.014, 0, 0.167), c(0.80, 0.004, 0.014, 0, 0.184), c(0.52, 0.004, 0.013, 0.006, 0.163), c(0.13, 0.004, 0.014, 0, 0.168)], { radial: 6, sub: 5 }), W.leg(S), stripe);
  }
}

export function boots(s, color, { q = 1, spurs = true, tall = false } = {}) {
  for (const S of ['L', 'R']) {
    const k = S === 'L' ? 1 : -1;
    const x = 0.095 * k;
    const wf = W.foot(S);
    // foot, heel to toe
    const Z = (z, y, a, b, n = 2.3) => ({ p: [x + k * 0.006 * smooth(0, 0.15, z), y, z], a, b, n, u: [0, 1, 0], d: [0, 0, 1] });
    s.add('leather', loft([Z(-0.082, 0.062, 0.010, 0.016), Z(-0.074, 0.064, 0.030, 0.036), Z(-0.045, 0.078, 0.039, 0.056), Z(-0.005, 0.088, 0.041, 0.066), Z(0.035, 0.072, 0.042, 0.054), Z(0.075, 0.056, 0.045, 0.038), Z(0.115, 0.048, 0.047, 0.030), Z(0.155, 0.044, 0.043, 0.025), Z(0.187, 0.041, 0.031, 0.020), Z(0.206, 0.038, 0.013, 0.011)],
      { radial: Math.round(20 * q), sub: 3, tile: 0.25, capA: true, capB: true, flip: true, disp: (f, t) => (ridge(f * 3, t * 14, 5) - 0.5) * 0.0030 * Math.exp(-(((t - 0.6) / 0.10) ** 2)) }), wf, color);
    const top = tall ? 0.40 : 0.24;
    s.add('leather', loft([{ p: [x, top, -0.012], a: tall ? 0.066 : 0.054, b: tall ? 0.070 : 0.060 }, { p: [x, top * 0.6 + 0.05, -0.012], a: tall ? 0.060 : 0.050, b: 0.060 }, { p: [x, 0.13, -0.008], a: 0.045, b: 0.058 }, { p: [x, 0.085, -0.004], a: 0.040, b: 0.066 }], { radial: Math.round(18 * q), sub: 3, tile: 0.25, disp: folds(61, 0.004, [[0.75, 0.2, 1.4]], 3, 7) }), (X, y) => [[BI[`shin${S}`], smooth(0.09, 0.15, y)], [BI[`foot${S}`], 1 - smooth(0.09, 0.15, y) + 1e-5]], color);
    // sole, welt and stacked heel
    const sole = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const z = 0.060 + Math.cos(a) * 0.150;
      const w = 0.047 * (0.82 + 0.18 * smooth(0, 0.12, z) - 0.10 * Math.exp(-(((z - 0.01) / 0.035) ** 2))) * Math.abs(Math.sin(a)) ** 0.55;
      sole.push([x + Math.sign(Math.sin(a)) * w + k * 0.006 * smooth(0, 0.15, z), -z]);
    }
    s.add('leather', plate(sole, 0.010, 0.002), wf, 0x2a1a10, { m: xf(0, 0.0235, 0, -Math.PI / 2), uv: 4 });
    s.add('leather', loft([{ p: [x, 0.024, -0.043], a: 0.036, b: 0.038, n: 2.8 }, { p: [x, 0.001, -0.040], a: 0.031, b: 0.031, n: 2.8 }], { radial: 18, sub: 2, tile: 0.1, capB: true }), W.bone(`foot${S}`), 0x24160d);
    if (!spurs) continue;
    const b = W.bone(`foot${S}`);
    s.add('metal', tube([[x + 0.046, 0.074, 0.012], [x + 0.045, 0.076, -0.040], [x + 0.026, 0.078, -0.080], [x, 0.079, -0.090], [x - 0.026, 0.078, -0.080], [x - 0.045, 0.076, -0.040], [x - 0.046, 0.074, 0.012]], 0.0042, { seg: 30, radial: 6 }), b, 0xa09a90);
    s.add('metal', tube([[x, 0.079, -0.088], [x, 0.086, -0.108], [x, 0.080, -0.130]], (t) => 0.0052 - 0.002 * t, { seg: 10, radial: 7 }), b, 0xa09a90);
    const star = [];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const r = i % 2 ? 0.0115 : 0.0245;
      star.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    s.add('metal', plate(star, 0.0028, 0.0006), b, 0xc2bcae, { m: xf(x, 0.079, -0.136, 0, Math.PI / 2, 0) });
    s.add('leather', loft([{ p: [x + 0.044, 0.078, 0.010], a: 0.003, b: 0.011, n: 4, u: [0, 1, 0] }, { p: [x + 0.030, 0.122, 0.030], a: 0.003, b: 0.013, n: 4, u: [0, 0.6, 1] }, { p: [x, 0.140, 0.036], a: 0.003, b: 0.020, n: 4, u: [0, 0.6, 1] }, { p: [x - 0.030, 0.122, 0.030], a: 0.003, b: 0.013, n: 4, u: [0, 0.6, 1] }, { p: [x - 0.044, 0.078, 0.010], a: 0.003, b: 0.011, n: 4, u: [0, 1, 0] }], { radial: 8, sub: 4, tile: 0.2 }), b, 0x3a2414);
  }
}

/** Band around the hips. drop lowers the gun side. */
function beltBand(y0, drop, a, b, h, t, seg = 72) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= seg; i++) {
    const th = (i / seg) * Math.PI * 2;
    const sx = Math.sin(th);
    const cz = Math.cos(th);
    const y = y0 + sx * drop;
    const prof = [[0, h / 2], [t, h / 2 - 0.004], [t, -h / 2 + 0.004], [0, -h / 2]];
    for (const [o, dy] of prof) {
      pos.push(Math.sign(sx) * Math.abs(sx) ** 0.9 * (a + o), y + dy, Math.sign(cz) * Math.abs(cz) ** 0.9 * (b + o));
      uv.push((i / seg) * 4, dy * 4);
    }
    if (i < seg) for (let k = 0; k < 3; k++) { const q = i * 4 + k; idx.push(q, q + 1, q + 4, q + 1, q + 5, q + 4); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const beltPoint = (th, y0, drop, a, b) => [Math.sign(Math.sin(th)) * Math.abs(Math.sin(th)) ** 0.9 * a, y0 + Math.sin(th) * drop, Math.sign(Math.cos(th)) * Math.abs(Math.cos(th)) ** 0.9 * b];

export const HOLSTER = { x: -0.232, y: 0.905, z: 0.0 };

export function gunbelt(s, color, { fat = 0, holster = true, shells = true, buckle = 0xb98a3e } = {}) {
  const a = 0.182 + fat * 0.036;
  const b = 0.140 + fat * 0.055;
  const y0 = 0.985;
  const drop = 0.022;
  const hip = W.bone('hips');
  s.add('leather', beltBand(1.035, 0, a - 0.010, b - 0.010, 0.036, 0.005), hip, 0x2b1a10); // trouser belt
  s.add('leather', beltBand(y0, drop, a, b, 0.062, 0.007), hip, color);
  if (shells) {
    const loopG = new THREE.CylinderGeometry(0.0068, 0.0068, 0.020, 8, 1, true);
    const caseG = new THREE.CylinderGeometry(0.0053, 0.0056, 0.027, 8);
    const tipG = new THREE.CapsuleGeometry(0.0046, 0.006, 3, 8);
    for (let i = 0; i < 24; i++) {
      const th = 0.75 + i * 0.105 + (i > 11 ? 0.12 : 0);
      if (th > 3.75) break;
      const [x, y, z] = beltPoint(th, y0, drop, a + 0.011, b + 0.011);
      s.add('leather', loopG, hip, color, { m: xf(x, y - 0.002, z) });
      s.add('metal', caseG, hip, 0xc79a4a, { m: xf(x, y + 0.004, z) });
      s.add('metal', tipG, hip, 0x77747a, { m: xf(x, y - 0.013, z) });
    }
  }
  s.add('metal', plate([[-0.030, -0.032], [0.030, -0.032], [0.030, 0.032], [-0.030, 0.032]], 0.006, 0.0018, [[[-0.019, -0.021], [-0.019, 0.021], [0.019, 0.021], [0.019, -0.021]]]), hip, buckle, { m: xf(0, y0, b + 0.012) });
  s.add('metal', new THREE.CylinderGeometry(0.0028, 0.0028, 0.040, 8), hip, buckle, { m: xf(0.004, y0, b + 0.015, 0, 0, Math.PI / 2) });
  if (!holster) return;
  const H = HOLSTER;
  const hw = (x, y) => { const t = smooth(0.95, 0.72, y) * 0.55; return [[BI.hips, 1 - t], [BI.thighR, t]]; };
  s.add('leather', loft([{ p: [H.x, H.y + 0.035, H.z + 0.004], a: 0.022, b: 0.047, n: 2.6 }, { p: [H.x, H.y - 0.01, H.z + 0.008], a: 0.023, b: 0.045, n: 2.6 }, { p: [H.x - 0.002, H.y - 0.09, H.z + 0.018], a: 0.019, b: 0.031, n: 2.5 }, { p: [H.x - 0.003, H.y - 0.19, H.z + 0.020], a: 0.016, b: 0.023, n: 2.4 }], { radial: 26, sub: 4, tile: 0.2, capB: true }), hw, color);
  s.add('leather', tube([0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const t = (i / 8) * Math.PI * 2; return [H.x + Math.sin(t) * 0.0235, H.y + 0.036 + Math.cos(t) * 0.004, H.z + 0.004 + Math.cos(t) * 0.0485]; }), 0.0034, { seg: 40, radial: 6, closed: true }), hw, 0x2b1a10);
  for (const y of [-0.045, -0.105]) s.add('leather', loft([{ p: [H.x, H.y + y + 0.011, H.z + 0.013], a: 0.0255, b: 0.044 + y * 0.12, n: 2.6 }, { p: [H.x, H.y + y - 0.011, H.z + 0.014], a: 0.0245, b: 0.042 + y * 0.12, n: 2.6 }], { radial: 24, sub: 1, tile: 0.2 }), hw, 0x3a2414);
  s.add('leather', plate([[-0.036, 0], [0.036, 0], [0.050, 0.13], [-0.050, 0.13]], 0.007, 0.002), hw, color, { m: xf(H.x + 0.024, H.y - 0.055, H.z + 0.010, 0, Math.PI / 2, 0), uv: 4 });
  s.add('leather', tube([[-0.225, 0.735, 0.050], [-0.16, 0.725, 0.098], [-0.06, 0.725, 0.092], [-0.012, 0.73, 0.02], [-0.05, 0.73, -0.09], [-0.15, 0.735, -0.098], [-0.215, 0.74, -0.035]], 0.0028, { seg: 40, radial: 5, closed: true }), W.bone('thighR'), 0x3a2414);
}

/** Open waistcoat. With fleece it becomes the sheepskin-lined trail vest. */
export function vest(s, color, { q = 1, fat = 0, fleece = false, key = 'leather', gap = 0.075 } = {}) {
  const w = fat * 0.03;
  const g = fleece ? 0.012 : 0.004;
  const rings = [
    ...(fleece ? [{ p: [0, 1.532, -0.014], a: 0.092, b: 0.084, n: 2 }] : []),
    { p: [0, 1.508, -0.013], a: 0.121 + g, b: 0.084 + g, n: 2 }, { p: [0, 1.482, -0.010], a: 0.160 + g, b: 0.094 + g, n: 2.1 }, { p: [0, 1.450, -0.004], a: 0.188 + g, b: 0.110 + g, n: 2.3 }, { p: [0, 1.36, 0.004], a: 0.189 + g + w * 0.8, b: 0.133 + g + w, n: 2.4 }, { p: [0, 1.24, 0.004], a: 0.181 + g + w, b: 0.131 + g + w * 1.8, n: 2.3 },
    { p: [0, 1.12, 0.004], a: 0.170 + g + w * 1.3, b: 0.128 + g + w * 2.4, n: 2.2 }, { p: [0, 1.02, 0], a: 0.180 + g + w * 1.3, b: 0.138 + g + w * 2, n: 2.2 },
  ];
  const shell = loft(rings, { radial: Math.round(34 * q), sub: 4, tile: 0.32, from: gap, to: 1 - gap, disp: folds(71, 0.005, [[0.8, 0.2, 1]], 3, 7) });
  if (fleece) {
    // cut the fronts back toward the neck, so their corners stay under the wool
    const P = shell.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)];
      const r = rings.reduce((m, k) => (Math.abs(k.p[1] - y) < Math.abs(m.p[1] - y) ? k : m));
      const f = Math.atan2(x / r.a, (z - r.p[2]) / r.b) / (Math.PI * 2);
      const cut = 0.14 * smooth(1.465, 1.54, y);
      const g2 = Math.sign(f) * (gap + cut + ((Math.abs(f) - gap) * (0.5 - gap - cut)) / (0.5 - gap));
      const a = (g2 - f) * Math.PI * 2;
      const [u, v] = [x / r.a, (z - r.p[2]) / r.b];
      P.setXYZ(i, (u * Math.cos(a) + v * Math.sin(a)) * r.a, y, (v * Math.cos(a) - u * Math.sin(a)) * r.b + r.p[2]);
    }
    shell.computeVertexNormals();
  }
  s.add(key, shell, W.torso, color, { ao: occTorso });
  if (!fleece) return;
  // Thick curls spill from every edge. The lumps come from noise in space, so they read as wool and not as beads.
  const wool = (pts, r, o) => {
    const t = tube(pts, r, { radial: 12, tile: 0.09, ...o });
    const P = t.attributes.position;
    const N = t.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      const [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)];
      const k = (vnoise(x * 75 + z * 31, y * 75 - z * 58, 8) - 0.5) * 0.009 + (vnoise(x * 170 - z * 90, y * 170 + z * 120, 9) - 0.5) * 0.004;
      P.setXYZ(i, x + N.getX(i) * k, y + N.getY(i) * k, z + N.getZ(i) * k);
    }
    t.computeVertexNormals();
    s.add('fleece', t, W.torso, 0xffffff);
  };
  const edge = (y, f) => {
    let i = 0;
    while (i < rings.length - 2 && y < rings[i + 1].p[1]) i++;
    const t = clamp((rings[i].p[1] - y) / (rings[i].p[1] - rings[i + 1].p[1]));
    const a = rings[i].a + (rings[i + 1].a - rings[i].a) * t;
    const b = rings[i].b + (rings[i + 1].b - rings[i].b) * t;
    const th = f * Math.PI * 2;
    return [Math.sin(th) * a, y, Math.cos(th) * b + 0.002];
  };
  // One roll runs up the left front, round the nape as a shawl collar, and down the right.
  const half = (k) => [...Array.from({ length: 9 }, (_, i) => edge(1.025 + (0.375 * i) / 8, gap * k)), [k * 0.099, 1.450, 0.099], [k * 0.112, 1.500, 0.058], [k * 0.104, 1.530, 0.002], [k * 0.068, 1.538, -0.058]];
  wool([...half(1), [0, 1.538, -0.083], ...half(-1).reverse()], (t) => 0.0165 + 0.0065 * smooth(0.30, 0.38, t) * smooth(0.70, 0.62, t) - 0.006 * Math.exp(-(((t - 0.5) / 0.05) ** 2)), { seg: 220 });
  for (const k of [1, -1]) {
    const arm = [];
    for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; arm.push([k * (0.196 - 0.022 * Math.max(0, Math.cos(t))), 1.418 + Math.cos(t) * 0.072, -0.014 + Math.sin(t) * 0.082]); }
    wool(arm, 0.0145, { seg: 64, closed: true });
  }
  const hem = [];
  for (let i = 0; i <= 22; i++) hem.push(edge(1.022, gap + ((1 - 2 * gap) * i) / 22));
  wool(hem, 0.016, { seg: 110 });
}

/** Knee-length frock coat or duster. */
export function coat(s, color, { q = 1, fat = 0, hem = 0.42, gap = 0.07, lapel = null, key = 'cloth' } = {}) {
  const w = fat * 0.03;
  const g = 0.012;
  const top = [
    { p: [0, 1.534, -0.016], a: 0.094, b: 0.084, n: 2 }, { p: [0, 1.514, -0.014], a: 0.116 + g, b: 0.086 + g, n: 2 }, { p: [0, 1.488, -0.011], a: 0.154 + g, b: 0.094 + g, n: 2.1 }, { p: [0, 1.458, -0.006], a: 0.186 + g, b: 0.108 + g, n: 2.2 }, { p: [0, 1.430, -0.003], a: 0.192 + g, b: 0.118 + g, n: 2.3 }, { p: [0, 1.34, 0.004], a: 0.190 + g + w * 0.8, b: 0.134 + g + w, n: 2.4 }, { p: [0, 1.22, 0.004], a: 0.178 + g + w, b: 0.130 + g + w * 1.8, n: 2.3 },
    { p: [0, 1.10, 0.002], a: 0.168 + g + w * 1.3, b: 0.126 + g + w * 2.4, n: 2.2 }, { p: [0, 0.98, -0.004], a: 0.196 + g + w, b: 0.156 + g + w * 1.6, n: 2.2 }, { p: [0, 0.82, -0.012], a: 0.226 + w, b: 0.186 + w, n: 2.2 }, { p: [0, (0.82 + hem) / 2, -0.018], a: 0.246 + w, b: 0.210 + w, n: 2.2 }, { p: [0, hem, -0.024], a: 0.262 + w, b: 0.232 + w, n: 2.2 },
  ];
  s.add(key, loft(top, { radial: Math.round(40 * q), sub: 4, from: gap, to: 1 - gap, disp: (f, t) => folds(81, 0.006, [[0.45, 0.1, 1]], 3, 9)(f, t) + Math.sin(f * Math.PI * 2 * 9 + Math.sin(f * Math.PI * 6)) * 0.012 * smooth(0.55, 1, t) }), W.tails(0.62), color, { ao: occTorso });
  for (const S of ['L', 'R']) sleeve(s, S, key, color, { q, puff: 0.007 });
  const lp = lapel ?? color;
  for (const k of [1, -1]) s.add(key, plate([[0, 0.02], [0.062, 0.030], [0.074, -0.012], [0.062, -0.030], [0.012, -0.20], [0, -0.20]], 0.005, 0.0015), W.torso, lp, { m: xf(k * 0.050, 1.470, 0.086, -0.20, k * 0.42, 0, k, 1, 1), uv: 3 });
  s.add(key, loft([{ p: [0, 1.590, -0.036], a: 0.080, b: 0.078 }, { p: [0, 1.560, -0.036], a: 0.092, b: 0.092 }, { p: [0, 1.515, -0.024], a: 0.112, b: 0.098 }], { radial: 26, sub: 2, from: 0.13, to: 0.87 }), W.torso, lp);
}

/** A laced bodice over the blouse. */
export function bodice(s, color, lace, q = 1) {
  const rings = [{ p: [0, 1.352, 0.020], a: 0.161, b: 0.142, n: 2.4 }, { p: [0, 1.30, 0.018], a: 0.163, b: 0.143, n: 2.4 }, { p: [0, 1.22, 0.006], a: 0.152, b: 0.125, n: 2.3 }, { p: [0, 1.11, 0.004], a: 0.137, b: 0.107, n: 2.2 }, { p: [0, 1.03, 0.0], a: 0.163, b: 0.130, n: 2.2 }];
  s.add('leather', loft(rings, { radial: Math.round(44 * q), sub: 4, tile: 0.3, from: 0.022, to: 0.978, disp: folds(77, 0.004, [[0.7, 0.2, 1]], 3, 8) }), W.torso, color);
  for (let i = 0; i < 6; i++) {
    const y = 1.33 - i * 0.052;
    const z = 0.020 + 0.146 - Math.abs(i - 0.5) * 0.0068;
    for (const k of [1, -1]) s.add('leather', tube([[k * 0.026, y, z - 0.004], [0, y - 0.024, z + 0.002], [-k * 0.026, y - 0.048, z - 0.008]], 0.0023, { radial: 5, seg: 8 }), W.torso, lace);
  }
}

export function skirt(s, color, { q = 1, trim = null } = {}) {
  s.add('cloth', loft([{ p: [0, 1.09, 0.002], a: 0.134, b: 0.104 }, { p: [0, 1.02, 0], a: 0.158, b: 0.124 }, { p: [0, 0.92, -0.008], a: 0.196, b: 0.166 }, { p: [0, 0.70, -0.018], a: 0.244, b: 0.224 }, { p: [0, 0.40, -0.024], a: 0.300, b: 0.285 }, { p: [0, 0.10, -0.028], a: 0.350, b: 0.340 }, { p: [0, 0.035, -0.028], a: 0.356, b: 0.346 }],
    { radial: Math.round(64 * q), sub: 4, disp: (f, t) => (Math.sin(f * Math.PI * 2 * 13 + Math.sin(f * Math.PI * 10) * 1.2) * 0.020 + Math.sin(f * Math.PI * 2 * 5 + 1) * 0.012) * smooth(0.05, 0.8, t) }), W.tails(0.55), color);
  if (trim) s.add('cloth', loft([{ p: [0, 0.10, -0.028], a: 0.353, b: 0.343 }, { p: [0, 0.06, -0.028], a: 0.358, b: 0.348 }], { radial: Math.round(64 * q), sub: 2, disp: (f) => Math.sin(f * Math.PI * 2 * 13 + Math.sin(f * Math.PI * 10) * 1.2) * 0.020 + Math.sin(f * Math.PI * 2 * 5 + 1) * 0.012 }), W.tails(0.55), trim);
}

/** Bare neck and collarbones for an open blouse, with a gathered edge. */
export function neckline(s, skinCol, cloth, q = 1) {
  s.add('skin', loft([{ p: [0, 1.605, -0.020], a: 0.050, b: 0.052 }, { p: [0, 1.560, -0.018], a: 0.0495, b: 0.0535 }, { p: [0, 1.535, -0.018], a: 0.060, b: 0.057 }, { p: [0, 1.514, -0.014], a: 0.096, b: 0.070, n: 2.1 }, { p: [0, 1.492, -0.008], a: 0.147, b: 0.100, n: 2.1 }, { p: [0, 1.42, 0], a: 0.150, b: 0.106, n: 2.2 }], { radial: 30, sub: 4, tile: 0.1 }), W.torso, skinCol);
  // a velvet ribbon at the throat
  s.add('leather', loft([{ p: [0, 1.616, -0.0195], a: 0.0525, b: 0.055 }, { p: [0, 1.607, -0.0195], a: 0.0535, b: 0.0565 }, { p: [0, 1.598, -0.0195], a: 0.0525, b: 0.0555 }], { radial: 36, sub: 2 }), W.torso, 0x2a0f12);
  const wave = (f) => Math.sin(f * Math.PI * 2 * 22) * 0.004;
  s.add('cloth', loft([{ p: [0, 1.500, -0.006], a: 0.146, b: 0.102, n: 2.1 }, { p: [0, 1.488, -0.006], a: 0.158, b: 0.110, n: 2.1 }, { p: [0, 1.462, -0.004], a: 0.172, b: 0.122, n: 2.2 }, { p: [0, 1.440, -0.002], a: 0.176, b: 0.130, n: 2.2 }], { radial: 88, sub: 2, disp: wave }), W.torso, cloth);
}

export function neckerchief(s, color, q = 1) {
  // the knot hides the shirt collar completely, so leave the collar out instead of letting it poke through
  if (s.collar) for (const [key, parts] of s.parts) s.parts.set(key, parts.filter((p) => !s.collar.includes(p)));
  s.add('cloth', loft([{ p: [0, 1.590, -0.018], a: 0.066, b: 0.070 }, { p: [0, 1.560, -0.012], a: 0.082, b: 0.088 }, { p: [0, 1.525, -0.004], a: 0.092, b: 0.092 }, { p: [0, 1.508, -0.004], a: 0.076, b: 0.080 }], { radial: Math.round(26 * q), sub: 3, disp: folds(91, 0.012, [[0.5, 0.4, 1.2]], 4, 5) }), W.torso, color);
  s.add('cloth', loft([{ p: [0, 1.545, 0.080], a: 0.052, b: 0.010 }, { p: [0, 1.500, 0.096], a: 0.044, b: 0.013 }, { p: [0.004, 1.440, 0.122], a: 0.026, b: 0.010 }, { p: [0.006, 1.395, 0.132], a: 0.003, b: 0.003 }], { radial: 14, sub: 3, disp: folds(95, 0.006, [], 3, 5) }), W.torso, color);
}

export function bandolier(s, color, q = 1) {
  const pts = [];
  for (let i = 0; i < 20; i++) {
    const t = (i / 20) * Math.PI * 2;
    const y = 1.235 - Math.cos(t) * 0.255;
    const k = smooth(1.52, 1.34, y);
    pts.push([-Math.cos(t) * 0.155 * (0.65 + 0.35 * k) * -1, y, Math.sin(t) * (0.108 + 0.050 * k)]);
  }
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), true);
  const N = 60;
  const keys = [];
  for (let i = 0; i <= N; i++) { const p = c.getPointAt((i / N) % 1); const o = new THREE.Vector3(p.x, 0, p.z).normalize(); keys.push({ p: p.toArray(), a: 0.026, b: 0.004, n: 5, u: o.toArray() }); }
  s.add('leather', loft(keys, { radial: 8, sub: 1, tile: 0.2 }), W.torso, color);
  for (let i = 0; i < 46; i++) {
    const p = c.getPointAt(i / 46);
    const d = c.getTangentAt(i / 46);
    const o = new THREE.Vector3(p.x, 0, p.z).normalize();
    const x = new THREE.Vector3().crossVectors(d, o).normalize();
    const m = new THREE.Matrix4().makeBasis(d.clone(), x, o).setPosition(p.clone().addScaledVector(o, 0.010));
    s.add('metal', new THREE.CylinderGeometry(0.0055, 0.0055, 0.040, 7), W.torso, 0xc79a4a, { m });
  }
}

// ---------------------------------------------------------------- hats (built around the head's own origin, parented rigidly)

const HATS = {
  // flat brim, telescoped crown with a pinched front
  drifter: { r: [0.086, 0.103], h: 0.106, top: [0.070, 0.086], brim: 0.096, curl: 0.012, droop: 0.012, crease: 0.034, pinch: 0.022, band: 0.020, y: 0.060, tilt: 0.10 },
  boss: { r: [0.084, 0.101], h: 0.100, top: [0.080, 0.096], brim: 0.078, curl: 0.004, droop: 0.002, crease: 0.004, pinch: 0.0, band: 0.028, y: 0.062, tilt: 0.05 },
  sombrero: { r: [0.088, 0.105], h: 0.165, top: [0.036, 0.042], brim: 0.185, curl: 0.075, droop: -0.018, crease: 0.008, pinch: 0.010, band: 0.026, y: 0.060, tilt: 0.04 },
  slouch: { r: [0.087, 0.104], h: 0.118, top: [0.068, 0.086], brim: 0.080, curl: 0.030, droop: 0.012, crease: 0.030, pinch: 0.016, band: 0.018, y: 0.060, tilt: 0.06 },
  topper: { r: [0.083, 0.100], h: 0.175, top: [0.084, 0.100], brim: 0.046, curl: 0.020, droop: 0.006, crease: 0.0, pinch: 0.0, band: 0.034, y: 0.064, tilt: 0.03 },
  straw: { r: [0.087, 0.104], h: 0.110, top: [0.066, 0.080], brim: 0.130, curl: 0.028, droop: 0.022, crease: 0.014, pinch: 0.010, band: 0.014, y: 0.060, tilt: 0.02 },
};

export function hatGeometry(kind, color, bandColor, q = 1) {
  const H = HATS[kind];
  const cols = Math.round(72 * q);
  const parts = [];
  const surf = (rows, inner) => {
    const pos = [];
    const uv = [];
    const idx = [];
    rows.forEach((row, i) => {
      for (let j = 0; j <= cols; j++) {
        const th = (j / cols) * Math.PI * 2;
        const p = row(th);
        pos.push(p[0], p[1], p[2]);
        uv.push(p[0] * 2.4 + p[1] * 1.5, p[2] * 2.4 - p[1] * 1.5);
        if (i && j < cols) {
          const a = (i - 1) * (cols + 1) + j;
          const c = a + cols + 1;
          if (inner) idx.push(a, a + 1, c, a + 1, c + 1, c);
          else idx.push(a, c, a + 1, a + 1, c, c + 1);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const N = g.attributes.normal;
    for (let i = 0; i < rows.length; i++) {
      const a = i * (cols + 1);
      const b = a + cols;
      const v = new THREE.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize();
      N.setXYZ(a, v.x, v.y, v.z);
      N.setXYZ(b, v.x, v.y, v.z);
    }
    return g;
  };
  const wob = (th, s, a) => (vnoise(Math.cos(th) * 1.6 + 5, Math.sin(th) * 1.6 + 5, s) - 0.5) * a;
  const crown = (t, dr = 0) => (th) => {
    // t: 0 at the band, 1 at the rim of the top, up to 2 at the centre
    const s = Math.sin(th);
    const c = Math.cos(th);
    const u = Math.min(1, t);
    const e = u ** 2.4;
    let a = H.r[0] + (H.top[0] - H.r[0]) * e + dr;
    let b = H.r[1] + (H.top[1] - H.r[1]) * e + dr;
    let y = H.h * Math.sin(u * Math.PI * 0.5) ** 0.9;
    if (t > 1) {
      const k = 2 - t;
      a *= k;
      b *= k;
      y += -H.crease * smooth(1, 0.35, k) + 0.006 * Math.sin(Math.min(1, (1 - k) * 3) * Math.PI);
    }
    // front pinch: two thumb dents
    const pin = H.pinch * smooth(0.35, 1, u) * Math.exp(-(((Math.abs(th > Math.PI ? th - Math.PI * 2 : th) - 0.62) / 0.34) ** 2));
    a -= pin * 1.4;
    b -= pin * 0.8;
    y += H.crease * 0.35 * smooth(0.6, 1, u) * Math.max(0, c) * (t <= 1 ? 1 : 2 - t);
    const wv = wob(th + t, 7, 0.006) * u;
    return [s * (a + wv), H.y + y + wv * 0.6, c * (b + wv) - 0.004];
  };
  const brim = (t, lift = 0) => (th) => {
    const s = Math.sin(th);
    const c = Math.cos(th);
    const w = H.brim * (1 + wob(th, 3, 0.10));
    const a = H.r[0] + t * w;
    const b = H.r[1] + t * w;
    const up = H.curl * s * s * t ** 2.2 - H.droop * c * c * t ** 1.6 + (kind === 'sombrero' ? H.curl * 0.55 * t ** 3 : 0) + wob(th * 1.0, 5, 0.012) * t;
    return [s * a, H.y + up + lift - 0.004 * (1 - t), c * b - 0.004];
  };
  const T = [0, 0.12, 0.25, 0.4, 0.55, 0.7, 0.82, 0.92, 1.0, 1.06, 1.15, 1.3, 1.5, 1.75, 1.97];
  const sweat = (dr) => (th) => { const p = crown(0, dr)(th); return [p[0], p[1] - 0.009, p[2]]; }; // tucked below the brim so no daylight shows
  parts.push({ geo: surf([sweat(0), ...T.map((t) => crown(t))].reverse(), false), color: new THREE.Color(color), uv: 1 });
  const B = [0, 0.1, 0.25, 0.45, 0.65, 0.82, 0.94, 1.0];
  parts.push({ geo: surf([...B.map((t) => brim(t, 0.0022)), brim(1.012, 0), ...B.map((t) => brim(t, -0.0022)).reverse()], false), color: new THREE.Color(color), uv: 1, ao: (x, y, z) => (y < H.y + 0.0 && Math.hypot(x, z) < 0.15 ? 0.62 : 1) });
  const bt = H.band / H.h;
  const band = [0.0, bt * 0.15, bt * 0.5, bt * 0.62].map((t, i) => crown(t, [0.001, 0.0038, 0.0038, 0.0005][i]));
  parts.push({ geo: surf([sweat(0.0036), ...band.slice(1)].reverse(), false), color: new THREE.Color(bandColor), uv: 2 });
  const g = mergeParts(parts);
  g.rotateX(H.tilt);
  g.translate(0, 0, -0.004);
  return g;
}

export function cigarillo() {
  const g = new THREE.Group();
  const L = 0.080;
  const body = loft([{ p: [0, 0, -0.012], a: 0.0030, b: 0.0030 }, { p: [0, 0, 0.0], a: 0.0036, b: 0.0036 }, { p: [0, 0, L * 0.6], a: 0.0043, b: 0.0043 }, { p: [0, 0, L * 0.90], a: 0.0042, b: 0.0042 }], { radial: 14, sub: 4, tile: 0.03, capA: true, flip: true, disp: (f, t) => (vnoise(f * 9, t * 20, 4) - 0.5) * 0.0011 });
  const leaf = new THREE.MeshStandardMaterial({ color: 0x6e4526, roughness: 0.85, normalMap: M.bark().normalMap });
  g.add(new THREE.Mesh(body, leaf));
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.0041, 12, 8), new THREE.MeshStandardMaterial({ color: 0x1a0c06, emissive: 0xff4a10, emissiveIntensity: 5, roughness: 1 }));
  ember.position.z = L * 0.90;
  ember.scale.z = 0.7;
  const ash = new THREE.Mesh(loft([{ p: [0, 0, L * 0.905], a: 0.0043, b: 0.0043 }, { p: [0, 0, L * 0.94], a: 0.0042, b: 0.0042 }, { p: [0.0004, -0.0004, L * 1.0], a: 0.0036, b: 0.0036 }], { radial: 12, sub: 4, capB: true, flip: true, disp: (f, t) => (vnoise(f * 12, t * 9, 8) - 0.5) * 0.0026 }), new THREE.MeshStandardMaterial({ color: 0x4d4843, roughness: 1, emissive: 0xff3a08, emissiveIntensity: 0.9 }));
  g.add(ember, ash);
  const tip = new THREE.Object3D();
  tip.position.z = L * 1.0;
  g.add(tip);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, tip, ember };
}
export { BP };
