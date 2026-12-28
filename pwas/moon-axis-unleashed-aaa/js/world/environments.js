// The seven sortie environments. Each returns the same interface:
//   { mode: 'free'|'corridor', group, light, path?, bounds?, heightAt?, colliders, update(), dispose() }
import * as THREE from 'three';
import { Kit, xf, box, cyl, cylZ, sphere, torus, loft } from '../engine/geo.js';
import { regolith, armour, GLSL_NOISE } from '../engine/textures.js';
import { fbm, ridged, hash2, smoothstep, clamp, lerp, mulberry } from '../engine/noise.js';
import { createSky } from './sky.js';
import { glow, flameTime } from '../models/aircraft.js';
import { plasma } from '../models/structures.js';

const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- Lunar terrain

function crater(d, r, depth) {
  const x = d / r;
  if (x > 1.75) return 0;
  const bowl = x * x - 1;
  const rimX = Math.min(x - 1.75, 0);
  const rim = 0.4 * rimX * rimX;
  return Math.max(Math.min(bowl, rim), -0.78) * depth;
}

/** Scattered craters from a jittered grid. */
function craterField(x, z, cell, density, depth, seed) {
  const cx = Math.floor(x / cell);
  const cz = Math.floor(z / cell);
  let h = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const a = cx + i;
      const b = cz + j;
      if (hash2(a, b, seed) > density) continue;
      const px = (a + 0.25 + hash2(a, b, seed + 1) * 0.5) * cell;
      const pz = (b + 0.25 + hash2(a, b, seed + 2) * 0.5) * cell;
      const r = cell * (0.13 + 0.3 * hash2(a, b, seed + 3) ** 2);
      h += crater(Math.hypot(x - px, z - pz), r, r * depth);
    }
  }
  return h;
}

let regoMat = null;
/** PBR regolith that mixes three texture scales so the tiling never shows. */
function regolithMaterial() {
  if (regoMat) return regoMat;
  const t = regolith();
  regoMat = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normal, normalScale: new THREE.Vector2(1.15, 1.15), roughness: 0.97, metalness: 0, vertexColors: true, envMapIntensity: 0.3 });
  regoMat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 ra = texture2D(map, vMapUv).rgb, rb = texture2D(map, vMapUv*.173 + .31).rgb, rc = texture2D(map, vMapUv*6.1).rgb;
        float nearK = smoothstep(420., 30., vViewPosition.z);
        diffuseColor.rgb *= ra*(.42 + rb*1.15)*mix(1., .45 + rc.r*1.15, nearK)*.74;`)
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz*2.-1.; vec3 mapB = texture2D(normalMap, vNormalMapUv*.173+.31).xyz*2.-1.; vec3 mapC = texture2D(normalMap, vNormalMapUv*6.1).xyz*2.-1.;
        mapN.xy = mapN.xy*.8 + mapB.xy*.9 + mapC.xy*.7*nearK; mapN.xy *= normalScale; normal = normalize(tbn*mapN);`);
  };
  return regoMat;
}

const UVT = 1 / 150;

/** Square terrain, dense in the middle, with sun shadowing baked into vertex colour. */
function buildTerrain(fn, { H = 7000, N = 300, sun, tint = [1, 1, 1], shade = 0.16 }) {
  const warp = (t) => Math.sign(t) * (0.28 * Math.abs(t) + 0.72 * Math.abs(t) ** 2.8) * H;
  const curve = (x, z) => fn(x, z) - (x * x + z * z) / 70000;
  const n1 = N + 1;
  const xs = Array.from({ length: n1 }, (_, i) => warp((i / N) * 2 - 1));
  // Coarse height grid for the shadow march.
  const G = 300;
  const grid = new Float32Array((G + 1) * (G + 1));
  for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) grid[j * (G + 1) + i] = curve((i / G - 0.5) * 2 * H, (j / G - 0.5) * 2 * H);
  const sample = (x, z) => {
    const u = clamp((x / (2 * H) + 0.5) * G, 0, G - 1.001);
    const v = clamp((z / (2 * H) + 0.5) * G, 0, G - 1.001);
    const i = u | 0;
    const j = v | 0;
    const a = u - i;
    const b = v - j;
    const k = j * (G + 1) + i;
    return lerp(lerp(grid[k], grid[k + 1], a), lerp(grid[k + G + 1], grid[k + G + 2], a), b);
  };
  const pos = new Float32Array(n1 * n1 * 3);
  const uv = new Float32Array(n1 * n1 * 2);
  const col = new Float32Array(n1 * n1 * 3);
  const L = Math.hypot(sun.x, sun.z) || 1;
  const sx = sun.x / L;
  const sz = sun.z / L;
  const slope = sun.y / L;
  for (let j = 0; j < n1; j++) {
    for (let i = 0; i < n1; i++) {
      const k = j * n1 + i;
      const x = xs[i];
      const z = xs[j];
      const y = curve(x, z);
      pos.set([x, y, z], k * 3);
      uv.set([x * UVT, z * UVT], k * 2);
      let lit = 1;
      for (let d = 50; d < 2600; d *= 1.28) {
        const over = sample(x + sx * d, z + sz * d) - (y + slope * d + 5);
        if (over > 0) lit = Math.min(lit, 1 - over / (d * 0.045 + 3));
        if (lit <= 0) break;
      }
      const s = shade + (1 - shade) * clamp(lit, 0, 1);
      const v = 0.86 + 0.28 * fbm(x / 420, z / 420, 3, 91);
      col.set([s * v * tint[0], s * v * tint[1], s * v * tint[2] * (lit < 0.5 ? 1.06 : 1)], k * 3);
    }
  }
  const idx = new Uint32Array(N * N * 6);
  let o = 0;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * n1 + i;
      idx.set([a, a + n1, a + 1, a + 1, a + n1, a + n1 + 1], o);
      o += 6;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, regolithMaterial());
  mesh.receiveShadow = true;
  mesh.userData.own = true;
  return { mesh, heightAt: curve };
}

/** Boulders scattered on the surface, instanced. */
function boulders(heightAt, n, spread, seed) {
  const rnd = mulberry(seed);
  const g = new THREE.IcosahedronGeometry(1, 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 0.72 + 0.5 * fbm(x * 1.7 + z * 2.1 + 5, y * 2 - z + 9, 3, 4);
    p.setXYZ(i, x * k, y * k * 0.75, z * k);
  }
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(0.95), 3));
  const m = new THREE.InstancedMesh(g, regolithMaterial(), n);
  const o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * spread;
    const s = 1.4 + rnd() ** 5 * 17;
    o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    o.position.y = heightAt(o.position.x, o.position.z) + s * 0.2;
    o.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
    o.scale.setScalar(s);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  }
  m.castShadow = m.receiveShadow = true;
  m.userData.own = true;
  m.frustumCulled = false;
  return m;
}

// ---------------------------------------------------------------- Volumetric light

const coneMats = [];
/** Soft additive light shaft. The apex sits at the origin and the beam runs along -Y. */
export function lightCone(len, r, color, power = 0.5, r0 = 0.6) {
  const g = new THREE.CylinderGeometry(r0, r, len, 36, 1, true).translate(0, -len / 2, 0);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { c: { value: new THREE.Color(color).multiplyScalar(power) }, t: flameTime },
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vV, vW; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vec4 q = viewMatrix*w; vN = normalize(normalMatrix*normal); vV = normalize(-q.xyz); gl_Position = projectionMatrix*q; }',
    fragmentShader: `varying vec2 vUv; varying vec3 vN, vV, vW; uniform vec3 c; uniform float t; ${GLSL_NOISE}
      void main(){ float e = pow(abs(dot(normalize(vN), normalize(vV))), 1.8); float n = .62 + .76*fbm3(vW*.035 + vec3(t*.12, -t*.05, 0.), 3); float a = e*pow(vUv.y, 1.35)*n; gl_FragColor = vec4(c*a, a);${TAIL}}`,
  });
  coneMats.push(m);
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 6;
  mesh.userData.own = true;
  return mesh;
}

// ---------------------------------------------------------------- Corridor path

function makePath(x, y) {
  const pos = (s, out = V()) => out.set(x(s), y(s), -s);
  const a = V();
  const b = V();
  return {
    pos,
    /** Heading of the path at s: { yaw, pitch }. */
    dir(s) {
      pos(s - 4, a);
      pos(s + 4, b).sub(a).normalize();
      return { yaw: Math.atan2(-b.x, -b.z), pitch: Math.asin(b.y) };
    },
    /** World point from corridor coordinates (distance, right, up). */
    at(s, u, v, out = V()) {
      const { yaw } = this.dir(s);
      pos(s, out);
      out.x += Math.cos(yaw) * u;
      out.z -= Math.sin(yaw) * u;
      out.y += v;
      return out;
    },
  };
}

/** Recycles prebuilt segment variants along a path. */
function segmentPool(group, path, protos, len, count, pick) {
  const pools = protos.map(() => []);
  const live = new Map();
  const a = V();
  const b = V();
  return {
    live,
    end: Infinity,
    update(s) {
      const i0 = Math.floor(s / len) - 2;
      for (const [i, seg] of live) {
        if (i < i0 || i >= i0 + count || i * len >= this.end) {
          seg.visible = false;
          pools[seg.userData.v].push(seg);
          live.delete(i);
        }
      }
      for (let i = i0; i < i0 + count; i++) {
        if (live.has(i) || i * len >= this.end) continue;
        const v = pick(i);
        let seg = pools[v].pop();
        if (!seg) {
          seg = protos[v].clone(true);
          seg.userData.v = v;
          group.add(seg);
        }
        path.pos(i * len, a);
        path.pos((i + 1) * len, b);
        seg.position.copy(a);
        seg.up.set(0, 1, 0);
        seg.lookAt(a.x * 2 - b.x, a.y * 2 - b.y, a.z * 2 - b.z);
        seg.visible = true;
        live.set(i, seg);
      }
    },
  };
}

function disposeTree(group) {
  group.traverse((o) => {
    if (o.userData.own) {
      o.geometry?.dispose();
      if (o.material?.isShaderMaterial) o.material.dispose();
    }
  });
}

function baseEnv(R, sky, group, light) {
  R.scene.add(group, sky.group);
  R.scene.fog = light.fog ? new THREE.FogExp2(light.fog[0], light.fog[1]) : null;
  R.setEnvironment({ sunDir: light.sunDir, earthDir: light.earthDir, ...light.ibl });
  R.setLights(light);
  return {
    group, sky, light, colliders: [], obstacles: () => [],
    update(dt) { sky.update(dt, R.camera); },
    dispose() {
      R.scene.remove(group, sky.group);
      sky.dispose();
      disposeTree(group);
      group.traverse((o) => { if (o.userData.merged) o.geometry.dispose(); });
    },
  };
}

function markMerged(g) {
  g.traverse((o) => { if (o.isMesh) o.userData.merged = true; });
  return g;
}

const structMats = (over = {}) => ({
  hull: armour('fort', { base: [104, 100, 98], seed: 12, rust: 0.22, hazard: true }),
  lit: armour('station', { base: [128, 132, 140], seed: 33, rust: 0.05, lights: ['#ffd9a0', '#ffe9c8', '#a8dcff'], rough: 0.45 }),
  dark: glowless(0x1b1d22),
  steel: steelM(),
  amber: glow(0xffa030, 4),
  hot: glow(0xff3a3a, 4.5),
  cyan: glow(0x58d4ff, 4),
  ...over,
});
let _dk = null;
let _st = null;
const glowless = (c) => (_dk ||= new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.6 }));
const steelM = () => (_st ||= new THREE.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.32, metalness: 0.92 }));

// ================================================================ 1: Cislunar

function station() {
  const k = new Kit();
  const solar = new THREE.MeshStandardMaterial({ color: 0x14264e, roughness: 0.18, metalness: 0.75, emissive: 0x06122e, emissiveIntensity: 0.6 });
  k.add('lit', torus(260, 26, 16, 96), null, [40, 4]);
  k.add('steel', torus(260, 4, 8, 96), xf(0, 0, 27));
  k.add('steel', torus(260, 4, 8, 96), xf(0, 0, -27));
  k.add('amber', torus(286.4, 0.9, 6, 120));
  k.add('lit', cylZ(46, 46, 190, 28), null, [8, 5]);
  k.add('lit', cylZ(24, 46, 40, 28), xf(0, 0, -115), [6, 1]);
  k.add('steel', cylZ(12, 20, 60, 20), xf(0, 0, 124));
  k.add('hot', sphere(4, 12, 10), xf(0, 0, 156));
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    k.add('lit', cyl(9, 11, 200, 14), xf(Math.sin(a) * 148, Math.cos(a) * 148, 0, 0, 0, -a), [2, 6]);
    k.plate('hull', 66, 40, 74, xf(Math.sin(a) * 262, Math.cos(a) * 262, 0, 0, 0, -a), 40);
    k.add('cyan', box(40, 1.4, 1.4), xf(Math.sin(a) * 283, Math.cos(a) * 283, 37, 0, 0, -a));
  }
  for (const sx of [-1, 1]) {
    k.add('steel', box(300, 5, 5), xf(sx * 200, 0, 70));
    for (let i = 0; i < 4; i++) k.add('solar', box(62, 150, 1.6), xf(sx * (110 + i * 68), 0, 70));
  }
  return markMerged(k.build(structMats({ solar }), { cast: false }));
}

function asteroids(n, seed, keepOut) {
  const rnd = mulberry(seed);
  const g = new THREE.IcosahedronGeometry(1, 14);
  const p = g.attributes.position;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    let k = 0.62 + 0.55 * fbm(x * 1.4 + 9 + z * 0.9, y * 1.4 - z * 1.1 + 4, 5, 3) + 0.12 * ridged(x * 4 + z * 3, y * 4 - z * 2, 3, 8);
    for (let j = 0; j < 9; j++) {
      const a = hash2(j, 1, seed) * 6.28;
      const u = hash2(j, 2, seed) * 2 - 1;
      const s = Math.sqrt(1 - u * u);
      const d = Math.hypot(x - Math.cos(a) * s, y - u, z - Math.sin(a) * s);
      const r = 0.18 + hash2(j, 3, seed) * 0.35;
      k += crater(d, r, r * 0.42);
    }
    p.setXYZ(i, x * k, y * k * 0.8, z * k);
    c.fill(0.72 + 0.4 * k * 0.5, i * 3, i * 3 + 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  // Weld normals: the geometry is non-indexed, so average by position.
  const map = new Map();
  g.computeVertexNormals();
  const nr = g.attributes.normal;
  const key = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
  for (let i = 0; i < p.count; i++) {
    const q = key(i);
    const v = map.get(q) || V(0, 0, 0);
    v.x += nr.getX(i);
    v.y += nr.getY(i);
    v.z += nr.getZ(i);
    map.set(q, v);
  }
  for (const v of map.values()) v.normalize();
  for (let i = 0; i < p.count; i++) {
    const v = map.get(key(i));
    nr.setXYZ(i, v.x, v.y, v.z);
  }
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 2);
  const m = new THREE.InstancedMesh(g, regolithMaterial(), n);
  const o = new THREE.Object3D();
  const list = [];
  for (let i = 0; i < n; i++) {
    let q;
    let s;
    do {
      const a = rnd() * Math.PI * 2;
      const r = 420 + rnd() * 2300;
      q = V(Math.cos(a) * r, (rnd() - 0.5) * 1000, Math.sin(a) * r);
      s = 14 + rnd() ** 3 * 150;
    } while (keepOut(q, s));
    o.position.copy(q);
    o.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
    o.scale.setScalar(s);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    list.push({ p: q, r: s * 0.95 });
  }
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  m.userData.own = true;
  return { mesh: m, list };
}

function envCislunar(R) {
  const sunDir = V(0.62, 0.42, 0.5).normalize();
  const earthDir = V(-0.42, 0.13, -0.9).normalize();
  const sky = createSky({ sunDir, earth: { dir: earthDir, dist: 17000, radius: 4300, face: 0.1, sun: V(0.85, 0.35, 0.1) }, limb: { radius: 21000, drop: 760 } });
  const group = new THREE.Group();
  const st = station();
  st.position.set(820, 210, -1650);
  st.rotation.set(0.25, -0.65, 0.1);
  group.add(st);
  const rocks = asteroids(46, 5, (q, s) => q.distanceTo(st.position) < 420 + s || Math.hypot(q.x, q.y) < 170 + s);
  group.add(rocks.mesh);
  const env = baseEnv(R, sky, group, {
    sunDir, earthDir, sun: 4.6, sunColor: 0xfff0da, rim: 2.0, rimColor: 0x6fb0ff, rimDir: V(-0.7, 0.2, -0.65), hemi: 0.75, hemiSky: 0x7fa9e6, hemiGround: 0x54504a, exposure: 1.05, bloom: 0.5,
    ibl: { ground: 0x7a746c, groundPower: 0.75, earthPower: 3 },
  });
  env.mode = 'free';
  env.arena = { center: V(0, 0, -300), radius: 2100 };
  env.start = { pos: V(0, 0, 900), yaw: 0 };
  env.colliders.push(...rocks.list, { p: st.position, r: 60 });
  st.updateMatrixWorld(true);
  for (let i = 0; i < 24; i++) env.colliders.push({ p: V(Math.sin((i / 24) * 6.283) * 260, Math.cos((i / 24) * 6.283) * 260, 0).applyMatrix4(st.matrixWorld), r: 36 });
  const up = env.update;
  env.update = (dt) => {
    up(dt);
    st.rotation.z += dt * 0.012;
  };
  return env;
}

// ================================================================ 2: Schrödinger

function envSchrodinger(R) {
  const sunDir = V(-0.72, 0.36, -0.28).normalize();
  const earthDir = V(0.5, 0.34, -0.8).normalize();
  const big = [[-900, -900, 620, 0.36], [1150, -350, 480, 0.36], [300, 1500, 700, 0.32], [-1700, 700, 560, 0.34], [1500, -1700, 760, 0.33], [150, -2100, 420, 0.4]];
  const fn = (x, z) => {
    const r = Math.hypot(x, z);
    let h = (fbm(x / 1300, z / 1300, 5, 3) - 0.5) * 300 + (fbm(x / 210, z / 210, 4, 12) - 0.5) * 34;
    for (const [cx, cz, cr, d] of big) h += crater(Math.hypot(x - cx, z - cz), cr, cr * d);
    h += craterField(x, z, 460, 0.6, 0.32, 41) + craterField(x, z, 150, 0.55, 0.3, 57);
    h += ridged(x / 1500, z / 1500, 5, 21) ** 1.5 * 1250 * smoothstep(1900, 4600, r);
    return h;
  };
  const sky = createSky({ sunDir, earth: { dir: earthDir, dist: 17000, radius: 2300, face: 3.9, sun: V(-0.9, 0.35, 0.35) }, domeSpin: 2.6 });
  const group = new THREE.Group();
  const T = buildTerrain(fn, { sun: sunDir, tint: [1.04, 1.0, 0.95], shade: 0.14 });
  group.add(T.mesh, boulders(T.heightAt, 520, 2600, 8));
  const env = baseEnv(R, sky, group, {
    sunDir, earthDir, sun: 5.4, sunColor: 0xffefd6, rim: 1.5, rimColor: 0x7ab6ff, rimDir: V(0.6, 0.35, 0.7), hemi: 0.62, hemiSky: 0x7396cf, hemiGround: 0x6b635a, exposure: 1.02, bloom: 0.45, shadowRange: 170,
    fog: [0x0c0e14, 0.000055], ibl: { ground: 0x9a9084, groundPower: 0.9, horizon: 0x10141c },
  });
  env.mode = 'free';
  env.heightAt = T.heightAt;
  env.arena = { center: V(0, 0, 0), radius: 2500 };
  env.start = { pos: V(0, T.heightAt(0, 1100) + 75, 1100), yaw: 0 };
  env.flak = { quiet: 130, heavy: 440 };
  return env;
}

// ================================================================ 3: Festung Selene

function trenchSegments(len) {
  const mats = structMats({
    wall: armour('trench', { base: [108, 106, 110], seed: 61, rust: 0.2, lights: ['#ffb45a', '#ff8a3a', '#ffd9a0'], hazard: true, bump: 4 }),
    floor: armour('trenchfloor', { base: [74, 74, 80], seed: 71, rust: 0.3, hazard: true }),
    lava: glow(0xff3a14, 3.2),
  });
  const L = len + 4;
  const out = [];
  for (let v = 0; v < 4; v++) {
    const k = new Kit();
    const z = -len / 2;
    k.plate('floor', 84, 6, L, xf(0, -61, z), 34);
    k.plate('floor', 20, 3, L, xf(0, -57, z), 26);
    k.pair('lava', box(5, 0.6, L), xf(38, -57.8, z));
    k.pair('amber', box(0.5, 0.5, L), xf(10.4, -55.3, z));
    for (const [x, y, r] of [[30, -54, 2.2], [26, -55, 1.3], [23, -55.4, 0.9]]) k.pair('steel', cylZ(r, r, L, 14), xf(x, y, z), [1, 6]);
    // Stepped walls
    k.pair('wall', wallGeo(L, 38, 34), xf(61, -42, z));
    k.pair('wall', wallGeo(L, 46, 42), xf(72, -2, z));
    k.pair('wall', wallGeo(L, 40, 42), xf(84, 40, z));
    k.pair('hull', wallGeo(L, 5, 46), xf(80, 61, z));
    // Buttresses
    for (const zz of [-12, -len * 0.5, -len + 12]) {
      k.pair('hull', loft([{ z: -3.2, w: 7, h: 58, n: 8 }, { z: 3.2, w: 7, h: 58, n: 8 }], { radial: 16, smooth: 1 }), xf(57, 2, zz, 0, 0, -0.17), [1, 6]);
      k.pair('hull', box(12, 8, 9), xf(47, -47, zz), [1, 0.5]);
      k.pair('amber', box(0.4, 26, 0.7), xf(50.2, -10, zz + 3.5, 0, 0, -0.17));
    }
    for (const y of [-22, 20]) {
      k.pair('steel', box(3.2, 1.0, L), xf(50.6 + (y > 0 ? 8 : 0), y, z), [1, 1]);
      k.pair(y > 0 ? 'hot' : 'amber', box(0.24, 0.4, L * 0.92), xf(48.8 + (y > 0 ? 8 : 0), y, z));
    }
    if (v === 1) {
      // Gantry overhead
      for (const zz of [-30, -46]) {
        k.plate('hull', 142, 9, 5, xf(0, 46, zz), 18);
        for (let i = -5; i <= 5; i++) k.add('steel', box(1, 1, 16), xf(i * 11, 42, -38));
      }
      k.add('hot', box(110, 0.7, 0.5), xf(0, 41.4, -27.2));
    } else if (v === 2) {
      // Low bridge: fly over or under
      k.plate('hull', 120, 9, 18, xf(0, -9, -45), 18);
      k.plate('floor', 120, 1.4, 21, xf(0, -4, -45), 18);
      for (const zz of [-35.4, -54.6]) k.add('hot', box(112, 0.8, 0.5), xf(0, -9, zz));
      for (let i = -4; i <= 4; i++) k.plate('hull', 3, 5, 22, xf(i * 12, -15, -45), 10);
    } else if (v === 3) {
      // Reactor stacks on the parapet
      for (const zz of [-26, -64]) {
        k.pair('hull', cyl(8, 12, 60, 14), xf(80, 86, zz), [4, 3]);
        k.pair('hot', cyl(7, 7, 1, 14), xf(80, 116.4, zz));
        k.pair('wall', cyl(5, 5, 90, 14), xf(52, -10, zz), [2, 5]);
      }
    }
    out.push(markMerged(k.build(mats, { cast: true })));
  }
  return out;
}

function wallGeo(L, h, w) {
  const g = new THREE.BoxGeometry(w, h, L);
  const uv = g.attributes.uv;
  const dims = [[L, h], [L, h], [w, L], [w, L], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) uv.setXY(f * 4 + i, (uv.getX(f * 4 + i) * dims[f][0]) / 46, (uv.getY(f * 4 + i) * dims[f][1]) / 46);
  return g;
}

function searchlights(group, n, color) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const c = lightCone(280, 26, color, 0.34, 1.4);
    group.add(c);
    list.push({ c, side: i % 2 ? 1 : -1, off: i, ph: i * 1.7 });
  }
  return list;
}

function envTrench(R) {
  const sunDir = V(-0.5, 0.72, -0.34).normalize();
  const earthDir = V(0.12, 0.34, -1).normalize();
  const sky = createSky({ sunDir, earth: { dir: earthDir, dist: 17000, radius: 2900, face: 5.2, sun: V(-0.8, 0.5, 0.45) }, domeSpin: 0.2 });
  const group = new THREE.Group();
  const LEN = 90;
  const path = makePath((s) => 130 * Math.sin(s / 1000) + 44 * Math.sin(s / 410 + 1), (s) => 16 * Math.sin(s / 800));
  const quietUntil = 5;
  const pick = (i) => (i < quietUntil ? (i & 1 ? 3 : 0) : [0, 3, 1, 0, 2, 3, 0, 1][((i % 8) + 8) % 8]);
  const pool = segmentPool(group, path, trenchSegments(LEN), LEN, 20, pick);
  const beams = searchlights(group, 8, 0xffd9a8);
  const env = baseEnv(R, sky, group, {
    sunDir, earthDir, sun: 5.2, sunColor: 0xffe6c4, rim: 1.7, rimColor: 0x6aa6ff, rimDir: V(0.3, 0.7, 0.9), hemi: 1.05, hemiSky: 0x7f9ed6, hemiGround: 0x9a3a1c, exposure: 1.12, bloom: 0.6, shadowRange: 150,
    fog: [0x1a1216, 0.00072], ibl: { ground: 0x8a3c1e, groundPower: 0.9, horizon: 0x2a2028, strips: 0.8, stripColor: 0xff8a3a },
  });
  env.mode = 'corridor';
  env.path = path;
  env.pool = pool;
  env.bounds = { u: 42, v0: -47, v1: 62, shape: 'box' };
  env.wall = { u: 46, v0: -56 };
  env.obstacles = (s0, s1) => {
    const o = [];
    for (let i = Math.floor(s0 / LEN) - 1; i <= Math.floor(s1 / LEN); i++) {
      if (pick(i) === 1) o.push({ s0: i * LEN + 27, s1: i * LEN + 49, u0: -80, u1: 80, v0: 41, v1: 51 });
      if (pick(i) === 2) o.push({ s0: i * LEN + 35, s1: i * LEN + 55, u0: -80, u1: 80, v0: -17, v1: -3 });
    }
    return o;
  };
  const up = env.update;
  const p = V();
  env.update = (dt, t, s) => {
    up(dt);
    pool.update(s);
    for (const b of beams) {
      const bs = Math.floor(s / 170) * 170 + b.off * 170 + 60;
      path.at(bs, b.side * 60, 62, p);
      b.c.position.copy(p);
      const a = Math.sin(t * 0.6 + b.ph) * 0.5;
      b.c.rotation.set(Math.sin(t * 0.43 + b.ph) * 0.45, 0, b.side * (-0.62 + a * 0.6));
    }
  };
  return env;
}

// ================================================================ 4: Kesselgrube

function yard(heightAt) {
  const k = new Kit();
  const gy = heightAt(0, -500);
  const put = (x, y, z, ...r) => xf(x, gy + y, z, ...r);
  // Blast doors set in a bunker face, with the loading hall running out the far side
  for (const s of [-1, 1]) {
    k.plate('hull', 130, 150, 60, put(s * 145, 45, -1250), 46);
    k.plate('hull', 18, 134, 30, put(s * 92, 48, -1212), 20);
    k.add('amber', box(2, 92, 1), put(s * 82, 48, -1208));
    k.plate('hull', 16, 132, 220, put(s * 88, 34, -1390), 46);
    k.plate('lit', 1, 40, 214, put(s * 79.4, 58, -1392), 40);
    k.add('hot', box(1, 1, 270), put(s * 26, -1.6, -1360));
    k.add('steel', box(1, 1.6, 276), put(s * 6, -1.2, -1360));
    k.add('amber', box(2, 92, 1.4), put(s * 79, 46, -1500.6));
    // Rods racked along the walls
    for (const z of [-1330, -1440]) {
      k.add('steel', cylZ(5, 5, 84, 20), put(s * 58, 16, z), [2, 5]);
      for (const a of [-1, 1]) k.plate('hull', 18, 13, 7, put(s * 58, 5, z + a * 28), 12);
    }
  }
  k.plate('hull', 160, 28, 60, put(0, 106, -1250), 46);
  k.plate('hull', 320, 60, 90, put(0, 140, -1262), 46);
  k.plate('hull', 192, 14, 220, put(0, 99, -1390), 46);
  k.plate('hull', 164, 44, 292, put(0, -24, -1358), 30);
  k.add('amber', box(170, 2, 1.4), put(0, 97, -1208));
  k.add('amber', box(160, 2, 1.4), put(0, 91, -1500.6));
  for (let z = -1296; z > -1500; z -= 40) {
    k.plate('hull', 160, 7, 6, put(0, 88.5, z), 20);
    k.add('amber', box(96, 0.8, 1), put(0, 84.6, z));
    for (const s of [-1, 1]) {
      k.plate('hull', 6, 92, 6, put(s * 77, 44, z), 20);
      k.add('amber', box(0.6, 60, 1), put(s * 73.8, 42, z));
    }
  }
  // Gantry cranes, fuel spheres, rod racks
  for (const [x, z, r] of [[-380, -760, 0.3], [420, -620, -0.4], [-460, -180, 0.1], [470, -60, 0.2]]) {
    const y = heightAt(x, z) - gy;
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.plate('hull', 6, 96, 6, put(x + a * 44, y + 46, z + b * 16, 0, r), 12);
    k.plate('hull', 150, 11, 16, put(x, y + 98, z, 0, r), 24);
    k.plate('lit', 20, 14, 20, put(x + 26, y + 86, z, 0, r), 24);
    k.add('steel', cyl(0.8, 0.8, 50, 8), put(x - 30, y + 66, z));
    k.add('hot', box(150, 0.8, 0.8), put(x, y + 104, z + 8, 0, r));
  }
  for (const [x, z] of [[-250, -980], [-190, -1000], [250, -990], [312, -1010], [-560, -520], [590, -400]]) {
    const y = heightAt(x, z) - gy;
    k.add('hull', sphere(24, 30, 20), put(x, y + 25, z), [5, 3]);
    k.add('amber', torus(24.4, 0.4, 6, 50), put(x, y + 25, z, Math.PI / 2));
    for (let i = 0; i < 6; i++) k.add('steel', cyl(1, 1, 26, 8), put(x + Math.cos(i * 1.05) * 20, y + 8, z + Math.sin(i * 1.05) * 20));
  }
  for (let i = 0; i < 12; i++) {
    const s = i % 2 ? 1 : -1;
    const z = -1130 + (i >> 1) * 170;
    const x = s * 74;
    const y = heightAt(x, z) - gy;
    k.add('steel', cyl(0.8, 1.3, 40, 8), put(x, y + 20, z));
    k.add('amber', sphere(2.2, 14, 10), put(x, y + 41, z));
  }
  // Railbed into the doors
  for (let i = 0; i < 46; i++) {
    const z = -1190 + i * 26;
    const y = heightAt(0, z) - gy;
    k.plate('dark', 20, 1.6, 9, put(0, y + 1, z));
    for (const s of [-1, 1]) k.add('steel', box(1, 1.6, 27), put(s * 6, y + 2.6, z));
  }
  const group = k.build(structMats());
  const gate = yardGate(gy);
  group.add(gate.doors, gate.wreck);
  return { group: markMerged(group), gate };
}

/** The yard blast doors: whole until blast(), then eighteen loose plates and a clear way through. */
function yardGate(gy) {
  const FACE = -1210;
  const mats = structMats();
  const intact = new Kit();
  const wreck = new THREE.Group();
  const plates = [];
  for (const s of [-1, 1]) {
    intact.plate('lit', 78, 92, 12, xf(s * 41, gy + 46, -1216), 40);
    intact.add('hot', box(66, 1.4, 1), xf(s * 41, gy + 60, -1209.4));
    for (let i = 0; i < 9; i++) {
      const k = new Kit();
      k.plate('lit', 25, 29.6, 5, null, 40);
      if (i % 3 === 1) k.add('hot', box(20, 1.4, 1), xf(0, 0, 3.1));
      const m = k.build(mats);
      m.position.set(s * (15 + ((i / 3) | 0) * 26), gy + 15.4 + (i % 3) * 30.6, -1216);
      wreck.add(m);
      plates.push({ m, s, v: V(), w: V(), still: false });
    }
  }
  intact.add('dark', box(5, 92, 8), xf(0, gy + 46, -1216));
  const doors = intact.build(mats);
  wreck.visible = false;
  const at = V();
  const r = (a, b) => a + Math.random() * (b - a);
  const gate = {
    doors, wreck, open: false, center: V(0, gy + 46, FACE), half: { x: 80, y: 46 }, exit: -1500,
    /** Where a shot travelling from a to b meets the outer face, or null. */
    hit(a, b) {
      if (gate.open || a.z < FACE || b.z >= FACE) return null;
      at.lerpVectors(a, b, (a.z - FACE) / (a.z - b.z));
      return Math.abs(at.x) < gate.half.x && Math.abs(at.y - gate.center.y) < gate.half.y ? at : null;
    },
    blast() {
      gate.open = true;
      doors.visible = false;
      wreck.visible = true;
      // Everything is thrown clear of the centreline: that is the flight path.
      for (const [i, p] of plates.entries()) {
        p.v.set(p.s * r(34, 74), r(6, 58), i % 2 ? r(24, 84) : r(-90, -40));
        p.w.set(r(-3.4, 3.4), r(-3.4, 3.4), r(-2, 2));
      }
    },
    update(dt) {
      if (!gate.open) return;
      for (const p of plates) {
        if (p.still) continue;
        p.v.y -= 16 * dt;
        p.v.z *= Math.exp(-0.7 * dt);
        p.m.position.addScaledVector(p.v, dt);
        p.m.rotation.x += p.w.x * dt;
        p.m.rotation.y += p.w.y * dt;
        p.m.rotation.z += p.w.z * dt;
        const inside = p.m.position.z < FACE;
        if (inside && Math.abs(p.m.position.x) > 62) {
          p.m.position.x = Math.sign(p.m.position.x) * 62;
          p.v.x *= -0.15;
        }
        if (p.m.position.y < gy + (inside ? 5 : -7)) p.still = true;
      }
    },
  };
  return gate;
}

function envKesselgrube(R) {
  const sunDir = V(0.78, 0.33, 0.12).normalize();
  const earthDir = V(-0.6, 0.16, -0.75).normalize();
  const fn = (x, z) => {
    const r = Math.hypot(x, z + 300);
    let h = (fbm(x / 900, z / 900, 5, 63) - 0.5) * 120 + (fbm(x / 170, z / 170, 4, 14) - 0.5) * 22;
    const flat = smoothstep(420, 1000, Math.hypot(x * 1.1, (z + 700) * 0.8));
    h = h * (0.16 + 0.84 * flat) + (craterField(x, z, 420, 0.5, 0.28, 141) + craterField(x, z, 140, 0.5, 0.28, 157)) * flat;
    // Kettle wall: terraced, 600 m high
    const w = smoothstep(1650, 2700, r + (fbm(x / 500, z / 500, 4, 33) - 0.5) * 520);
    const terr = w + Math.sin(w * 18.85) * 0.035;
    h += terr * 640 + ridged(x / 1200, z / 1200, 5, 77) ** 1.6 * 620 * smoothstep(2300, 4200, r);
    return h - 40;
  };
  const sky = createSky({ sunDir, earth: { dir: earthDir, dist: 17000, radius: 1900, face: 1.2, sun: V(0.9, 0.3, 0.1) }, domeSpin: 4.1 });
  const group = new THREE.Group();
  const T = buildTerrain(fn, { sun: sunDir, tint: [1.08, 0.99, 0.9], shade: 0.17 });
  const Y = yard(T.heightAt);
  group.add(T.mesh, boulders(T.heightAt, 380, 2200, 19), Y.group);
  const beams = searchlights(group, 5, 0xffc890);
  const env = baseEnv(R, sky, group, {
    sunDir, earthDir, sun: 5.6, sunColor: 0xffdfb8, rim: 1.7, rimColor: 0x7ab0ff, rimDir: V(-0.8, 0.35, 0.3), hemi: 0.7, hemiSky: 0x7e98cc, hemiGround: 0x7a5a3e, exposure: 1.05, bloom: 0.5, shadowRange: 170,
    fog: [0x15110f, 0.00008], ibl: { ground: 0xa08468, groundPower: 0.9, horizon: 0x1a1614 },
  });
  env.mode = 'free';
  env.heightAt = T.heightAt;
  env.arena = { center: V(0, 0, -200), radius: 2000 };
  env.start = { pos: V(0, T.heightAt(0, 1000) + 110, 1000), yaw: 0 };
  env.gate = Y.gate;
  const up = env.update;
  env.update = (dt, t) => {
    up(dt);
    Y.gate.update(dt);
    beams[4].c.visible = !Y.gate.open;
    beams.forEach((b, i) => {
      const x = [-300, 300, -520, 540, 0][i];
      const z = [-1160, -1160, -300, -200, -1210][i];
      b.c.position.set(x, T.heightAt(x, z) + 60, z);
      b.c.rotation.set(Math.PI + Math.sin(t * 0.3 + i) * 0.5, 0, Math.cos(t * 0.37 + i * 2) * 0.6);
    });
  };
  return env;
}

// ================================================================ 5: Stabzug

function envStabzug(R) {
  const sunDir = V(0.55, 0.42, -0.52).normalize();
  const earthDir = V(-0.36, 0.26, -0.9).normalize();
  const sky = createSky({ sunDir, earth: { dir: earthDir, dist: 17000, radius: 2700, face: 4.6, sun: V(0.95, 0.4, 0.2) }, limb: { radius: 21000, drop: 130 }, domeSpin: 3.3 });
  const group = new THREE.Group();
  const LEN = 240;
  const FLY = 44;
  const cx = (s) => 170 * Math.sin(s / 1150) + 60 * Math.sin(s / 460 + 2);
  const path = makePath(cx, () => FLY);
  const ground = (u, s) => {
    const a = Math.abs(u);
    const side = u < 0 ? 0 : 500;
    const w = smoothstep(46, 300, a + (fbm(s / 190, side + a / 90, 3, 5) - 0.5) * 90);
    let h = w * (70 + 250 * ridged(s / 520 + side, u / 520, 5, 9) ** 1.35) + (fbm(s / 60, u / 60 + side, 4, 2) - 0.5) * 11 * smoothstep(9, 36, a);
    h += craterField(u + 3000, s, 130, 0.5, 0.3, 25) * smoothstep(20, 60, a) * (1 - w * 0.6);
    h -= smoothstep(600, 1300, a) * 420;
    return h - smoothstep(9, 22, a) * 5;
  };
  const NU = 72;
  const NS = 22;
  const us = Array.from({ length: NU + 1 }, (_, i) => {
    const t = (i / NU) * 2 - 1;
    return Math.sign(t) * (0.2 * Math.abs(t) + 0.8 * Math.abs(t) ** 2.4) * 1300;
  });
  const sl = { x: sunDir.x, y: sunDir.y, z: sunDir.z };
  const COUNT = 13;
  const chunks = [];
  const mats = structMats({ rail: glow(0xff7a2a, 3.6), beam: armour('rail', { base: [98, 88, 92], seed: 21, rust: 0.38, hazard: true }) });

  // Trackside furniture is prebuilt in path-local space and dropped on each chunk.
  const fk = new Kit();
  for (const s of [-1, 1]) {
    fk.plate('beam', 5, 46, 7, xf(s * 27, 22, 0), 14);
    fk.plate('beam', 4, 24, 5, xf(s * 21, 42, 0, 0, 0, s * 0.62), 14);
    fk.add('amber', box(0.5, 34, 0.6), xf(s * 24.3, 20, 3.4));
  }
  fk.plate('beam', 40, 7, 8, xf(0, 50, 0), 14);
  fk.add('hot', box(30, 0.7, 0.5), xf(0, 46.2, 4.2));
  const arch = markMerged(fk.build(mats));
  const pk = new Kit();
  for (const s of [-1, 1]) {
    pk.add('steel', cyl(0.5, 0.8, 17, 8), xf(s * 16, 7, 0));
    pk.add('amber', sphere(1.0, 12, 10), xf(s * 16, 16.2, 0));
    pk.plate('dark', 4, 2, 4, xf(s * 16, -0.6, 0));
  }
  const post = markMerged(pk.build(mats));

  for (let i = 0; i < COUNT; i++) {
    const g = new THREE.BufferGeometry();
    const nv = (NU + 1) * (NS + 1);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(nv * 2), 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
    const idx = [];
    for (let b = 0; b < NS; b++) for (let a = 0; a < NU; a++) {
      const q = b * (NU + 1) + a;
      idx.push(q, q + 1, q + NU + 1, q + 1, q + NU + 2, q + NU + 1);
    }
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, regolithMaterial());
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.userData.own = true;
    const track = new THREE.Mesh(new THREE.BufferGeometry(), steelM());
    const live = new THREE.Mesh(new THREE.BufferGeometry(), mats.rail);
    const bed = new THREE.Mesh(new THREE.BufferGeometry(), mats.beam);
    for (const m of [track, live, bed]) {
      m.frustumCulled = false;
      m.userData.own = true;
      m.receiveShadow = true;
    }
    const posts = [post.clone(true), post.clone(true), post.clone(true)];
    const a = arch.clone(true);
    group.add(mesh, track, live, bed, a, ...posts);
    chunks.push({ i: null, mesh, track, live, bed, posts, arch: a });
  }

  const strip = (m, i, prof) => {
    // Extrude a small cross-section along the path.
    const n = 16;
    const pos = [];
    const nor = [];
    const uv = [];
    const idx = [];
    for (const [x0, y0, x1, y1] of prof) {
      const base = pos.length / 3;
      const nx = y1 - y0;
      const ny = -(x1 - x0);
      const l = Math.hypot(nx, ny) || 1;
      for (let k = 0; k <= n; k++) {
        const s = (i + k / n) * LEN;
        const x = cx(s);
        pos.push(x + x0, y0, -s, x + x1, y1, -s);
        nor.push(-nx / l, -ny / l, 0, -nx / l, -ny / l, 0);
        uv.push((k * LEN) / n / 14, 0, (k * LEN) / n / 14, Math.hypot(x1 - x0, y1 - y0) / 14);
        if (k < n) idx.push(base + k * 2, base + k * 2 + 1, base + k * 2 + 2, base + k * 2 + 1, base + k * 2 + 3, base + k * 2 + 2);
      }
    }
    const g = m.geometry;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
  };

  function fill(c, i) {
    c.i = i;
    const g = c.mesh.geometry;
    const P = g.attributes.position.array;
    const N = g.attributes.normal.array;
    const U = g.attributes.uv.array;
    const C = g.attributes.color.array;
    let o = 0;
    for (let b = 0; b <= NS; b++) {
      const s = (i + b / NS) * LEN;
      const x0 = cx(s);
      for (let a = 0; a <= NU; a++) {
        const u = us[a];
        const h = ground(u, s);
        const e = Math.max(3, Math.abs(u) * 0.02);
        const nx = (ground(u - e, s) - ground(u + e, s)) / (2 * e);
        const nz = (ground(u, s + e) - ground(u, s - e)) / (2 * e);
        const l = Math.hypot(nx, 1, nz);
        P[o * 3] = x0 + u;
        P[o * 3 + 1] = h;
        P[o * 3 + 2] = -s;
        N[o * 3] = nx / l;
        N[o * 3 + 1] = 1 / l;
        N[o * 3 + 2] = nz / l;
        U[o * 2] = (x0 + u) * UVT;
        U[o * 2 + 1] = -s * UVT;
        // March toward the sun across the ridge line.
        let lit = 1;
        for (let d = 24; d < 700; d *= 1.55) {
          const over = ground(u + sl.x * d, s - sl.z * d) - (h + sl.y * d + 4);
          if (over > 0) lit = Math.min(lit, 1 - over / (d * 0.08 + 3));
        }
        const v = 0.16 + 0.84 * clamp(lit, 0, 1);
        C[o * 3] = v * 1.05;
        C[o * 3 + 1] = v * 0.99;
        C[o * 3 + 2] = v * 0.95;
        o++;
      }
    }
    for (const k of ['position', 'normal', 'uv', 'color']) g.attributes[k].needsUpdate = true;
    strip(c.bed, i, [[-9.5, -4, -7.5, 1.4], [-7.5, 1.4, 7.5, 1.4], [7.5, 1.4, 9.5, -4]]);
    strip(c.track, i, [[-5, 1.4, -4.9, 2.7], [-4.9, 2.7, -4.1, 2.7], [-4.1, 2.7, -4, 1.4], [4, 1.4, 4.1, 2.7], [4.1, 2.7, 4.9, 2.7], [4.9, 2.7, 5, 1.4]]);
    strip(c.live, i, [[-0.9, 1.75, 0.9, 1.75], [-7.3, 1.6, -6.9, 1.6], [6.9, 1.6, 7.3, 1.6]]);
    c.posts.forEach((p, k) => {
      const s = (i + k / 3) * LEN;
      p.position.set(cx(s), 0, -s);
      p.rotation.y = path.dir(s).yaw;
    });
    c.arch.visible = ((i % 3) + 3) % 3 === 1 && i > 2;
    const s = (i + 0.5) * LEN;
    c.arch.position.set(cx(s), 0, -s);
    c.arch.rotation.y = path.dir(s).yaw;
  }

  const env = baseEnv(R, sky, group, {
    sunDir, earthDir, sun: 5.6, sunColor: 0xffe8c8, rim: 1.7, rimColor: 0x7ab6ff, rimDir: V(-0.5, 0.4, 0.8), hemi: 0.72, hemiSky: 0x7b9ad2, hemiGround: 0x7a5f48, exposure: 1.05, bloom: 0.52, shadowRange: 170,
    fog: [0x14110f, 0.00016], ibl: { ground: 0x968672, groundPower: 0.9, horizon: 0x16151a },
  });
  env.mode = 'corridor';
  env.path = path;
  env.trackY = 2.7;
  env.bounds = { u: 62, v0: -30, v1: 85, shape: 'box' };
  env.wall = { u: 130, v0: -FLY };
  env.groundAt = (u, s) => ground(u, s) - FLY;
  env.obstacles = (s0, s1) => {
    const o = [];
    for (let i = Math.floor(s0 / LEN) - 1; i <= Math.floor(s1 / LEN); i++) {
      if (((i % 3) + 3) % 3 !== 1 || i <= 2) continue;
      const s = (i + 0.5) * LEN;
      o.push({ s0: s - 4, s1: s + 4, u0: -20, u1: 20, v0: 46.5 - FLY, v1: 54 - FLY }, { s0: s - 4, s1: s + 4, u0: -30, u1: -24, v0: -FLY, v1: 48 - FLY }, { s0: s - 4, s1: s + 4, u0: 24, u1: 30, v0: -FLY, v1: 48 - FLY });
    }
    return o;
  };
  const up = env.update;
  env.update = (dt, t, s) => {
    up(dt);
    const i0 = Math.floor(s / LEN) - 1;
    let budget = chunks.some((c) => c.i === null) ? COUNT : 1;
    for (let i = i0; i < i0 + COUNT && budget > 0; i++) {
      if (chunks.some((c) => c.i === i)) continue;
      const free = chunks.find((c) => c.i === null || c.i < i0 || c.i >= i0 + COUNT);
      if (!free) break;
      fill(free, i);
      budget--;
    }
  };
  return env;
}

// ================================================================ 6 and 7: the Staff

const SHAFT_R = 62;

function shaftSegments(len, hot) {
  const wall = armour(hot ? 'shafthot' : 'shaft', {
    base: hot ? [112, 92, 84] : [104, 102, 108], seed: hot ? 91 : 81, rust: hot ? 0.4 : 0.18, lights: hot ? ['#ff6a2a', '#ff9a4a'] : ['#ffb45a', '#ffd9a0', '#ff9a4a'], hazard: true, bump: 4,
  });
  const inner = wall.clone();
  inner.side = THREE.BackSide;
  const mats = structMats({ wall, inner, conduit: glow(hot ? 0xff4a18 : 0xff9a30, 3.4), coil: glow(hot ? 0xff2a10 : 0x58c8ff, 3.2) });
  const out = [];
  for (let v = 0; v < 4; v++) {
    const k = new Kit();
    const z = -len / 2;
    k.add('inner', cylZ(SHAFT_R + 7, SHAFT_R + 7, len + 1, 24, true), xf(0, 0, z), [8, 1.6]);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.13;
      const x = Math.cos(a);
      const y = Math.sin(a);
      k.plate('wall', 5, i % 3 === 0 ? 17 : 8, len + 1, xf(x * (SHAFT_R + 4.6), y * (SHAFT_R + 4.6), z, 0, 0, a), 34);
      if (i % 3 === 1) k.add('conduit', cylZ(0.9, 0.9, len + 1, 10), xf(x * (SHAFT_R + 2), y * (SHAFT_R + 2), z));
      else if (i % 3 === 2) k.add('steel', cylZ(1.8, 1.8, len + 1, 12), xf(x * (SHAFT_R + 2.6), y * (SHAFT_R + 2.6), z));
    }
    // Rib ring
    k.add('hull', torus(SHAFT_R + 4, 5.4, 8, 24), xf(0, 0, -6), [22, 1.4]);
    k.add('hull', torus(SHAFT_R + 4, 3.0, 8, 24), xf(0, 0, -len * 0.55), [22, 1]);
    k.add('coil', torus(SHAFT_R - 1.6, 0.42, 6, 60), xf(0, 0, -6));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.52;
      k.plate('hull', 11, 13, 14, xf(Math.cos(a) * (SHAFT_R + 1), Math.sin(a) * (SHAFT_R + 1), -6, 0, 0, a), 14);
      k.add('amber', box(0.5, 6, 6), xf(Math.cos(a) * (SHAFT_R - 4.7), Math.sin(a) * (SHAFT_R - 4.7), -6, 0, 0, a));
    }
    if (v === 1) {
      k.plate('hull', 126, 8, 11, xf(0, 27, -40), 16);
      k.plate('hull', 126, 8, 11, xf(0, -27, -40), 16);
      for (const y of [27, -27]) for (const zz of [-34.2, -45.8]) k.add('hot', box(112, 0.8, 0.5), xf(0, y, zz));
    } else if (v === 2) {
      k.plate('hull', 9, 126, 11, xf(0, 0, -40), 16);
      for (const zz of [-34.2, -45.8]) k.add('hot', box(0.8, 112, 0.5), xf(0, 0, zz));
      k.add('hull', cylZ(11, 11, 14, 24), xf(0, 0, -40), [4, 1]);
      k.add('coil', torus(9, 0.6, 8, 40), xf(0, 0, -32.8));
    } else if (v === 3) {
      for (const s of [-1, 1]) {
        k.add('gun', cyl(9, 9, 5, 26), xf(s * (SHAFT_R - 1), 0, -42, 0, 0, Math.PI / 2));
        k.add('coil', cyl(7, 7, 5.4, 26), xf(s * (SHAFT_R - 1.2), 0, -42, 0, 0, Math.PI / 2));
        for (let i = 0; i < 6; i++) k.add('hull', box(6, 1.2, 15), xf(s * (SHAFT_R - 4.2), 0, -42, (i * Math.PI) / 6));
      }
    }
    out.push(markMerged(k.build({ ...mats, gun: glowless(0x1b1d22) })));
  }
  return out;
}

function shaftEnv(R, hot) {
  const LEN = 84;
  const group = new THREE.Group();
  const path = hot
    ? makePath((s) => 60 * Math.sin(s / 620) + 34 * Math.sin(s / 290 + 2), (s) => 0.17 * s + 26 * Math.sin(s / 520))
    : makePath((s) => 90 * Math.sin(s / 760) + 30 * Math.sin(s / 330 + 1), (s) => -0.05 * s + 34 * Math.sin(s / 640 + 1));
  const pat = hot ? [0, 1, 0, 2, 3, 0, 1, 2, 0, 3] : [0, 3, 0, 1, 0, 3, 2, 0];
  const pick = (i) => (i < 5 ? (i & 1 ? 3 : 0) : pat[((i % pat.length) + pat.length) % pat.length]);
  const pool = segmentPool(group, path, shaftSegments(LEN, hot), LEN, 17, pick);
  const beams = [];
  for (let i = 0; i < 9; i++) {
    const c = lightCone(118, 21, hot ? 0xff5a20 : i % 3 === 2 ? 0x7fcaff : 0xffb868, hot ? 0.5 : 0.62, 5);
    group.add(c);
    beams.push(c);
  }
  return { LEN, group, path, pool, beams, pick };
}

function shaftObstacles(pick, LEN) {
  return (s0, s1) => {
    const o = [];
    for (let i = Math.floor(s0 / LEN) - 1; i <= Math.floor(s1 / LEN); i++) {
      const s = i * LEN;
      if (pick(i) === 1) for (const y of [27, -27]) o.push({ s0: s + 34, s1: s + 46, u0: -70, u1: 70, v0: y - 4.5, v1: y + 4.5 });
      if (pick(i) === 2) o.push({ s0: s + 34, s1: s + 46, u0: -5, u1: 5, v0: -70, v1: 70 }, { s0: s + 33, s1: s + 47, u0: -10, u1: 10, v0: -10, v1: 10 });
    }
    return o;
  };
}

function placeBeams(beams, path, LEN, s, t) {
  const i0 = Math.floor(s / LEN);
  beams.forEach((c, k) => {
    const i = i0 + k;
    const a = i * 2.4;
    path.at(i * LEN + 44, Math.cos(a) * (SHAFT_R + 2), Math.sin(a) * (SHAFT_R + 2), c.position);
    c.rotation.set(Math.sin(t * 0.4 + i) * 0.16, 0, a - Math.PI / 2 + Math.sin(t * 0.3 + i) * 0.08);
  });
}

function envStaff(R) {
  const sunDir = V(0.25, 0.85, 0.45).normalize();
  const { LEN, group, path, pool, beams, pick } = shaftEnv(R, false);
  const sky = createSky({ sunDir });
  sky.group.visible = false;
  const env = baseEnv(R, sky, group, {
    sunDir, sun: 3.4, sunColor: 0xffd2a0, rim: 2.2, rimColor: 0x66b4ff, rimDir: V(-0.4, -0.2, -0.9), hemi: 1.5, hemiSky: 0xffc48a, hemiGround: 0x54648a, exposure: 1.15, bloom: 0.62, shadowRange: 120,
    fog: [0x2a1a12, 0.0013], ibl: { sky: 0x3a2418, horizon: 0x5a3820, ground: 0x24304a, groundPower: 1.4, sunPower: 8, strips: 2.4, stripColor: 0xffa040, earthPower: 0 },
  });
  env.mode = 'corridor';
  env.path = path;
  env.pool = pool;
  env.bounds = { r: SHAFT_R - 11, shape: 'round' };
  env.wall = { r: SHAFT_R + 2 };
  env.obstacles = shaftObstacles(pick, LEN);
  let chamber = null;
  const up = env.update;
  env.update = (dt, t, s) => {
    up(dt);
    if (env.mode === 'corridor' || s < pool.end + 500) pool.update(s);
    placeBeams(beams, path, LEN, s, t);
    if (chamber) chamber.tick(dt, t);
  };

  /** Ends the shaft ahead of the player and hangs the foundry chamber on it. */
  env.openChamber = (s) => {
    const i = Math.ceil((s + 820) / LEN);
    pool.end = i * LEN;
    const CR = 620;
    const g = new THREE.Group();
    const mouth = path.pos(pool.end);
    g.position.set(mouth.x, mouth.y, mouth.z - Math.sqrt(CR * CR - 80 * 80));
    const shell = armour('chamber', { base: [96, 92, 98], seed: 101, rust: 0.2, lights: ['#ffb45a', '#ffd9a0', '#ff9a4a', '#8ad4ff'], hazard: true, bump: 4 });
    const inner = shell.clone();
    inner.side = THREE.BackSide;
    const k = new Kit();
    k.add('inner', sphere(CR, 72, 48), null, [30, 16]);
    for (const [y, r] of [[0, 1], [230, 0.9], [-230, 0.9], [420, 0.66], [-420, 0.66]]) {
      const q = CR * r;
      k.add('hull', torus(q, 13, 8, 90), xf(0, y, 0, Math.PI / 2), [70, 3]);
      k.add('amber', torus(q - 13, 0.9, 6, 120), xf(0, y, 0, Math.PI / 2));
    }
    for (let a = 0; a < 16; a++) {
      const th = ((a + 0.5) / 16) * Math.PI * 2;
      if (Math.abs(Math.sin(th / 2 - Math.PI / 4)) < 0.05) continue;
      k.add('hull', torus(CR - 5, 9, 6, 44, Math.PI * 0.86), xf(0, 0, 0, 0, th, -Math.PI * 0.43), [40, 2]);
    }
    for (const s2 of [-1, 1]) {
      k.add('hull', cyl(46, 92, 190, 26), xf(0, s2 * 480, 0, s2 > 0 ? Math.PI : 0), [12, 6]);
      k.add('coil', torus(46, 2.2, 8, 60), xf(0, s2 * 386, 0, Math.PI / 2));
    }
    g.add(markMerged(k.build(structMats({ inner, coil: glow(0xff8a2a, 4) }), { cast: false })));
    const column = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 780, 30, 1, true), plasma(0xff7a20, 0xfff0c0, 3, 2.4));
    column.userData.own = true;
    g.add(column);
    const shafts = [];
    for (let j = 0; j < 14; j++) {
      const a = (j / 14) * Math.PI * 2;
      const y = j % 2 ? 330 : -330;
      const c = lightCone(560, 62, j % 3 ? 0xffa850 : 0x6fc4ff, 0.34, 8);
      c.position.set(Math.cos(a) * 480, y, Math.sin(a) * 480);
      c.up.set(0, 1, 0);
      c.quaternion.setFromUnitVectors(V(0, -1, 0), V(-Math.cos(a) * 480, -y, -Math.sin(a) * 480).normalize());
      g.add(c);
      shafts.push(c);
    }
    group.add(g);
    chamber = {
      center: g.position, radius: CR, column, entry: pool.end,
      tick(dt, t) { column.rotation.y += dt * 0.6; const w = 1 + Math.sin(t * 5) * 0.06; column.scale.set(w, 1, w); },
    };
    env.chamber = chamber;
    return chamber;
  };
  return env;
}

function finaleSet(R, sunDir) {
  const g = new THREE.Group();
  const mouthR = 150;
  const fn = (x, z) => {
    const r = Math.hypot(x, z);
    let h = (fbm(x / 1100, z / 1100, 5, 203) - 0.5) * 240 + (fbm(x / 160, z / 160, 4, 212) - 0.5) * 26;
    h += (craterField(x, z, 430, 0.6, 0.32, 241) + craterField(x, z, 140, 0.55, 0.3, 257)) * smoothstep(260, 620, r);
    h *= smoothstep(150, 700, r);
    h += crater(r, mouthR, 90) * 1.0 - smoothstep(mouthR * 0.95, mouthR * 0.55, r) * 420;
    h += ridged(x / 1500, z / 1500, 5, 221) ** 1.5 * 900 * smoothstep(1500, 4500, r);
    return h;
  };
  const T = buildTerrain(fn, { sun: sunDir, N: 240, tint: [1.04, 1, 0.95], shade: 0.14 });
  g.add(T.mesh);
  const k = new Kit();
  k.add('hull', torus(mouthR * 0.9, 16, 8, 60), xf(0, 8, 0, Math.PI / 2), [40, 3]);
  k.add('hot', torus(mouthR * 0.82, 2, 6, 90), xf(0, 16, 0, Math.PI / 2));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    k.plate('hull', 40, 30, 26, xf(Math.cos(a) * mouthR * 0.98, 14, Math.sin(a) * mouthR * 0.98, 0, -a), 20);
  }
  g.add(markMerged(k.build(structMats())));
  const beam = lightCone(700, 260, 0xff7a30, 0.9, 110);
  beam.rotation.x = Math.PI;
  beam.position.y = -60;
  g.add(beam);
  return g;
}

function envEscape(R) {
  const sunDir = V(-0.55, 0.5, 0.45).normalize();
  const earthDir = V(0.25, 0.42, -0.9).normalize();
  const { LEN, group, path, pool, beams, pick } = shaftEnv(R, true);
  const sky = createSky({ sunDir, earth: { dir: earthDir, dist: 17000, radius: 4200, face: 1.0, sun: V(-0.85, 0.3, 0.5) }, domeSpin: 5 });
  sky.group.visible = false;
  const inside = {
    sunDir, earthDir, sun: 3.6, sunColor: 0xffa060, rim: 2.2, rimColor: 0xff5a30, rimDir: V(0.2, -0.3, 1), hemi: 1.6, hemiSky: 0xff9a5a, hemiGround: 0x8a2a14, exposure: 1.12, bloom: 0.62, shadowRange: 120,
    fog: [0x3a1409, 0.0016], ibl: { sky: 0x5a2410, horizon: 0x7a3012, ground: 0x5a1a0c, groundPower: 1.6, sunPower: 8, strips: 2.6, stripColor: 0xff5a20, earthPower: 0 },
  };
  const env = baseEnv(R, sky, group, inside);
  const finale = finaleSet(R, sunDir);
  finale.visible = false;
  R.scene.add(finale);
  env.mode = 'corridor';
  env.path = path;
  env.pool = pool;
  env.bounds = { r: SHAFT_R - 11, shape: 'round' };
  env.wall = { r: SHAFT_R + 2 };
  env.obstacles = shaftObstacles(pick, LEN);
  let out = false;
  const up = env.update;
  env.update = (dt, t, s) => {
    up(dt);
    if (out) return;
    pool.update(s);
    placeBeams(beams, path, LEN, s, t);
  };
  /** Cut from the burning shaft to the sunlit surface above it. */
  env.breakout = () => {
    out = true;
    group.visible = false;
    finale.visible = true;
    sky.group.visible = true;
    R.scene.fog = new THREE.FogExp2(0x0c0e14, 0.00005);
    const L = { sunDir, earthDir, sun: 4.6, sunColor: 0xfff1dc, rim: 0.7, rimColor: 0xffb080, rimDir: V(0.1, -1, 0.1), hemi: 0.4, hemiSky: 0x7396cf, hemiGround: 0x8a6a50, exposure: 1, bloom: 0.55, shadowRange: 170 };
    R.setEnvironment({ sunDir, earthDir, ground: 0x9a9084, groundPower: 0.9 });
    R.setLights(L);
  };
  const dis = env.dispose;
  env.dispose = () => {
    dis();
    R.scene.remove(finale);
    disposeTree(finale);
  };
  return env;
}

// ================================================================ Title

export function createTitleEnv(R) {
  const sunDir = V(0.72, 0.38, 0.42).normalize();
  const earthDir = V(-0.1, -0.16, -1).normalize();
  const sky = createSky({ sunDir, earth: { dir: earthDir, dist: 17000, radius: 8200, face: 0.15, sun: V(0.86, 0.42, 0.22) } });
  const group = new THREE.Group();
  const env = baseEnv(R, sky, group, {
    sunDir, earthDir, sun: 4.8, sunColor: 0xfff0da, rim: 2.6, rimColor: 0x5aa8ff, rimDir: V(-0.6, -0.25, -0.75), hemi: 0.8, hemiSky: 0x9fc0ee, hemiGround: 0x3a62a8, exposure: 1.05, bloom: 0.55, shadowRange: 40,
    ibl: { ground: 0x2a5aa8, groundPower: 1.0, earthPower: 3.4 },
  });
  env.mode = 'free';
  return env;
}

const BUILDERS = [envCislunar, envSchrodinger, envTrench, envKesselgrube, envStabzug, envStaff, envEscape];
export const createEnvironment = (index, R) => BUILDERS[index](R);
