// A baked face brought to life: glassy eyes, real lids that squint and blink, brows, hair and whiskers.
import * as THREE from 'three';
import { mesh, tex, hasMesh } from '../engine/assets.js';
import { BI } from './rig.js';
import { mulberry, clamp, smooth } from '../engine/noise.js';

/** Light bleeds a little past the terminator on skin, redder than the light itself. */
export function skinShader(mat, wrap = 'vec3(.20,.10,.075)') {
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
      'vec3 irradiance = dotNL * directLight.color;',
      `vec3 irradiance = dotNL * directLight.color; vec3 skW = ${wrap}; vec3 skI = clamp((vec3(dot(geometryNormal, directLight.direction)) + skW) / (1. + skW), 0., 1.) * directLight.color;`,
    ).replace('reflectedLight.directDiffuse += irradiance *', 'reflectedLight.directDiffuse += skI *'));
  };
  mat.customProgramCacheKey = () => `skin${wrap}`;
  return mat;
}

const eyeCache = new Map();
function eyeTexture(iris) {
  if (eyeCache.has(iris)) return eyeCache.get(iris);
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rnd = mulberry(11);
  const m = S / 2;
  const wh = g.createRadialGradient(m, m, S * 0.15, m, m, S * 0.5);
  wh.addColorStop(0, '#d9cfc0');
  wh.addColorStop(0.6, '#cbb9a6');
  wh.addColorStop(1, '#a87866');
  g.fillStyle = wh;
  g.fillRect(0, 0, S, S);
  g.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    let a = rnd() * Math.PI * 2;
    let r = S * 0.49;
    g.strokeStyle = `rgba(150,48,36,${0.10 + rnd() * 0.24})`;
    g.lineWidth = 0.7 + rnd() * 1.5;
    g.beginPath();
    g.moveTo(m + Math.cos(a) * r, m + Math.sin(a) * r);
    const end = S * (0.27 + rnd() * 0.1);
    while (r > end) {
      r -= 9;
      a += (rnd() - 0.5) * 0.09;
      g.lineTo(m + Math.cos(a) * r, m + Math.sin(a) * r);
    }
    g.stroke();
  }
  const R = S * 0.238; // iris
  const col = new THREE.Color(iris);
  const css = (k, a = 1) => `rgba(${Math.min(255, col.r * 255 * k) | 0},${Math.min(255, col.g * 255 * k) | 0},${Math.min(255, col.b * 255 * k) | 0},${a})`;
  col.convertLinearToSRGB();
  g.save();
  g.beginPath();
  g.arc(m, m, R, 0, 7);
  g.clip();
  g.fillStyle = css(0.62);
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 620; i++) {
    const a = rnd() * Math.PI * 2;
    const r0 = R * (0.36 + rnd() * 0.15);
    const r1 = R * (0.55 + rnd() * 0.45);
    g.strokeStyle = css(0.55 + rnd() * 1.15, 0.38);
    g.lineWidth = 0.8 + rnd() * 1.5;
    g.beginPath();
    g.moveTo(m + Math.cos(a) * r0, m + Math.sin(a) * r0);
    g.lineTo(m + Math.cos(a + (rnd() - 0.5) * 0.09) * r1, m + Math.sin(a + (rnd() - 0.5) * 0.09) * r1);
    g.stroke();
  }
  const amber = g.createRadialGradient(m, m, R * 0.3, m, m, R * 0.75);
  amber.addColorStop(0, 'rgba(150,92,34,.55)');
  amber.addColorStop(1, 'rgba(150,92,34,0)');
  g.fillStyle = amber;
  g.fillRect(0, 0, S, S);
  g.restore();
  // The upper lid shades the ball.
  const top = g.createLinearGradient(0, S * 0.26, 0, S * 0.62);
  top.addColorStop(0, 'rgba(38,18,12,.85)');
  top.addColorStop(0.55, 'rgba(38,18,12,.38)');
  top.addColorStop(1, 'rgba(38,18,12,.10)');
  g.fillStyle = top;
  g.fillRect(0, 0, S, S);
  const limb = g.createRadialGradient(m, m, R * 0.72, m, m, R * 1.12);
  limb.addColorStop(0, 'rgba(14,14,16,0)');
  limb.addColorStop(0.62, 'rgba(14,14,16,.82)');
  limb.addColorStop(1, 'rgba(14,14,16,0)');
  g.fillStyle = limb;
  g.beginPath();
  g.arc(m, m, R * 1.12, 0, 7);
  g.fill();
  const pu = g.createRadialGradient(m, m, R * 0.30, m, m, R * 0.39);
  pu.addColorStop(0, '#040404');
  pu.addColorStop(1, 'rgba(4,4,4,0)');
  g.fillStyle = pu;
  g.beginPath();
  g.arc(m, m, R * 0.39, 0, 7);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  eyeCache.set(iris, t);
  return t;
}

let eyeGeo = null;
function eyeGeometry() {
  if (eyeGeo) return eyeGeo;
  const g = new THREE.SphereGeometry(1, 40, 28).rotateX(Math.PI / 2); // pole toward +Z
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getY(i));
    const back = p.getZ(i) < 0 ? 0.98 / Math.max(r, 1e-4) : 1;
    uv.setXY(i, 0.5 + p.getX(i) * 0.5 * back, 0.5 + p.getY(i) * 0.5 * back);
    const k = 1 + 0.055 * Math.exp(-((r / 0.40) ** 4)) * (p.getZ(i) > 0 ? 1 : 0); // corneal bulge
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  eyeGeo = g;
  return g;
}

const LS = 26; // along the lid
const LT = 9; // from the margin up

/** Builds the head group. Its origin sits at the skull's centre; the face looks down +Z. */
/** Every other row and column of a head grid; the normal map keeps the wrinkles. */
const thin = new Map();
function thinHead(geo, key) {
  if (thin.has(key)) return thin.get(key);
  // The first baked triangle is 0, 1 and cols, in whichever order faces outward. The thinned grid has to turn the same way, or the
  // front of the head is culled and you look in at the back of the skull.
  const tri = [0, 1, 2].map((k) => geo.index.getX(k));
  const cols = Math.max(...tri);
  const across = tri[(tri.indexOf(0) + 1) % 3] === 1;
  const rows = geo.attributes.position.count / cols;
  const idx = [];
  for (let i = 0; i < rows - 1; i += 2) {
    for (let j = 0; j < cols - 1; j += 2) {
      const a = i * cols + j;
      const c = a + 2 * cols;
      if (across) idx.push(a, a + 2, c, a + 2, c + 2, c);
      else idx.push(a, c, a + 2, a + 2, c, c + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const k of Object.keys(geo.attributes)) g.setAttribute(k, geo.attributes[k]);
  g.setIndex(idx);
  g.userData = geo.userData;
  thin.set(key, g);
  return g;
}
/** Drop a share of the hair cards for small screens. */
function thinHair(geo, key, keep) {
  if (thin.has(key)) return thin.get(key);
  const ix = geo.index.array;
  const idx = [];
  let strand = 0;
  let top = -1;
  for (let i = 0; i < ix.length; i += 3) {
    const lo = Math.min(ix[i], ix[i + 1], ix[i + 2]);
    if (lo > top) strand++;
    top = Math.max(top, ix[i], ix[i + 1], ix[i + 2]);
    if ((strand * 0.618) % 1 < keep) idx.push(ix[i], ix[i + 1], ix[i + 2]);
  }
  const g = new THREE.BufferGeometry();
  for (const k of Object.keys(geo.attributes)) g.setAttribute(k, geo.attributes[k]);
  g.setIndex(idx);
  thin.set(key, g);
  return g;
}

/**
 * The sculpt runs down to the collarbones, so its throat has to bend: the skull follows the head bone, the throat the neck bone,
 * and whatever is inside the collar moves exactly as the collar does (same ramp as the torso weights in wardrobe.js).
 */
function neckSkin(geo, at) {
  if (geo.attributes.skinIndex) return;
  const P = geo.attributes.position;
  if (!geo.userData.tucked) { // the root of the neck narrows below the collar line, clear of the yoke (thinned heads share these positions)
    geo.userData.tucked = true;
    for (let i = 0; i < P.count; i++) {
      const k = 1 - 0.2 * smooth(1.545, 1.505, P.getY(i) + at.y);
      P.setXYZ(i, P.getX(i) * k, P.getY(i), -0.028 + (P.getZ(i) + 0.028) * k);
    }
  }
  const si = new Uint8Array(P.count * 4);
  const sw = new Float32Array(P.count * 4);
  for (let i = 0; i < P.count; i++) {
    const head = smooth(-0.155, -0.105, P.getY(i) + 0.3 * (P.getZ(i) - 0.03));
    const neck = smooth(1.515, 1.56, P.getY(i) + at.y) * 0.8;
    si.set([BI.head, BI.neck, BI.chest, 0], i * 4);
    sw.set([head, (1 - head) * neck, (1 - head) * (1 - neck), 0], i * 4);
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
}

/** Long hair turns with the skull at the roots and lies still on the shoulders at the ends. */
function locksSkin(geo) {
  if (geo.attributes.skinIndex) return;
  const P = geo.attributes.position;
  const si = new Uint8Array(P.count * 4);
  const sw = new Float32Array(P.count * 4);
  for (let i = 0; i < P.count; i++) {
    const head = smooth(-0.150, -0.045, P.getY(i));
    si.set([BI.head, BI.chest, 0, 0], i * 4);
    sw.set([head, 1 - head, 0, 0], i * 4);
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
}

/** at: where the sculpt's origin sits in the bind pose. */
export function createHead(name, { iris = '#5c6b58', squint = 0.55, quality = 'high', lod = 0, skeleton, at } = {}) {
  const full = mesh(`head_${name}`);
  const geo = lod ? thinHead(full, `h${name}`) : full;
  const meta = geo.userData.meta;
  const group = new THREE.Group();
  const orm = tex(`head_${name}_o`);
  const mat = skinShader(new THREE.MeshStandardMaterial({
    map: tex(`head_${name}_c`), normalMap: tex(`head_${name}_n`), normalMapType: THREE.ObjectSpaceNormalMap,
    roughnessMap: orm, aoMap: orm, aoMapIntensity: 1, roughness: 1, metalness: 0, envMapIntensity: 0.9,
  }));
  const bindAt = new THREE.Matrix4().makeTranslation(at);
  const skinned = (g, m, weigh = neckSkin) => {
    weigh(g, at);
    const o = new THREE.SkinnedMesh(g, m);
    o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -0.07, 0), 0.30);
    o.receiveShadow = true;
    group.add(o);
    o.bind(skeleton, bindAt);
    return o;
  };
  const face = skinned(geo, mat);
  face.castShadow = true;

  const hairMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  const hair = new THREE.Mesh(lod ? thinHair(mesh(`hair_${name}`), `r${name}${lod}`, lod > 1 ? 0.4 : 0.65) : mesh(`hair_${name}`), hairMat);
  hair.castShadow = !lod;
  hair.receiveShadow = true;
  group.add(hair);
  if (quality === 'high' && hasMesh(`stubble_${name}`)) {
    skinned(mesh(`stubble_${name}`), hairMat);
  }

  if (hasMesh(`locks_${name}`)) {
    const long = mesh(`locks_${name}`);
    const locks = skinned(lod ? thinHair(long, `l${name}${lod}`, lod > 1 ? 0.4 : 0.65) : long, hairMat, locksSkin);
    locks.castShadow = !lod;
  }

  const eyeMat = new THREE.MeshPhysicalMaterial({ map: eyeTexture(iris), roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.2 });
  const E = meta.eye;
  const R = meta.eyeR;
  const eyes = [];
  for (const s of [1, -1]) {
    const e = new THREE.Mesh(eyeGeometry(), eyeMat);
    e.scale.set(R * 1.10, R * 1.10, R); // a shade wide, so white fills the corners
    e.position.set(E[0] * s, E[1], E[2]);
    e.receiveShadow = true;
    group.add(e);
    eyes.push(e);
  }

  // Lids: strips on an ellipsoid around each eyeball, re-shaped whenever the squint changes.
  const count = LS * LT;
  const lidGeo = new THREE.BufferGeometry();
  const N = count * 4;
  const pos = new Float32Array(N * 3);
  const nor = new Float32Array(N * 3);
  const uv = new Float32Array(N * 2);
  const idx = [];
  for (let k = 0; k < 4; k++) {
    for (let t = 0; t < LT - 1; t++) {
      for (let i = 0; i < LS - 1; i++) {
        const a = k * count + t * LS + i;
        const b = a + 1;
        const c = a + LS;
        if ((k & 1) === (k >> 1)) idx.push(a, b, c, b, c + 1, c);
        else idx.push(a, c, b, b, c, c + 1);
      }
    }
  }
  lidGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  lidGeo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  lidGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  lidGeo.setIndex(idx);
  const lidMat = skinShader(mat.clone());
  lidMat.side = THREE.DoubleSide;
  const lids = new THREE.Mesh(lidGeo, lidMat);
  lids.frustumCulled = false;
  lids.receiveShadow = true;
  group.add(lids);
  // Wet, dark lash line that follows the margins.
  const lashGeo = new THREE.BufferGeometry();
  const LASH = 54;
  const lpos = new Float32Array(LASH * 4 * 9);
  lashGeo.setAttribute('position', new THREE.BufferAttribute(lpos, 3));
  const lnor = new Float32Array(lpos.length);
  for (let i = 0; i < lnor.length; i += 3) lnor[i + 2] = 1;
  lashGeo.setAttribute('normal', new THREE.BufferAttribute(lnor, 3));
  const lash = new THREE.Mesh(lashGeo, new THREE.MeshStandardMaterial({ color: new THREE.Color(...meta.hair).multiplyScalar(0.12), roughness: 0.6, side: THREE.DoubleSide }));
  lash.frustumCulled = false;
  group.add(lash);

  const [vk, fk] = meta.phi;
  const [thA, thP] = meta.theta;
  const C = meta.centre;
  // Inverse of the bake's parameterisation, close enough for the small patch the lids cover.
  const phiInv = (deg) => {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 22; i++) {
      const m = (lo + hi) / 2;
      if (pchip(m) < deg) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  };
  const slopes = fcSlopes(vk, fk);
  const pchip = (v) => {
    let i = 0;
    while (i < vk.length - 2 && v > vk[i + 1]) i++;
    const h = vk[i + 1] - vk[i];
    const t = (v - vk[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * fk[i] + (t3 - 2 * t2 + t) * h * slopes[i] + (-2 * t3 + 3 * t2) * fk[i + 1] + (t3 - t2) * h * slopes[i + 1];
  };
  const uvOf = (x, y, z, o) => {
    const dx = x - C[0];
    const dy = y - C[1];
    const dz = z - C[2];
    const th = Math.atan2(dx, dz) / Math.PI;
    let s = Math.abs(th) / thA;
    for (let i = 0; i < 6; i++) s -= (thA * s + (1 - thA) * s ** (1 + thP) - Math.abs(th)) / (thA + (1 - thA) * (1 + thP) * s ** thP);
    uv[o] = 0.5 + Math.sign(th) * s * 0.5;
    uv[o + 1] = phiInv((Math.asin(dy / Math.hypot(dx, dy, dz)) * 180) / Math.PI);
  };

  const cm = 0.01;
  const AX = 1.80 * cm;
  const AY = 1.42 * cm;
  const AZ = 1.36 * cm;
  function onLid(s, x, y, lift, o) {
    const q = Math.max(0.02, 1 - (x / AX) ** 2 - (y / AY) ** 2);
    const z = Math.sqrt(q) * AZ + lift;
    pos[o] = s * (E[0] + x);
    pos[o + 1] = E[1] + y;
    pos[o + 2] = E[2] + z;
    const nx = x / AX / AX;
    const ny = y / AY / AY;
    const nz = z / AZ / AZ;
    const l = Math.hypot(nx, ny, nz);
    nor[o] = (s * nx) / l;
    nor[o + 1] = ny / l;
    nor[o + 2] = nz / l;
  }
  let shape = -1;
  let first = true;
  const marginY = (upper, a, sq) => {
    const c = clamp((a - 0.075) / 0.85); // the corners close before the eyeball runs out
    const h = 4 * c * (1 - c);
    const skew = 1 + (0.5 - a) * 0.35; // the high point sits toward the nose
    const cant = -0.10 + 0.17 * a;
    return (upper ? cant + h * skew * (0.62 - 0.80 * sq) : cant - h * (0.50 - 0.36 * Math.min(1, sq * 1.1))) * cm;
  };
  function setSquint(sq) {
    if (Math.abs(sq - shape) < 0.004) return;
    shape = sq;
    let li = 0;
    for (let k = 0; k < 4; k++) {
      const s = k < 2 ? 1 : -1;
      const upper = (k & 1) === 0;
      for (let t = 0; t < LT; t++) {
        for (let i = 0; i < LS; i++) {
          const a = i / (LS - 1);
          const x = (-1.50 + 3.08 * a) * cm;
          const m = marginY(upper, a, sq);
          const bow = 0.30 + 0.70 * Math.sqrt(Math.max(0, 1 - ((a - 0.5) * 2) ** 2));
          const far = m * (1 - bow) + (upper ? 1.12 : -1.0) * cm * bow;
          const v = t / (LT - 1);
          // The first two rows are the lid's own thickness, rolled in toward the eye.
          const y = t === 0 ? m + (upper ? 0.03 : -0.03) * cm : m + (far - m) * ((t - 1) / (LT - 2)) ** 1.25;
          const lift = t === 0 ? -0.10 * cm : 0.02 * cm * Math.exp(-(((v - 0.16) / 0.12) ** 2)) - 0.10 * cm * v * v;
          const o = (k * count + t * LS + i) * 3;
          onLid(s, x, y, lift, o);
          if (first) uvOf(pos[o], pos[o + 1], pos[o + 2], (k * count + t * LS + i) * 2);
        }
      }
      for (let i = 0; i < LASH; i++) {
        const a = 0.06 + (0.9 * (i + 0.7 * Math.abs(Math.sin(i * 12.9)))) / LASH;
        const x = (-1.50 + 3.08 * a) * cm;
        const m = marginY(upper, a, sq);
        const q = Math.max(0.02, 1 - (x / AX) ** 2 - (m / AY) ** 2);
        const z = Math.sqrt(q) * AZ;
        const len = (upper ? 0.30 : 0.11) * (0.7 + 0.5 * a) * (0.75 + 0.4 * Math.abs(Math.sin(i * 7.7))) * cm;
        const fan = (a - 0.42) * 0.8;
        const w = 0.011 * cm;
        const px = s * (E[0] + x);
        const py = E[1] + m;
        const pz = E[2] + z;
        lpos.set([px - w, py, pz, px + w, py, pz, px + s * fan * len, py + (upper ? 0.12 : -0.8) * len, pz + len * 0.85], li);
        li += 9;
      }
    }
    first = false;
    lidGeo.attributes.position.needsUpdate = true;
    lidGeo.attributes.normal.needsUpdate = true;
    lashGeo.attributes.position.needsUpdate = true;
  }
  setSquint(squint);

  const h = {
    group, face, hair, eyes, meta, mat, lids,
    rest: squint,
    squint, // 0 wide open, ~0.6 the sun in his eyes, 1 shut
    look: new THREE.Vector2(), // yaw, pitch in radians
    blinkAt: 2 + Math.random() * 4,
    blink: 0,
    update(dt) {
      h.blinkAt -= dt;
      if (h.blinkAt < 0) {
        h.blinkAt = 2.6 + Math.random() * 5;
        h.blink = 1;
      }
      h.blink = Math.max(0, h.blink - dt * 6);
      const b = Math.sin(Math.min(1, h.blink) * Math.PI);
      setSquint(h.squint + (1 - h.squint) * b);
      for (const e of eyes) e.rotation.set(-h.look.y, h.look.x, 0);
    },
    setSquint,
  };
  return h;
}

function fcSlopes(x, y) {
  const n = x.length;
  const d = [];
  const h = [];
  for (let i = 0; i < n - 1; i++) {
    h.push(x[i + 1] - x[i]);
    d.push((y[i + 1] - y[i]) / h[i]);
  }
  const m = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) continue;
    const w1 = 2 * h[i] + h[i - 1];
    const w2 = h[i] + 2 * h[i - 1];
    m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  }
  const end = (h0, h1, d0, d1) => {
    let v = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
    if (Math.sign(v) !== Math.sign(d0)) v = 0;
    else if (Math.sign(d0) !== Math.sign(d1) && Math.abs(v) > 3 * Math.abs(d0)) v = 3 * d0;
    return v;
  };
  m[0] = end(h[0], h[1], d[0], d[1]);
  m[n - 1] = end(h[n - 2], h[n - 3], d[n - 2], d[n - 3]);
  return m;
}
