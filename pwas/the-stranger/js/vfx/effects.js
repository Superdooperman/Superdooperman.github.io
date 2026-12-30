// Particles and passing things: dust, gun smoke, flashes, tracers, splinters, tumbleweeds, vultures and the hanging haze.
import * as THREE from 'three';
import { mulberry } from '../engine/noise.js';
import { tube } from '../engine/geo.js';
import { M } from '../models/materials.js';

const MAX = 420;

export function createEffects(R) {
  const { scene } = R;
  // --- billboards: one instanced quad pool for everything soft
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const a0 = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); // xyz size
  const a1 = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); // rgb alpha
  const a2 = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); // rot kind seed stretch
  g.setAttribute('a0', a0);
  g.setAttribute('a1', a1);
  g.setAttribute('a2', a2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 a0, a1, a2; varying vec2 vU; varying vec4 vC; varying vec2 vK;
      void main(){ vU = position.xy; vC = a1; vK = a2.yz; float c = cos(a2.x), s = sin(a2.x); vec4 mv = viewMatrix * vec4(a0.xyz, 1.); vec2 q = position.xy * a0.w; q.y *= a2.w; mv.xy += vec2(q.x * c - q.y * s, q.x * s + q.y * c); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vU; varying vec4 vC; varying vec2 vK;
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ float r = length(vU); if (r > 1.) discard; float a; vec3 c = vC.rgb; float add = 0.;
        if (vK.x < .5) { float f = n(vU * 2.2 + vK.y * 40.) * .6 + n(vU * 5. + vK.y * 91.) * .4; a = smoothstep(1., .1, r + (f - .5) * .9) * smoothstep(1., .7, r); c *= .75 + f * .5; }
        else if (vK.x < 1.5) { float an = atan(vU.y, vU.x); float sp = .35 + .65 * pow(abs(sin(an * 2.5 + vK.y * 9.)), 3.) * n(vec2(an * 2., vK.y * 9.)); a = smoothstep(sp, 0., r) ; add = 1.; }
        else { a = smoothstep(1., .0, r); a *= a; add = 1.; }
        a *= vC.a; gl_FragColor = vec4(c * a, a * (1. - add)); }`,
  });
  const cloud = new THREE.Mesh(g, mat);
  cloud.frustumCulled = false;
  cloud.renderOrder = 8;
  scene.add(cloud);
  const list = [];
  const tmp = new THREE.Vector3();

  function puff(o) {
    if (list.length >= MAX) list.shift();
    list.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 0.1, s1: 0.4, r: 1, g: 1, b: 1, a: 0.5, life: 1, t: 0, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.8, kind: 0, seed: Math.random(), drag: 1.5, grav: 0, st: 1, fadeIn: 0.08, ...o });
  }

  // --- splinters and chips
  const chips = [];
  const chipMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.03, 0), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 90);
  chipMesh.frustumCulled = false;
  chipMesh.castShadow = false;
  chipMesh.count = 0;
  scene.add(chipMesh);
  const o3 = new THREE.Object3D();

  // --- tracers
  const tracers = [];
  const tg = new THREE.CylinderGeometry(0.006, 0.006, 1, 5, 1, true).rotateX(Math.PI / 2);
  const tm = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.1, 1.0), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const tPool = Array.from({ length: 12 }, () => { const m = new THREE.Mesh(tg, tm); m.visible = false; scene.add(m); return m; });

  // --- floating motes that ride with the camera
  const MOTES = 260;
  const mp = new Float32Array(MOTES * 3);
  const rnd = mulberry(5);
  for (let i = 0; i < mp.length; i++) mp[i] = rnd();
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  const mu = { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uPx: { value: 1 }, uSun: { value: R.lightDir }, uK: { value: 1 } };
  const motes = new THREE.Points(mg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: mu,
    vertexShader: `uniform float uT, uPx; uniform vec3 uC, uSun; varying float vA; void main(){ vec3 b = vec3(18., 7., 18.); vec3 p = position * b + vec3(uT * .55 + sin(uT * .3 + position.y * 20.) * .3, sin(uT * .4 + position.x * 30.) * .25, uT * .22);
      p = mod(p - uC, b) - b * .5 + uC; vec4 mv = viewMatrix * vec4(p, 1.); float d = -mv.z; vec3 v = normalize(p - cameraPosition); float s = pow(max(dot(v, uSun), 0.), 5.); vA = (.10 + s * .9) * smoothstep(.3, 1.6, d) * smoothstep(10., 5., d); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uPx * (.7 + position.z) * 9. / d, 1., 6.); }`,
    fragmentShader: 'varying float vA; uniform float uK; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .78, .5) * vA * uK * smoothstep(1., .2, r), 1.); }',
  }));
  motes.frustumCulled = false;
  motes.renderOrder = 9;
  scene.add(motes);

  // --- tumbleweeds
  let weedGeo = null;
  const weeds = [];
  function weedGeometry() {
    if (weedGeo) return weedGeo;
    const r = mulberry(17);
    const parts = [];
    for (let i = 0; i < 34; i++) {
      const pts = [];
      const v = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
      const d = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
      for (let k = 0; k < 6; k++) { pts.push(v.clone().multiplyScalar(0.16 + 0.18 * Math.min(1, k / 2) + r() * 0.05)); v.addScaledVector(d, 0.42).normalize(); d.add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.7)).normalize(); }
      parts.push(tube(pts, (t) => 0.0055 * (1 - t * 0.7), { radial: 4, seg: 10, tile: 0.4 }));
    }
    let n = 0;
    let m = 0;
    for (const p of parts) { n += p.attributes.position.count; m += p.index.count; }
    const G = new THREE.BufferGeometry();
    const P = new Float32Array(n * 3);
    const N = new Float32Array(n * 3);
    const U = new Float32Array(n * 2);
    const C = new Float32Array(n * 3).fill(0.75);
    const I = new Uint32Array(m);
    let v = 0;
    let q = 0;
    for (const p of parts) { P.set(p.attributes.position.array, v * 3); N.set(p.attributes.normal.array, v * 3); U.set(p.attributes.uv.array, v * 2); for (let i = 0; i < p.index.count; i++) I[q++] = p.index.array[i] + v; v += p.attributes.position.count; }
    G.setAttribute('position', new THREE.BufferAttribute(P, 3));
    G.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    G.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    G.setAttribute('color', new THREE.BufferAttribute(C, 3));
    G.setIndex(new THREE.BufferAttribute(I, 1));
    return (weedGeo = G);
  }

  // --- vultures
  const birds = [];
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.22, 0, 0, -0.16, 0.75, 0.05, -0.10, 0.75, 0.05, 0.20, 1.5, 0, -0.18, 1.45, 0, 0.05], 3));
  wing.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4, 3, 4, 5]);
  wing.computeVertexNormals();
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x1a120c, side: THREE.DoubleSide });

  // --- cigarillo smoke: a thin ribbon of puffs
  let smokeT = 0;
  const wv = new THREE.Vector3(0.9, 0, 0.35);

  const fx = {
    wind: wv, puff, motes, moteK: mu.uK,
    clear() {
      list.length = 0;
      chips.length = 0;
      for (const w of weeds) w.m.removeFromParent();
      for (const b of birds) b.g.removeFromParent();
      weeds.length = birds.length = 0;
      for (const t of tPool) t.visible = false;
      tracers.length = 0;
    },
    dust(p, k = 1, n = 5, spread = 0.3) {
      for (let i = 0; i < n; i++) puff({ x: p.x + (Math.random() - 0.5) * spread, y: p.y + 0.05 + Math.random() * 0.1, z: p.z + (Math.random() - 0.5) * spread, vx: wv.x * 0.4 + (Math.random() - 0.5) * 1.1 * k, vy: 0.25 + Math.random() * 0.6 * k, vz: wv.z * 0.4 + (Math.random() - 0.5) * 1.1 * k, s0: 0.10 * k, s1: (0.5 + Math.random() * 0.5) * k, r: 0.80, g: 0.60, b: 0.40, a: 0.26, life: 0.9 + Math.random() * 0.9 });
    },
    muzzle(p, d, big = 1) {
      R.flash(p, 0xffa24a, 26 * big, 0.10);
      puff({ x: p.x + d.x * 0.06, y: p.y + d.y * 0.06, z: p.z + d.z * 0.06, s0: 0.17 * big, s1: 0.28 * big, r: 9, g: 5.2, b: 1.9, a: 1, life: 0.055, kind: 1, fadeIn: 0 });
      puff({ x: p.x + d.x * 0.12, y: p.y + d.y * 0.12, z: p.z + d.z * 0.12, s0: 0.12 * big, s1: 0.22 * big, r: 5, g: 2.4, b: 0.7, a: 0.9, life: 0.07, kind: 2, fadeIn: 0 });
      for (let i = 0; i < 9; i++) { const v = 1.2 + Math.random() * 3.6; puff({ x: p.x, y: p.y, z: p.z, vx: d.x * v + (Math.random() - 0.5) * 0.7 + wv.x * 0.3, vy: d.y * v + Math.random() * 0.5, vz: d.z * v + (Math.random() - 0.5) * 0.7, s0: 0.05, s1: 0.34 + Math.random() * 0.4 * big, r: 0.86, g: 0.80, b: 0.72, a: 0.34, life: 0.9 + Math.random() * 1.3, drag: 3.4 }); }
    },
    tracer(a, b) {
      const m = tPool.find((x) => !x.visible);
      if (!m) return;
      const L = a.distanceTo(b);
      m.visible = true;
      m.userData = { a: a.clone(), d: b.clone().sub(a).normalize(), L, t: 0 };
      tracers.push(m);
    },
    impact(p, n, kind = 'dirt') {
      const c = kind === 'wood' ? [0.62, 0.46, 0.30] : kind === 'metal' ? [0.9, 0.8, 0.6] : [0.80, 0.64, 0.46];
      for (let i = 0; i < 6; i++) puff({ x: p.x, y: p.y, z: p.z, vx: n.x * (0.8 + Math.random() * 1.8) + (Math.random() - 0.5), vy: n.y * 1.5 + Math.random() * 1.1, vz: n.z * (0.8 + Math.random() * 1.8) + (Math.random() - 0.5), s0: 0.04, s1: 0.26 + Math.random() * 0.25, r: c[0], g: c[1], b: c[2], a: 0.42, life: 0.45 + Math.random() * 0.6, drag: 3 });
      if (kind === 'metal') for (let i = 0; i < 5; i++) puff({ x: p.x, y: p.y, z: p.z, vx: n.x * 3 + (Math.random() - 0.5) * 5, vy: Math.random() * 4, vz: n.z * 3 + (Math.random() - 0.5) * 5, s0: 0.02, s1: 0.006, r: 7, g: 4, b: 1.4, a: 1, life: 0.25 + Math.random() * 0.2, kind: 2, grav: -9, drag: 0.5, fadeIn: 0 });
      fx.chips(p, n, kind === 'wood' ? 0x9a744c : 0xb09068, kind === 'wood' ? 7 : 4);
    },
    chips(p, n, color, count = 6, power = 1) {
      for (let i = 0; i < count; i++) {
        if (chips.length >= 90) chips.shift();
        chips.push({ p: new THREE.Vector3().copy(p), v: new THREE.Vector3(n.x * 2 + (Math.random() - 0.5) * 3, 1 + Math.random() * 2.6, n.z * 2 + (Math.random() - 0.5) * 3).multiplyScalar(power), r: Math.random() * 6, s: 0.5 + Math.random() * 1.3 * power, t: 0, c: new THREE.Color(color) });
      }
    },
    hit(p, d) {
      for (let i = 0; i < 7; i++) puff({ x: p.x, y: p.y, z: p.z, vx: d.x * (0.6 + Math.random() * 1.8) + (Math.random() - 0.5) * 0.8, vy: Math.random() * 0.9, vz: d.z * (0.6 + Math.random() * 1.8) + (Math.random() - 0.5) * 0.8, s0: 0.03, s1: 0.16 + Math.random() * 0.14, r: 0.30, g: 0.045, b: 0.03, a: 0.55, life: 0.30 + Math.random() * 0.25, grav: -2.5, drag: 3 });
      for (let i = 0; i < 4; i++) puff({ x: p.x, y: p.y, z: p.z, vx: (Math.random() - 0.5) * 1.6, vy: 0.4 + Math.random(), vz: (Math.random() - 0.5) * 1.6, s0: 0.06, s1: 0.38, r: 0.78, g: 0.62, b: 0.45, a: 0.24, life: 0.8, drag: 3 });
    },
    explode(p) {
      R.flash(p, 0xff8a30, 320, 0.55);
      puff({ x: p.x, y: p.y + 0.6, z: p.z, s0: 0.6, s1: 2.6, r: 7, g: 3.4, b: 0.9, a: 0.9, life: 0.16, kind: 2, fadeIn: 0 });
      for (let i = 0; i < 22; i++) { const a = Math.random() * 6.28; const v = 1 + Math.random() * 5; puff({ x: p.x, y: p.y + 0.5, z: p.z, vx: Math.cos(a) * v, vy: 1 + Math.random() * 5, vz: Math.sin(a) * v, s0: 0.3, s1: 1.0 + Math.random(), r: 3.4, g: 1.25, b: 0.28, a: 0.75, life: 0.3 + Math.random() * 0.45, drag: 3, fadeIn: 0 }); }
      for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28; const v = 0.6 + Math.random() * 3; puff({ x: p.x, y: p.y + 0.5, z: p.z, vx: Math.cos(a) * v + wv.x * 0.6, vy: 1.4 + Math.random() * 3, vz: Math.sin(a) * v, s0: 0.5, s1: 1.8 + Math.random() * 1.6, r: 0.13, g: 0.10, b: 0.08, a: 0.55, life: 1.6 + Math.random() * 2.2, drag: 2 }); }
      fx.dust(p, 2.4, 14, 2);
      fx.chips({ x: p.x, y: p.y + 0.5, z: p.z }, { x: 0, y: 1, z: 0 }, 0x6a3a22, 26, 2.2);
    },
    cigar(tip, dt, k = 1) {
      smokeT += dt;
      if (smokeT < 0.075) return;
      smokeT = 0;
      tip.getWorldPosition(tmp);
      puff({ x: tmp.x, y: tmp.y + 0.004, z: tmp.z, vx: wv.x * 0.05 + (Math.random() - 0.5) * 0.02, vy: 0.105 + Math.random() * 0.03, vz: wv.z * 0.05 + (Math.random() - 0.5) * 0.02, s0: 0.0042, s1: 0.05 + Math.random() * 0.03, r: 0.80, g: 0.78, b: 0.76, a: 0.182 * k, life: 1.7 + Math.random() * 0.8, drag: 0.25, fadeIn: 0.05, vr: 0.5 });
    },
    exhale(p, d) {
      for (let i = 0; i < 12; i++) puff({ x: p.x, y: p.y, z: p.z, vx: d.x * (0.4 + Math.random() * 0.5) + (Math.random() - 0.5) * 0.1, vy: 0.02 + Math.random() * 0.12, vz: d.z * (0.4 + Math.random() * 0.5) + (Math.random() - 0.5) * 0.1, s0: 0.015, s1: 0.22 + Math.random() * 0.12, r: 0.82, g: 0.80, b: 0.77, a: 0.1, life: 1.5 + Math.random(), drag: 1.8 });
    },
    haze(p, r = 6) {
      puff({ x: p.x + (Math.random() - 0.5) * r * 2, y: p.y + 0.3 + Math.random() * 0.8, z: p.z + (Math.random() - 0.5) * r * 2, vx: wv.x * 1.6, vy: 0.05, vz: wv.z * 1.6, s0: 1.2, s1: 3.2, r: 0.85, g: 0.64, b: 0.42, a: 0.075, life: 5, drag: 0, fadeIn: 0.35, vr: 0.1 });
    },
    tumbleweed(x, z, ground, range = 60) {
      const m = new THREE.Mesh(weedGeometry(), M.bark());
      const s = 0.8 + Math.random() * 0.7;
      m.scale.setScalar(s);
      m.castShadow = true;
      m.position.set(x, 1, z);
      scene.add(m);
      weeds.push({ m, x0: x, z0: z, s, ground, range, y: 0, vy: 0, sp: 1.4 + Math.random() * 1.6, ph: Math.random() * 9 });
    },
    birds(x, y, z, n = 4, r = 20) {
      for (let i = 0; i < n; i++) {
        const b = new THREE.Group();
        const L = new THREE.Mesh(wing, birdMat);
        const Rr = new THREE.Mesh(wing, birdMat);
        Rr.scale.x = -1;
        const body = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.95, 6).rotateX(Math.PI / 2), birdMat);
        b.add(L, Rr, body);
        scene.add(b);
        birds.push({ g: b, L, R: Rr, x, y: y + i * 2.5, z, r: r * (0.6 + i * 0.22), a: i * 1.9, sp: 0.16 + 0.03 * i });
      }
    },
    update(dt, t) {
      const n = Math.min(list.length, MAX);
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.t += dt;
        if (p.t >= p.life) { list.splice(i, 1); continue; }
        const k = Math.exp(-p.drag * dt);
        p.vx *= k; p.vy = p.vy * k + p.grav * dt; p.vz *= k;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.rot += p.vr * dt;
      }
      // far to near so soft edges stack properly
      const cp = R.camera.position;
      for (const p of list) p.d = (p.x - cp.x) ** 2 + (p.y - cp.y) ** 2 + (p.z - cp.z) ** 2;
      list.sort((a, b) => b.d - a.d);
      const c = Math.min(list.length, MAX);
      for (let i = 0; i < c; i++) {
        const p = list[i];
        const u = p.t / p.life;
        const e = 1 - (1 - u) ** 2.2;
        a0.array.set([p.x, p.y, p.z, p.s0 + (p.s1 - p.s0) * e], i * 4);
        const fade = Math.min(1, p.fadeIn ? u / p.fadeIn : 1) * (1 - u) ** (p.kind ? 0.6 : 1.3);
        a1.array.set([p.r, p.g, p.b, p.a * fade], i * 4);
        a2.array.set([p.rot, p.kind, p.seed, p.st], i * 4);
      }
      g.instanceCount = c;
      a0.needsUpdate = a1.needsUpdate = a2.needsUpdate = true;
      void n;
      for (let i = chips.length - 1; i >= 0; i--) {
        const q = chips[i];
        q.t += dt;
        q.v.y -= 9.8 * dt;
        q.p.addScaledVector(q.v, dt);
        if (q.p.y < 0.02) { q.p.y = 0.02; q.v.multiplyScalar(0.35); q.v.y *= -0.6; }
        if (q.t > 2.2) chips.splice(i, 1);
      }
      chipMesh.count = chips.length;
      chips.forEach((q, i) => { o3.position.copy(q.p); o3.rotation.set(q.r + q.t * 9 * Math.min(1, q.v.length()), q.r * 2, q.t * 4); o3.scale.set(q.s * 0.5, q.s, q.s * 0.8); o3.updateMatrix(); chipMesh.setMatrixAt(i, o3.matrix); chipMesh.setColorAt(i, q.c); });
      if (chips.length) { chipMesh.instanceMatrix.needsUpdate = true; chipMesh.instanceColor.needsUpdate = true; }
      for (let i = tracers.length - 1; i >= 0; i--) {
        const m = tracers[i];
        const u = m.userData;
        u.t += dt * 210;
        const L = Math.min(7, u.L);
        if (u.t - L > u.L) { m.visible = false; tracers.splice(i, 1); continue; }
        const c0 = Math.max(0, u.t - L);
        const c1 = Math.min(u.L, u.t);
        m.position.copy(u.a).addScaledVector(u.d, (c0 + c1) / 2);
        m.lookAt(tmp.copy(m.position).add(u.d));
        m.scale.set(1, 1, Math.max(0.01, c1 - c0));
      }
      for (const w of weeds) {
        const gust = 0.6 + 0.8 * Math.max(0, Math.sin(t * 0.5 + w.ph));
        w.m.position.x += w.sp * gust * dt;
        w.m.position.z += w.sp * 0.38 * gust * dt;
        if (w.m.position.x > w.x0 + w.range) { w.m.position.x = w.x0 - w.range; w.m.position.z = w.z0; }
        const gy = w.ground(w.m.position.x, w.m.position.z) + 0.34 * w.s;
        w.vy -= 9 * dt;
        w.y += w.vy * dt;
        if (w.y < 0) { w.y = 0; w.vy = (0.8 + Math.random() * 1.6) * gust; }
        w.m.position.y = gy + w.y;
        w.m.rotation.z -= (w.sp * gust * dt) / (0.36 * w.s);
        w.m.rotation.x += w.sp * 0.3 * dt;
      }
      for (const b of birds) {
        b.a += b.sp * dt;
        b.g.position.set(b.x + Math.cos(b.a) * b.r, b.y + Math.sin(b.a * 2.3) * 1.5, b.z + Math.sin(b.a) * b.r);
        b.g.rotation.set(0, -b.a, 0);
        b.g.rotation.z = 0.28;
        const f = Math.max(0, Math.sin(t * 0.6 + b.r)) * Math.sin(t * 7 + b.r) * 0.45 + 0.12;
        b.L.rotation.z = f;
        b.R.rotation.z = -f;
      }
      mu.uT.value = t;
      mu.uC.value.copy(cp);
      mu.uPx.value = R.height / 720;
    },
  };
  return fx;
}
