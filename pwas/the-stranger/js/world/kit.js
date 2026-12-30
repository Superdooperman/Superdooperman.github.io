// Carpentry, masonry and props. Everything static in a level is merged by material into a handful of draw calls.
import * as THREE from 'three';
import { tex, texAt } from '../engine/assets.js';
import { Bucket, loft, tube, plate, xf } from '../engine/geo.js';
import { mulberry, vnoise, fbm, smooth, lerp, clamp } from '../engine/noise.js';
import { M } from '../models/materials.js';

const TILE = { planks: 2.0, adobe: 3.4, stone: 2.2, flag: 2.6, rock: 5, roof: 2.4, bark: 0.8, plain: 1, cloth: 1, leather: 0.5, metal: 1, gun: 1, glass: 1, dark: 1, sand: 3, fleece: 0.3 };

/** Box-projected UVs in world units, so textures never stretch. lay=true turns the grain sideways. */
export function boxUV(g, tile, lay = false) {
  const geo = g.index ? g.toNonIndexed() : g;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (let k = 0; k < 3; k++) { nx += Math.abs(n.getX(i + k)); ny += Math.abs(n.getY(i + k)); nz += Math.abs(n.getZ(i + k)); }
    for (let k = 0; k < 3; k++) {
      const x = p.getX(i + k);
      const y = p.getY(i + k);
      const z = p.getZ(i + k);
      let a;
      let b;
      if (ny > nx && ny > nz) { a = x; b = z; } else if (nx > nz) { a = z; b = y; } else { a = x; b = y; }
      if (lay) [a, b] = [b, a];
      uv[(i + k) * 2] = a / tile;
      uv[(i + k) * 2 + 1] = b / tile;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

export class Site {
  constructor() {
    this.b = new Bucket();
    this.solids = []; // { x0,x1,z0,z1,y0,y1, soft?, see? }
    this.floors = []; // { x0,x1,z0,z1,y }
    this.ao = null;
  }

  put(key, g, { color = 0xffffff, m = null, lay = false, tile = null, uv = true, ao = null } = {}) {
    let geo = m ? g.clone().applyMatrix4(m) : g;
    if (uv) geo = boxUV(geo, tile ?? TILE[key], lay);
    this.b.add(key, geo, { color, ao: ao || this.ao });
    return this;
  }

  /** Axis-aligned block by extents. solid adds collision. */
  block(key, x0, x1, y0, y1, z0, z1, o = {}) {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0, o.sx || 1, o.sy || 1, o.sz || 1);
    if (o.rough) roughen(g, o.rough, o.seed || 1);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    this.put(key, g, o);
    if (o.solid) this.solid(x0, x1, z0, z1, y0, y1, o);
    return this;
  }

  solid(x0, x1, z0, z1, y0 = 0, y1 = 3, o = {}) {
    const s = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0, y1, wood: !!o.wood, ghost: !!o.ghost };
    this.solids.push(s);
    return s;
  }

  floor(x0, x1, z0, z1, y) { this.floors.push({ x0, x1, z0, z1, y }); }

  beam(a, b, w = 0.12, o = {}) {
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const d = B.clone().sub(A);
    const L = d.length();
    const g = new THREE.BoxGeometry(w, L, o.d || w, 1, Math.max(1, Math.round(L / 0.8)), 1);
    roughen(g, w * 0.07, Math.round(a[0] * 7 + a[2] * 13));
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / 0.8) + a[0], uv.getY(i) * (L / 0.8));
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    this.put(o.key || 'bark', g, { uv: false, color: o.color ?? 0xb09a80, m: new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)) });
    return this;
  }

  build(parent) {
    const g = new THREE.Group();
    const mats = {};
    for (const k of this.b.m.keys()) mats[k] = M[k]();
    this.b.build(g, mats);
    parent.add(g);
    return g;
  }
}

export function roughen(g, amt, seed = 1) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const n = (a, b, s) => (vnoise(a * 1.7 + seed * 3.1, b * 1.7 + seed, s) - 0.5) * 2 * amt;
    p.setXYZ(i, x + n(y + z * 0.7, z, 1), y + n(x, z, 2) * 0.6, z + n(x + z * 0.3, y, 3));
  }
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- signs and paper, painted once at boot

export async function fontsReady() {
  try {
    await Promise.all(['64px Rye', '40px "Zilla Slab"', 'bold 40px "Zilla Slab"'].map((f) => document.fonts.load(f)));
  } catch { /* fall back to system faces */ }
}

export function signTexture(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Painted boards: weathered ground colour, hand-lettered face. */
export function sign(text, w, h, { bg = '#5a4028', fg = '#e4cf9f', size = 0.62, sub = null, seed = 1 } = {}) {
  const W = 1024;
  const H = Math.round((W * h) / w);
  const t = signTexture(W, H, (g) => {
    const r = mulberry(seed);
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${r() < 0.5 ? '20,12,6' : '230,205,160'},${r() * 0.10})`;
      g.fillRect(r() * W, r() * H, 30 + r() * 240, 1 + r() * 2);
    }
    for (let i = 1; i < 3; i++) { g.fillStyle = 'rgba(10,6,3,.6)'; g.fillRect(0, (H * i) / 3, W, 3); }
    g.strokeStyle = fg;
    g.globalAlpha = 0.75;
    g.lineWidth = H * 0.018;
    g.strokeRect(H * 0.07, H * 0.07, W - H * 0.14, H - H * 0.14);
    g.globalAlpha = 0.95;
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let px = H * size;
    g.font = `${px}px Rye, serif`;
    const m = g.measureText(text).width;
    if (m > W * 0.86) px *= (W * 0.86) / m;
    g.font = `${px}px Rye, serif`;
    g.fillText(text, W / 2, sub ? H * 0.42 : H * 0.53);
    if (sub) { g.font = `bold ${H * 0.17}px "Zilla Slab", serif`; g.fillText(sub, W / 2, H * 0.80); }
    // sand has been at the paint
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = `rgba(74,52,32,${r() * 0.5})`;
      g.fillRect(r() * W, r() * H, 1 + r() * 14, 1 + r() * 2.5);
    }
  });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), [0, 1, 2, 3, 4, 5].map((i) => (i === 4 || i === 5 ? new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }) : M.dark())));
  m.castShadow = m.receiveShadow = true;
  return m;
}

export function poster(lines, { w = 0.52, h = 0.74, seed = 3 } = {}) {
  const t = signTexture(512, 728, (g, W, H) => {
    const r = mulberry(seed);
    g.fillStyle = '#cdb68a';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${r() < 0.6 ? '96,66,32' : '240,226,190'},${r() * 0.09})`; const s = r() * 70; g.fillRect(r() * W, r() * H, s, s * r()); }
    const v = g.createRadialGradient(W / 2, H / 2, W * 0.3, W / 2, H / 2, W * 0.85);
    v.addColorStop(0, 'rgba(80,48,18,0)');
    v.addColorStop(1, 'rgba(80,48,18,.55)');
    g.fillStyle = v;
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#23170d';
    g.textAlign = 'center';
    for (const [txt, y, px, f] of lines) {
      g.font = `${px}px ${f || 'Rye'}, serif`;
      const m = g.measureText(txt).width;
      if (m > W * 0.86) g.font = `${(px * W * 0.86) / m}px ${f || 'Rye'}, serif`;
      g.fillText(txt, W / 2, y);
    }
    // engraved likeness: sombrero, patch, moustache
    g.save();
    g.translate(W / 2, 330);
    g.strokeStyle = '#23170d';
    g.lineWidth = 3;
    g.strokeRect(-118, -122, 236, 236);
    g.beginPath(); g.ellipse(0, -48, 108, 20, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(-44, -52); g.quadraticCurveTo(-26, -118, 0, -116); g.quadraticCurveTo(26, -118, 44, -52); g.fill();
    g.globalAlpha = 0.9;
    g.beginPath(); g.ellipse(0, 6, 46, 62, 0, 0, 7); g.stroke();
    for (let i = 0; i < 60; i++) { g.globalAlpha = 0.25; g.beginPath(); g.moveTo(8 + i * 0.6, -38 + i * 1.6); g.lineTo(46, -42 + i * 1.7); g.stroke(); }
    g.globalAlpha = 1;
    g.beginPath(); g.ellipse(-17, -8, 13, 10, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(-46, -30); g.lineTo(-18, -10); g.lineTo(44, -34); g.stroke();
    g.beginPath(); g.ellipse(18, -6, 8, 4, 0, 0, 7); g.stroke(); g.fillRect(15, -8, 6, 5);
    g.beginPath(); g.moveTo(-34, 38); g.quadraticCurveTo(0, 14, 34, 38); g.quadraticCurveTo(0, 30, -34, 38); g.fill();
    g.beginPath(); g.moveTo(-60, 112); g.quadraticCurveTo(-40, 66, 0, 74); g.quadraticCurveTo(40, 66, 60, 112); g.fill();
    g.restore();
  });
  const geo = new THREE.PlaneGeometry(w, h, 6, 6);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.006 + Math.max(0, vnoise(p.getX(i) * 9 + seed, p.getY(i) * 9, seed) - 0.55) * 0.09);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side: THREE.DoubleSide }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- props

export const P = {
  barrel(s, x, z, { y = 0, color = 0x9a7450, solid = true, oil = false } = {}) {
    const g = loft([{ p: [0, 0.88, 0], a: 0.255, b: 0.255 }, { p: [0, 0.66, 0], a: 0.302, b: 0.302 }, { p: [0, 0.44, 0], a: 0.318, b: 0.318 }, { p: [0, 0.22, 0], a: 0.302, b: 0.302 }, { p: [0, 0, 0], a: 0.255, b: 0.255 }], { radial: 22, sub: 2, tile: 0.8 });
    s.put('planks', g, { m: xf(x, y, z), color: oil ? 0x8f3b26 : color, uv: false });
    s.put('planks', new THREE.CylinderGeometry(0.25, 0.25, 0.02, 20), { m: xf(x, y + 0.862, z), color: 0x7a5c40 });
    for (const h of [0.10, 0.30, 0.60, 0.80]) {
      const r = lerp(0.320, 0.262, (Math.abs(h - 0.44) / 0.44) ** 2);
      s.put('metal', new THREE.CylinderGeometry(r, r, 0.045, 24, 1, true), { m: xf(x, y + h, z), color: 0x3a332d, uv: false });
    }
    if (solid) return s.solid(x - 0.27, x + 0.27, z - 0.27, z + 0.27, y, y + 0.9, { wood: true });
    return null;
  },
  crate(s, x, z, w = 0.8, { y = 0, h = w, rot = 0, color = 0xa88a62, solid = true } = {}) {
    const m = xf(x, y, z, 0, rot, 0);
    const add = (g, mm, c = color, lay = false) => s.put('planks', g, { m: m.clone().multiply(mm), color: c, lay });
    add(new THREE.BoxGeometry(w * 0.96, h * 0.96, w * 0.96), xf(0, h / 2, 0), 0x8a6e4c, true);
    const t = 0.07;
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      add(new THREE.BoxGeometry(t, h, t), xf((a * (w - t)) / 2, h / 2, (b * (w - t)) / 2));
      add(new THREE.BoxGeometry(w, t, t), xf(0, a > 0 ? h - t / 2 : t / 2, (b * (w - t)) / 2), color, true);
      add(new THREE.BoxGeometry(t, t, w), xf((b * (w - t)) / 2, a > 0 ? h - t / 2 : t / 2, 0), color, true);
    }
    if (solid) { const r = (w / 2) * (Math.abs(Math.cos(rot)) + Math.abs(Math.sin(rot))) * 0.95; s.solid(x - r, x + r, z - r, z + r, y, y + h, { wood: true }); }
  },
  hitch(s, x0, z0, x1, z1) {
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.8) + 1);
    for (let i = 0; i < n; i++) { const t = i / (n - 1); s.beam([lerp(x0, x1, t), -0.1, lerp(z0, z1, t)], [lerp(x0, x1, t), 1.08, lerp(z0, z1, t)], 0.13); }
    s.beam([x0, 1.02, z0], [x1, 1.02, z1], 0.10);
    s.solid(Math.min(x0, x1) - 0.08, Math.max(x0, x1) + 0.08, Math.min(z0, z1) - 0.08, Math.max(z0, z1) + 0.08, 0, 1.1, { wood: true, ghost: true });
  },
  trough(s, x, z, along = 'z', L = 1.9) {
    const w = 0.6;
    const [a, b] = along === 'z' ? [w, L] : [L, w];
    for (const k of [-1, 1]) {
      s.block('planks', along === 'z' ? x + (k * w) / 2 - 0.03 : x - L / 2, along === 'z' ? x + (k * w) / 2 + 0.03 : x + L / 2, 0.05, 0.6, along === 'z' ? z - L / 2 : z + (k * w) / 2 - 0.03, along === 'z' ? z + L / 2 : z + (k * w) / 2 + 0.03, { color: 0x8a7256, lay: true });
      s.block('planks', along === 'z' ? x - w / 2 : x + (k * L) / 2 - 0.03, along === 'z' ? x + w / 2 : x + (k * L) / 2 + 0.03, 0.05, 0.6, along === 'z' ? z + (k * L) / 2 - 0.03 : z - w / 2, along === 'z' ? z + (k * L) / 2 + 0.03 : z + w / 2, { color: 0x8a7256, lay: true });
    }
    s.block('glass', x - a / 2 + 0.03, x + a / 2 - 0.03, 0.2, 0.50, z - b / 2 + 0.03, z + b / 2 - 0.03, {});
    s.solid(x - a / 2, x + a / 2, z - b / 2, z + b / 2, 0, 0.62, { wood: true });
  },
  wheel(s, m, r = 0.6, color = 0x8a6a48) {
    const put = (key, g, mm, c, lay) => s.put(key, g, { m: m.clone().multiply(mm), color: c, lay });
    put('planks', new THREE.TorusGeometry(r, 0.045, 6, 30), xf(), color);
    put('metal', new THREE.TorusGeometry(r + 0.045, 0.014, 5, 30), xf(), 0x3a332d);
    put('planks', new THREE.CylinderGeometry(0.10, 0.10, 0.24, 12).rotateX(Math.PI / 2), xf(), color);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; put('planks', new THREE.BoxGeometry(0.036, r - 0.06, 0.036), xf(Math.sin(a) * (r / 2 + 0.03), Math.cos(a) * (r / 2 + 0.03), 0, 0, 0, -a), color); }
  },
  wagon(s, x, z, rot = 0, { cover = false, solid = true } = {}) {
    const m = xf(x, 0, z, 0, rot, 0);
    const put = (key, g, mm, c = 0x9a7a56, lay = true) => s.put(key, g, { m: m.clone().multiply(mm), color: c, lay });
    put('planks', new THREE.BoxGeometry(1.3, 0.08, 3.0), xf(0, 0.86, 0), 0x8a6c4a, false);
    for (const k of [-1, 1]) {
      for (const h of [0.98, 1.2, 1.4]) put('planks', new THREE.BoxGeometry(0.05, 0.18, 3.0), xf(k * 0.66, h, 0));
      put('planks', new THREE.BoxGeometry(1.3, 0.5, 0.05), xf(0, 1.15, k * 1.48));
      for (const zz of [-1.2, 0, 1.2]) put('planks', new THREE.BoxGeometry(0.07, 0.72, 0.07), xf(k * 0.71, 1.17, zz), 0x7a5c3e, false);
      P.wheel(s, m.clone().multiply(xf(k * 0.86, 0.66, 0.95, 0, Math.PI / 2, 0)), 0.61);
      P.wheel(s, m.clone().multiply(xf(k * 0.86, 0.56, -0.98, 0, Math.PI / 2, 0)), 0.51);
    }
    put('planks', new THREE.BoxGeometry(1.7, 0.10, 0.10), xf(0, 0.64, 0.95));
    put('planks', new THREE.BoxGeometry(1.7, 0.10, 0.10), xf(0, 0.55, -0.98));
    put('planks', new THREE.BoxGeometry(0.08, 0.08, 2.4), xf(0, 0.45, -2.5, -0.13), 0x8a6c4a, false);
    if (cover) {
      const k = [];
      for (let i = 0; i <= 8; i++) { const t = i / 8; k.push({ p: [0, 1.35, -1.6 + t * 3.2], a: 0.74, b: 1.05 + 0.05 * Math.sin(t * 25), n: 2.3, u: [0, 1, 0] }); }
      put('cloth', loft(k, { radial: 26, sub: 2, tile: 0.9, from: -0.25, to: 0.25 }), xf(), 0xd9c9a4);
    }
    if (solid) { const c = Math.abs(Math.cos(rot)); const n = Math.abs(Math.sin(rot)); const w = 0.8 * c + 1.55 * n; const d = 0.8 * n + 1.55 * c; s.solid(x - w, x + w, z - d, z + d, 0, 1.5, { wood: true }); }
  },
  coffin(s, m, color = 0xa98a60, lid = true) {
    const o = [[-0.20, -0.95], [0.20, -0.95], [0.33, 0.45], [0.19, 0.97], [-0.19, 0.97], [-0.33, 0.45]];
    s.put('planks', plate(o, lid ? 0.42 : 0.36, 0.006, lid ? [] : [o.map(([a, b]) => [a * 0.88, b * 0.95])]), { m, color });
    if (lid) {
      s.put('planks', plate(o.map(([a, b]) => [a * 1.06, b * 1.03]), 0.04, 0.006), { m: m.clone().multiply(xf(0, 0, 0.22)), color: 0xb89a6e });
      s.put('planks', plate([[-0.03, -0.28], [0.03, -0.28], [0.03, 0.08], [0.13, 0.08], [0.13, 0.14], [0.03, 0.14], [0.03, 0.30], [-0.03, 0.30], [-0.03, 0.14], [-0.13, 0.14], [-0.13, 0.08], [-0.03, 0.08]], 0.02, 0.003), { m: m.clone().multiply(xf(0, 0.32, 0.25)), color: 0x5a4028 });
    } else s.put('planks', plate(o.map(([a, b]) => [a * 0.96, b * 0.98]), 0.03, 0.003), { m: m.clone().multiply(xf(0, 0, -0.17)), color: 0x8a6c4a });
  },
  sack(s, x, z, y = 0, rot = 0, lie = false) {
    const g = loft([{ p: [0, 0.62, 0], a: 0.03, b: 0.03 }, { p: [0, 0.56, 0], a: 0.05, b: 0.045 }, { p: [0, 0.48, 0], a: 0.17, b: 0.13 }, { p: [0, 0.28, 0], a: 0.22, b: 0.17, n: 2.5 }, { p: [0, 0.06, 0], a: 0.21, b: 0.17, n: 2.7 }, { p: [0, 0, 0], a: 0.12, b: 0.10 }], { radial: 16, sub: 3, tile: 0.4, capB: true });
    s.put('cloth', g, { m: xf(x, lie ? y + 0.15 : y, z, lie ? Math.PI / 2 : 0, rot, 0), color: 0xb09a70, uv: false });
  },
  lantern(s, x, y, z) {
    s.put('metal', new THREE.CylinderGeometry(0.05, 0.07, 0.05, 12), { m: xf(x, y - 0.10, z), color: 0x4a3c2c, uv: false });
    s.put('metal', new THREE.CylinderGeometry(0.03, 0.06, 0.05, 12), { m: xf(x, y + 0.10, z), color: 0x4a3c2c, uv: false });
    s.put('metal', new THREE.TorusGeometry(0.07, 0.005, 5, 18), { m: xf(x, y + 0.16, z), color: 0x4a3c2c, uv: false });
    return new THREE.Vector3(x, y, z);
  },
  fence(s, pts, { h = 1.15, solid = true, color = 0xa8927a } = {}) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.round(L / 2.2));
      for (let k = 0; k <= n; k++) { const t = k / n; const j = (vnoise(ax + k * 3.7, az, 5) - 0.5) * 0.14; s.beam([lerp(ax, bx, t), -0.2, lerp(az, bz, t)], [lerp(ax, bx, t) + j, h + 0.12, lerp(az, bz, t) + j], 0.12, { color }); }
      for (const hh of [0.45, 0.95]) s.beam([ax, hh * h, az], [bx, hh * h + 0.04, bz], 0.085, { color });
      if (solid) for (let k = 0; k < n; k++) { const t0 = k / n; const t1 = (k + 1) / n; s.solid(Math.min(lerp(ax, bx, t0), lerp(ax, bx, t1)) - 0.12, Math.max(lerp(ax, bx, t0), lerp(ax, bx, t1)) + 0.12, Math.min(lerp(az, bz, t0), lerp(az, bz, t1)) - 0.12, Math.max(lerp(az, bz, t0), lerp(az, bz, t1)) + 0.12, 0, h, { wood: true, ghost: true }); }
    }
  },
  cross(s, x, z, { h = 1.1, y = 0, rot = 0, tilt = 0, color = 0xa8937a } = {}) {
    const m = xf(x, y, z, tilt, rot, tilt * 0.6);
    const a = roughen(new THREE.BoxGeometry(0.10, h + 0.3, 0.05, 1, 4, 1), 0.012, x + z);
    s.put('bark', a, { m: m.clone().multiply(xf(0, h / 2 - 0.15, 0)), color });
    s.put('bark', roughen(new THREE.BoxGeometry(h * 0.55, 0.09, 0.045, 4, 1, 1), 0.012, x - z), { m: m.clone().multiply(xf(0, h * 0.70, 0.03, 0, 0, 0.04)), color, lay: true });
  },
  tree(s, x, z, { y = 0, h = 5, seed = 4 } = {}) {
    const r = mulberry(seed);
    const grow = (p, d, L, w, depth) => {
      const pts = [p.clone()];
      const v = d.clone();
      const q = p.clone();
      for (let i = 0; i < 5; i++) { v.add(new THREE.Vector3((r() - 0.5) * 0.55, (r() - 0.35) * 0.30, (r() - 0.5) * 0.55)).normalize(); q.addScaledVector(v, L / 5); pts.push(q.clone()); }
      s.b.add('bark', tube(pts, (t) => w * (1 - t * 0.55), { radial: depth > 1 ? 9 : 5, seg: 12, tile: 0.8 }), { color: 0xa39078 });
      if (depth > 0) for (let i = 0; i < (depth > 2 ? 3 : 2 + (r() > 0.5 ? 1 : 0)); i++) {
        const at = pts[2 + Math.floor(r() * 4)];
        grow(at, v.clone().add(new THREE.Vector3((r() - 0.5) * 2, r() * 0.7, (r() - 0.5) * 2)).normalize(), L * (0.55 + r() * 0.25), w * 0.48, depth - 1);
      }
    };
    grow(new THREE.Vector3(x, y - 0.3, z), new THREE.Vector3(0.1, 1, 0.05), h * 0.5, h * 0.045, 4);
    s.solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 0, 4, { wood: true });
  },
};

// ---------------------------------------------------------------- rocks, plants, cacti (instanced)

const rockGeos = {};
export function rockGeometry(i = 0, detail = 4) {
  if (!rockGeos[detail]) {
    rockGeos[detail] = [1, 2, 3].map((seed) => {
      const g = new THREE.IcosahedronGeometry(1, detail);
      const p = g.attributes.position;
      const v = new THREE.Vector3();
      for (let k = 0; k < p.count; k++) {
        v.fromBufferAttribute(p, k).normalize();
        const n = fbm(v.x * 1.5 + seed * 9 + v.y, v.z * 1.5 + v.y * 1.2, 5, seed);
        const c = Math.round(fbm(v.x * 2 + seed, v.y * 3 + v.z, 2, seed + 7) * 7) / 7;
        const r = 0.62 + n * 0.55 + c * 0.18;
        p.setXYZ(k, v.x * r, Math.max(-0.35, v.y * r * 0.72), v.z * r);
      }
      const geo = boxUV(g, 1.6);
      geo.deleteAttribute('normal');
      const m = mergeByPos(geo);
      m.setAttribute('color', new THREE.BufferAttribute(new Float32Array(m.attributes.position.count * 3).map((_, q) => { const yy = m.attributes.position.getY(Math.floor(q / 3)); return 0.55 + 0.45 * smooth(-0.35, 0.25, yy); }), 3));
      return m;
    });
  }
  return rockGeos[detail][i % 3];
}
function mergeByPos(g) {
  // smooth normals across split UVs
  const p = g.attributes.position;
  const map = new Map();
  const n = new Float32Array(p.count * 3);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const key = (i) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    b.cross(c);
    for (let k = 0; k < 3; k++) { const q = key(i + k); const e = map.get(q) || [0, 0, 0]; e[0] += b.x; e[1] += b.y; e[2] += b.z; map.set(q, e); }
  }
  for (let i = 0; i < p.count; i++) { const e = map.get(key(i)); const l = Math.hypot(...e) || 1; n.set([e[0] / l, e[1] / l, e[2] / l], i * 3); }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  return g;
}

export function rocks(parent, list, ground) {
  const mat = M.rock();
  for (let j = 0; j < 6; j++) {
    const k = j % 3;
    const small = j > 2;
    const mine = list.filter((r, i) => i % 3 === k && r.s < 1.1 === small);
    if (!mine.length) continue;
    const geo = rockGeometry(k, small ? 1 : 4);
    geo.userData.shared = true;
    const im = new THREE.InstancedMesh(geo, mat, mine.length);
    const o = new THREE.Object3D();
    const col = new THREE.Color();
    mine.forEach((r, i) => {
      o.position.set(r.x, (r.y ?? ground(r.x, r.z)) + r.s * 0.12, r.z);
      o.rotation.set(0, r.rot ?? r.x * 3.1, 0);
      o.scale.set(r.s * (r.sx || 1), r.s * (r.sy || 1), r.s);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
      im.setColorAt(i, col.setHSL(0.075, 0.18, 0.62 + ((r.x * 7.3) % 1) * 0.12));
    });
    im.castShadow = im.receiveShadow = true;
    im.computeBoundingSphere();
    parent.add(im);
  }
}

const windU = { value: 0 };
export const wind = windU;
let plantMat = null;
function plantMaterial() {
  if (plantMat) return plantMat;
  plantMat = new THREE.MeshStandardMaterial({ map: tex('plants_c'), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.9 });
  plantMat.onBeforeCompile = (s) => {
    s.uniforms.uWindT = windU;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWindT;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        { vec3 ip = instanceMatrix[3].xyz; float k = position.y * position.y; transformed.x += (sin(uWindT * 1.9 + ip.x * .7 + ip.z * .4) * .09 + sin(uWindT * 4.7 + ip.x * 2.) * .035 + .05) * k; transformed.z += sin(uWindT * 2.3 + ip.z) * .05 * k; }
        #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);');
  };
  return plantMat;
}
const cardGeos = [];
function cardGeometry(cell) {
  if (cardGeos[cell]) return cardGeos[cell];
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  const u0 = (cell % 2) * 0.5;
  const v0 = cell < 2 ? 0.5 : 0;
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI + 0.3;
    const c = Math.cos(a) * 0.5;
    const s = Math.sin(a) * 0.5;
    const b = pos.length / 3;
    pos.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s);
    for (let i = 0; i < 4; i++) nor.push(0, 1, 0);
    uv.push(u0 + 0.004, v0 + 0.004, u0 + 0.496, v0 + 0.004, u0 + 0.496, v0 + 0.496, u0 + 0.004, v0 + 0.496);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return (cardGeos[cell] = g);
}

/** Scatter plants: list of { x, z, s, k } where k picks the atlas cell (0 grass, 1 scrub, 2 esparto, 3 sparse). */
export function plants(parent, list, ground, shadow = true) {
  for (let k = 0; k < 4; k++) {
    const mine = list.filter((p) => p.k === k);
    if (!mine.length) continue;
    const im = new THREE.InstancedMesh(cardGeometry(k), plantMaterial(), mine.length);
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    mine.forEach((p, i) => {
      o.position.set(p.x, (p.y ?? ground(p.x, p.z)) - 0.03, p.z);
      o.rotation.set(0, p.x * 5.7 + p.z, 0);
      o.scale.set(p.s * 1.15, p.s, p.s * 1.15);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
      const g = 0.75 + ((Math.abs(p.x * 13.7 + p.z * 3.1)) % 1) * 0.4;
      im.setColorAt(i, c.setRGB(g * 1.05, g, g * 0.88));
    });
    im.castShadow = shadow;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    parent.add(im);
  }
}

export function cactus(s, x, z, y = 0, h = 3.4, seed = 1) {
  const r = mulberry(seed);
  const rib = (f) => Math.cos(f * Math.PI * 2 * 13) * 0.018;
  const col = 0x6e7a48;
  const col1 = (keys) => s.b.add('plain', loft(keys, { radial: 39, sub: 1, tile: 0.5, disp: rib, flip: true, capB: true }), { color: col, ao: (_, yy) => 0.55 + 0.45 * smooth(y, y + 0.8, yy) });
  col1([{ p: [x, y - 0.2, z], a: 0.16, b: 0.16 }, { p: [x, y + h * 0.3, z], a: 0.19, b: 0.19 }, { p: [x + 0.04, y + h * 0.7, z], a: 0.18, b: 0.18 }, { p: [x + 0.05, y + h * 0.95, z], a: 0.13, b: 0.13 }, { p: [x + 0.05, y + h, z], a: 0.03, b: 0.03 }]);
  for (let i = 0; i < 2 + (r() > 0.6 ? 1 : 0); i++) {
    const a = r() * 6.28;
    const d = [Math.cos(a), Math.sin(a)];
    const y0 = y + h * (0.32 + r() * 0.25);
    const L = h * (0.25 + r() * 0.25);
    col1([{ p: [x + d[0] * 0.1, y0, z + d[1] * 0.1], a: 0.09, b: 0.09 }, { p: [x + d[0] * 0.34, y0 + 0.02, z + d[1] * 0.34], a: 0.11, b: 0.11 }, { p: [x + d[0] * 0.50, y0 + 0.20, z + d[1] * 0.50], a: 0.12, b: 0.12 }, { p: [x + d[0] * 0.53, y0 + L * 0.7, z + d[1] * 0.53], a: 0.115, b: 0.115 }, { p: [x + d[0] * 0.53, y0 + L, z + d[1] * 0.53], a: 0.03, b: 0.03 }]);
  }
  s.solid(x - 0.2, x + 0.2, z - 0.2, z + 0.2, y, y + h);
}

export function agave(s, x, z, y = 0, r = 0.6, seed = 1) {
  const rnd = mulberry(seed);
  const n = 18;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996;
    const k = i / n;
    const el = lerp(0.35, 1.35, k);
    const L = r * lerp(1.05, 0.7, k) * (0.85 + rnd() * 0.3);
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const at = (t) => [x + dx * L * t * Math.cos(el * (1 - t * 0.25)), y + L * t * Math.sin(el) - t * t * 0.08 * (1 - k), z + dz * L * t * Math.cos(el * (1 - t * 0.25))];
    s.b.add('plain', loft([0, 0.25, 0.55, 0.85, 1].map((t, q) => ({ p: at(t), a: [0.045, 0.062, 0.050, 0.020, 0.002][q] * r * 1.7, b: [0.020, 0.014, 0.010, 0.005, 0.001][q] * r * 1.6, u: [-dx * 0.6, 1, -dz * 0.6] })), { radial: 6, sub: 1 }), { color: new THREE.Color(0x8a9670).multiplyScalar(0.55 + k * 0.4).getHex() });
  }
}

// ---------------------------------------------------------------- ground

/** Heightfield with sand, packed road and rock blended by weight, and tiling broken by a wide second sample. */
export function terrain(parent, { x0, x1, z0, z1, step, height, road, rock = null, tint = 0xffffff }) {
  for (const k of ['road_c', 'road_n', 'rock_c', 'rock_n']) tex(k); // ask now, so they are in memory before the first frame
  const nx = Math.round((x1 - x0) / step);
  const nz = Math.round((z1 - z0) / step);
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz).rotateX(-Math.PI / 2);
  g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  const mix_ = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    p.setY(i, height(x, z));
    uv.setXY(i, x / 4.2, -z / 4.2);
    mix_[i * 2] = road(x, z);
  }
  g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) mix_[i * 2 + 1] = rock ? rock(p.getX(i), p.getZ(i), n.getY(i)) : smooth(0.86, 0.70, n.getY(i));
  g.setAttribute('aMix', new THREE.BufferAttribute(mix_, 2));
  const mat = new THREE.MeshStandardMaterial({ map: tex('sand_c'), normalMap: tex('sand_n'), normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.96, color: tint, envMapIntensity: 0.8 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tRoad: { value: tex('road_c') }, tRoadN: { value: tex('road_n') }, tRock: { value: tex('rock_c') }, tRockN: { value: tex('rock_n') } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aMix; varying vec2 vMix; varying vec3 vWp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vMix = aMix; vWp = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vMix; varying vec3 vWp; uniform sampler2D tRoad, tRoadN, tRock, tRockN;
      vec2 rockUv(){ vec3 q = abs(normalize(cross(dFdx(vWp), dFdy(vWp)))); return q.x > q.z ? vWp.zy / 11. : vWp.xy / 11.; }
      float macro_;`)
      .replace('#include <map_fragment>', `
        vec2 wuv = mat2(.8, .6, -.6, .8) * vMapUv;
        vec3 sA = texture2D(map, vMapUv).rgb, sB = texture2D(map, wuv * .23).rgb;
        macro_ = dot(texture2D(map, vMapUv * .037).rgb, vec3(.5, .4, .3));
        vec3 sand = sA * (.42 + sB * 1.05); vec3 rd = texture2D(tRoad, vMapUv * .9).rgb * (.62 + sB * .72);
        float edge = dot(sB, vec3(.33)) - .45; float kr = smoothstep(.25, .75, vMix.x + edge * .9);
        vec3 c = mix(sand, rd, kr);
        vec2 ru = rockUv(); float kk = smoothstep(.3, .7, vMix.y + edge * .6);
        if (kk > .01) c = mix(c, texture2D(tRock, ru).rgb * (.55 + texture2D(tRock, ru * .21).rgb * .85), kk);
        c *= 1.10 + macro_ * .62; c = mix(vec3(dot(c, vec3(.3, .55, .15))), c, .74) * vec3(1.10, 1.06, 1.0);
        diffuseColor.rgb *= c;`)
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2. - 1.; vec3 mapR = texture2D(tRoadN, vNormalMapUv * .9).xyz * 2. - 1.;
        mapN = mix(mapN, mapR, kr); mapN = mix(mapN, texture2D(tRockN, ru).xyz * 2. - 1., kk); mapN.xy *= normalScale * (1. + kk * .8);
        normal = normalize(tbn * mapN);`);
  };
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  m.name = 'ground';
  parent.add(m);
  return m;
}

/** Table mountains on the horizon: a cliff band over a talus skirt. */
export function mesa(parent, x, z, r, h, seed, y = -4) {
  const cols = 72;
  const prof = [[1.9, 0], [1.5, 0.10], [1.22, 0.26], [1.10, 0.38], [1.03, 0.42], [1.0, 0.62], [0.97, 0.66], [0.955, 0.90], [0.92, 1.0], [0.6, 1.02], [0, 1.03]];
  const pos = [];
  const uv = [];
  const col = [];
  const idx = [];
  prof.forEach(([pr, ph], i) => {
    for (let j = 0; j <= cols; j++) {
      const a = (j / cols) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const n = fbm(c * 1.6 + seed * 5, s * 1.6 + seed, 5, seed);
      const but = Math.abs(vnoise(c * 7 + seed, s * 7 + i * 0.15, seed + 3) - 0.5) * 2;
      const cl = i > 2 && i < 9 ? 1 : 0.35;
      const R = r * pr * (0.62 + n * 0.75 + (but - 0.5) * 0.12 * cl) * (1 + 0.25 * c * c);
      const H = h * ph * (0.86 + 0.28 * vnoise(c * 1.2 + 9, s * 1.2 + seed, 5));
      pos.push(x + c * R, y + H, z + s * R);
      uv.push((j / cols) * Math.max(3, Math.round((r * 6.28) / 38)), (H / 38) * 1.0 + i * 0.02);
      const d = i < 3 ? 1.05 : 0.86 + but * 0.2;
      col.push(d, d * 0.97, d * 0.93);
      if (i && j) { const q = i * (cols + 1) + j; idx.push(q - cols - 2, q - 1, q - cols - 1, q - cols - 1, q - 1, q); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, M.rock());
  parent.add(m);
  return m;
}

/** A slanting slab of lit dust from a window or doorway, cheap and soft. */
export function shaft(parent, w, h, len, m, power = 0.5) {
  const g = new THREE.BoxGeometry(w, h, len, 1, 1, 1);
  g.translate(0, 0, len / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, uniforms: { uT: windU, uP: { value: power }, uL: { value: len }, uS: { value: new THREE.Vector2(w, h) } },
    vertexShader: 'varying vec3 vP; varying vec3 vC; void main(){ vP = position; vC = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vP; varying vec3 vC; uniform float uT, uP, uL; uniform vec2 uS;
      float h(vec3 p){ p = fract(p * .1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
      float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){ vec3 d = normalize(vP - vC); vec3 b = vec3(uS * .5, uL); vec3 a0 = (vec3(-b.xy, 0.) - vC) / d, a1 = (vec3(b.xy, uL) - vC) / d; vec3 t0 = min(a0, a1), t1 = max(a0, a1);
        float n0 = max(max(t0.x, t0.y), max(t0.z, 0.)), f0 = min(min(t1.x, t1.y), t1.z); if (f0 <= n0) discard;
        float s = 0.; for (int i = 0; i < 6; i++) { vec3 p = vC + d * mix(n0, f0, (float(i) + .5) / 6.); vec2 e = smoothstep(vec2(0.), uS * .22, uS * .5 - abs(p.xy)); s += e.x * e.y * (.45 + .9 * n(p * 2.2 + vec3(uT * .12, -uT * .05, uT * .08))) * smoothstep(uL, uL * .25, p.z) * smoothstep(0., .25, p.z); }
        float a = s / 6. * min(f0 - n0, 1.6) * uP; gl_FragColor = vec4(vec3(1., .74, .44) * a, 1.); }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.applyMatrix4(m);
  mesh.renderOrder = 5;
  parent.add(mesh);
  return mesh;
}
export { clamp, lerp, smooth, mulberry, fbm, vnoise, xf, texAt };
