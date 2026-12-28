// Ground emplacements, shield emitters and the foundry core.
import * as THREE from 'three';
import { Kit, xf, box, cyl, cylZ, sphere, torus, loft } from '../engine/geo.js';
import { armour, GLSL_NOISE } from '../engine/textures.js';
import { glow, flameTime } from './aircraft.js';

const mats = new Map();
const shared = (k, f) => {
  if (!mats.has(k)) mats.set(k, f());
  return mats.get(k);
};
const std = (color, roughness, metalness, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

const base = () => ({
  hull: armour('fort', { base: [104, 100, 98], seed: 12, rust: 0.22, hazard: true }),
  dark: shared('dark', () => std(0x1a1c20, 0.55, 0.7)),
  steel: shared('steel', () => std(0x9aa3ab, 0.32, 0.92)),
  gun: shared('gun', () => std(0x25282d, 0.35, 0.88)),
  red: shared('red', () => std(0x8c1a26, 0.45, 0.45)),
  hot: glow(0xff3a3a, 4.5),
  amber: glow(0xffa030, 4),
});

const protos = new Map();
function proto(key, build) {
  if (!protos.has(key)) protos.set(key, build());
  const p = protos.get(key);
  return { root: p.g.clone(true), meta: p.meta };
}

/** Quad 88 flak tower. The 'head' node yaws toward the target. */
export function flakTower() {
  return proto('tower', () => {
    const g = new THREE.Group();
    const k = new Kit();
    k.add('hull', cyl(7.2, 9.5, 5, 8), xf(0, 0, 0, 0, Math.PI / 8), [6, 1]);
    k.add('hull', cyl(4.2, 5.8, 13, 8), xf(0, 8, 0, 0, Math.PI / 8), [4, 2]);
    k.add('hull', cyl(6.6, 4.4, 2.6, 8), xf(0, 15.4, 0, 0, Math.PI / 8), [4, 0.5]);
    k.add('dark', cyl(6.9, 6.9, 0.7, 8), xf(0, 17, 0, 0, Math.PI / 8));
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      k.plate('hull', 1.6, 15, 3.4, xf(Math.sin(a) * 6.2, 6.2, Math.cos(a) * 6.2, -0.2 * Math.cos(a), a, 0.0), 8);
      k.add('amber', box(1.4, 0.5, 0.2), xf(Math.sin(a - Math.PI / 4) * 5.0, 11.6, Math.cos(a - Math.PI / 4) * 5.0, 0, a - Math.PI / 4));
    }
    k.add('hot', torus(6.95, 0.14, 6, 40), xf(0, 17.4, 0, Math.PI / 2));
    g.add(...k.build(base()).children);
    const h = new Kit();
    h.add('hull', loft([{ z: -4.2, w: 2.4, h: 1.4, n: 4 }, { z: -1.5, w: 3.6, h: 2.2, y: 0.3, n: 4 }, { z: 2.6, w: 3.4, h: 2.2, y: 0.3, n: 4 }, { z: 4.4, w: 2.2, h: 1.4, n: 4 }], { radial: 28, smooth: 2 }), xf(0, 2.2, 0), [2, 2]);
    h.add('red', box(4.2, 0.24, 3.4), xf(0, 4.68, 0.8));
    for (const x of [-2.5, -0.95, 0.95, 2.5]) {
      h.add('gun', cylZ(0.24, 0.4, 9.4, 14), xf(x, 4.1, -7.2, 0.28));
      h.add('steel', cylZ(0.44, 0.44, 1.3, 14), xf(x, 5.36, -11.5, 0.28));
    }
    h.add('hot', box(5.4, 0.3, 0.2), xf(0, 2.7, -4.18));
    h.add('steel', cyl(0.08, 0.12, 3.6, 6), xf(2.4, 6.2, 2.4));
    const head = h.build(base());
    head.name = 'head';
    head.position.y = 17;
    g.add(head);
    return { g, meta: { radius: 13, hitY: 14, muzzles: [[2.5, 23, 0], [-2.5, 23, 0]] } };
  });
}

/** Wall-mounted twin casemate for the trench and the Staff. */
export function wallGun() {
  return proto('wallgun', () => {
    const g = new THREE.Group();
    const k = new Kit();
    k.add('hull', cyl(4.6, 5.8, 2.6, 10), xf(0, -2.2, 0), [4, 0.5]);
    k.add('hot', torus(4.8, 0.13, 6, 36), xf(0, -0.8, 0, Math.PI / 2));
    g.add(...k.build(base()).children);
    const h = new Kit();
    h.add('hull', loft([{ z: -3.6, w: 2.0, h: 1.3, n: 4 }, { z: -1.4, w: 3.2, h: 2.1, n: 4 }, { z: 2.4, w: 3.0, h: 2.0, n: 4 }, { z: 3.8, w: 1.8, h: 1.2, n: 4 }], { radial: 26, smooth: 2 }), xf(0, 1.2, 0), [2, 2]);
    for (const x of [-1.3, 1.3]) {
      h.add('gun', cylZ(0.3, 0.46, 7, 14), xf(x, 1.4, -6.2));
      h.add('steel', cylZ(0.56, 0.56, 1.2, 14), xf(x, 1.4, -9.4));
    }
    h.add('hot', box(3.6, 0.34, 0.2), xf(0, 2.5, -2.9));
    const head = h.build(base());
    head.name = 'head';
    g.add(head);
    return { g, meta: { radius: 9, hitY: 1, muzzles: [[1.3, 1.4, -9], [-1.3, 1.4, -9]] } };
  });
}

/** Diamond pylon: a floating dual-lance battery. */
export function diamond() {
  return proto('diamond', () => {
    const g = new THREE.Group();
    const k = new Kit();
    const oct = new THREE.OctahedronGeometry(5.4, 0);
    k.add('hull', oct, xf(0, 0, 0, 0, 0.4, 0, 1, 1.5, 1), [2, 2]);
    for (const s of [-1, 1]) {
      k.add('hull', new THREE.OctahedronGeometry(2.4, 0), xf(0, s * 10.6, 0, 0, 0.4, 0, 1, 1.3, 1), [1, 1]);
      k.add('gun', cylZ(0.34, 0.5, 8, 14), xf(0, s * 10.6, -4));
      k.add('steel', cyl(0.5, 0.5, 6, 10), xf(0, s * 7.6, 0));
      k.add('hot', torus(2.0, 0.18, 8, 30), xf(0, s * 10.6, 0, Math.PI / 2));
    }
    k.add('hot', torus(6.4, 0.24, 8, 44), xf(0, 0, 0, Math.PI / 2));
    k.add('gun', torus(6.4, 0.5, 8, 44), xf(0, 0.7, 0, Math.PI / 2));
    k.add('gun', torus(6.4, 0.5, 8, 44), xf(0, -0.7, 0, Math.PI / 2));
    k.add('hot', sphere(1.3, 18, 12), xf(0, 0, -4.4));
    g.add(...k.build(base()).children);
    return { g, meta: { radius: 10, hitY: 0, muzzles: [[0, 10.6, -8], [0, -10.6, -8]] } };
  });
}

/** Shield emitter / drone: a gimballed eye. */
export function orb(color = 0xff4fa0) {
  return proto(`orb${color}`, () => {
    const g = new THREE.Group();
    const k = new Kit();
    k.add('gun', sphere(2.3, 26, 18));
    k.add('eye', sphere(1.25, 22, 16), xf(0, 0, -1.5));
    k.add('hull', torus(3.2, 0.42, 10, 38), xf(0, 0, 0), [6, 1]);
    k.add('eye', torus(3.2, 0.14, 8, 38), xf(0, 0, -0.4));
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      k.add('hull', loft([{ z: -2.4, w: 0.1, h: 0.1 }, { z: 0, w: 0.5, h: 0.9 }, { z: 2.6, w: 0.1, h: 0.2 }], { radial: 10 }), xf(Math.sin(a) * 4.1, Math.cos(a) * 4.1, 0, 0, 0, -a));
    }
    g.add(...k.build({ ...base(), eye: glow(color, 5) }).children);
    return { g, meta: { radius: 5, hitY: 0, muzzles: [[0, 0, -3]] } };
  });
}

/** Tumbling wreckage for the collapse. */
export function debris(variant = 0) {
  return proto(`debris${variant}`, () => {
    const g = new THREE.Group();
    const k = new Kit();
    if (variant % 2) {
      k.plate('hull', 17, 1.4, 11, null, 14);
      k.plate('dark', 14, 0.8, 3, xf(0, 1.2, 0));
      for (const x of [-6, 0, 6]) k.plate('hull', 1, 2.6, 10.6, xf(x, -1.4, 0), 8);
      k.add('amber', box(0.3, 0.4, 10.6), xf(8.6, 0, 0));
      k.add('hot', box(16, 0.3, 0.3), xf(0, 0, -5.6));
    } else {
      k.add('hull', new THREE.IcosahedronGeometry(6.5, 0), xf(0, 0, 0, 0.4, 0.3, 0, 1.2, 0.7, 1), [2, 2]);
      for (let i = 0; i < 5; i++) k.add('steel', cyl(0.25, 0.25, 15, 6), xf(Math.sin(i) * 3, 0, Math.cos(i) * 3, i * 0.6, 0, i));
      k.add('hot', new THREE.IcosahedronGeometry(6.0, 0), xf(0, 0, 0, 0.5, 0.36, 0.08, 1.18, 0.72, 1));
    }
    g.add(...k.build(base()).children);
    return { g, meta: { radius: 9, hitY: 0, muzzles: [] } };
  });
}

/** Animated plasma shader used by the core and its containment column. */
export function plasma(color = 0xff7a20, hot = 0xfff0c0, scale = 1.4, power = 3.4) {
  return new THREE.ShaderMaterial({
    uniforms: { t: flameTime, a: { value: new THREE.Color(color) }, b: { value: new THREE.Color(hot) }, s: { value: scale }, p: { value: power } },
    vertexShader: 'varying vec3 vP, vN, vV; void main(){ vP = normalize(position); vec4 q = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-q.xyz); gl_Position = projectionMatrix*q; }',
    fragmentShader: `varying vec3 vP, vN, vV; uniform float t, s, p; uniform vec3 a, b; ${GLSL_NOISE}
      void main(){ vec3 q = vP*3.*s; float n = fbm3(q + vec3(0., t*.35, t*.2), 5); float m = fbm3(q*2.2 - vec3(t*.5, 0., t*.3) + n*2.4, 4);
        float veins = pow(1. - abs(m*2. - 1.), 5.); float f = pow(1. - max(dot(normalize(vN), normalize(vV)), 0.), 2.);
        vec3 c = mix(a*.55, b, smoothstep(.35,.75,n)*.55 + veins*.8); c *= p*(.45 + veins*1.1 + n*.4); c += a*f*p*1.3;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** The Staff's foundry core: a plasma heart in a bell of armour petals and gyroscopic rings. */
export function foundryCore() {
  const g = new THREE.Group();
  const M = base();
  const heart = new THREE.Mesh(sphere(26, 64, 44), plasma(0xff6a1a, 0xfff0c8));
  heart.name = 'heart';
  g.add(heart);
  const rings = [];
  for (const [r, t] of [[42, 2.4], [52, 1.9], [62, 1.6]]) {
    const k = new Kit();
    k.add('hull', torus(r, t, 14, 90), null, [18, 1.2]);
    k.add('hot', torus(r - t * 0.96, 0.42, 6, 90));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      k.plate('hull', t * 3.1, t * 2.2, t * 3.4, xf(Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0, a), 8);
    }
    const ring = k.build(M);
    rings.push(ring);
    g.add(ring);
  }
  // Bell petals that open when the emitters fall
  const petals = [];
  for (let i = 0; i < 6; i++) {
    const k = new Kit();
    const shell = new THREE.SphereGeometry(31, 14, 18, -0.42, 0.84, 0.5, 2.1);
    k.add('hull', shell, null, [2.4, 4]);
    k.add('dark', new THREE.SphereGeometry(30.2, 14, 18, -0.42, 0.84, 0.5, 2.1).scale(-1, 1, 1));
    k.plate('hull', 2.2, 44, 2.6, xf(-31.4, 0, 0), 10);
    k.add('amber', box(0.5, 30, 0.6), xf(-32.8, 0, 0));
    const petal = k.build({ ...M, hull: shared('petal', () => { const m = M.hull.clone(); m.side = THREE.DoubleSide; return m; }) });
    const pivot = new THREE.Group();
    pivot.rotation.y = (i / 6) * Math.PI * 2;
    pivot.add(petal);
    petals.push(petal);
    g.add(pivot);
  }
  return { root: g, heart, rings, petals, meta: { radius: 34, hitY: 0, muzzles: [[0, 0, -36], [0, 0, 36]] } };
}
