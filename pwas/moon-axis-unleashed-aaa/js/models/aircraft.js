// WW2-lineage aircraft and the Stabzug, built from lofted bodies and airfoil surfaces.
// Units are metres. Every airframe points its nose down -Z.
import * as THREE from 'three';
import { Kit, xf, box, cyl, cylZ, sphere, torus, loft, wing } from '../engine/geo.js';
import { aircraftSkin, armour, propDisc, glowSprite, starBar, axisMark, crescent, onFlanks, onFin } from '../engine/textures.js';

export const flameTime = { value: 0 };

// ---------------------------------------------------------------- Shared materials

const mats = new Map();
const shared = (k, f) => {
  if (!mats.has(k)) mats.set(k, f());
  return mats.get(k);
};
const std = (color, roughness, metalness, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

const dark = () => shared('dark', () => std(0x17191d, 0.55, 0.75));
const steel = () => shared('steel', () => std(0x9aa3ab, 0.3, 0.95));
const gun = () => shared('gun', () => std(0x24272c, 0.32, 0.9));
const rubber = () => shared('rubber', () => std(0x0b0c0e, 0.9, 0.05));
const frame = (c) => shared(`frame${c}`, () => std(c, 0.45, 0.4));
const glass = (tint = 0x0d2233) => shared(`glass${tint}`, () => new THREE.MeshPhysicalMaterial({
  color: tint, roughness: 0.035, metalness: 0.1, transparent: true, opacity: 0.6, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 3.2, side: THREE.DoubleSide, depthWrite: false,
}));
export const glow = (c, k = 3) => shared(`glow${c}:${k}`, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }));

const flameMat = (c, k = 3) => shared(`flame${c}:${k}`, () => new THREE.ShaderMaterial({
  uniforms: { col: { value: new THREE.Color(c).multiplyScalar(k) }, t: flameTime },
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
  vertexShader: `varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 p = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix*p; }`,
  fragmentShader: `varying vec2 vUv; varying vec3 vN, vV; uniform vec3 col; uniform float t;
    void main(){ float v = vUv.y; float flick = .82 + .18*sin(t*61. + v*19.)*sin(t*37.+v*7.);
      float shock = .75 + .45*pow(abs(sin(v*15. - t*9.)), 6.); float f = pow(abs(dot(normalize(vN), vV)), 1.4);
      float a = pow(v, 1.9)*f*flick*shock; vec3 c = mix(col, vec3(length(col)*.75), pow(v, 7.)*.8);
      gl_FragColor = vec4(c*a, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));

// ---------------------------------------------------------------- Assembly helpers

function sprite(color, size, k = 2) {
  const s = new THREE.Sprite(shared(`spr${color}:${k}`, () => new THREE.SpriteMaterial({
    map: glowSprite(), color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  })));
  s.scale.setScalar(size);
  return s;
}

function addProp(group, x, y, z, r, mat) {
  const m = new THREE.Mesh(shared(`disc${r}`, () => new THREE.CircleGeometry(r, 40)), mat);
  m.position.set(x, y, z);
  m.name = 'prop';
  m.renderOrder = 3;
  group.add(m);
}

/** Nozzle flame: a hot inner cone in a wider, softer one. */
function addFlame(group, x, y, z, r, len, color, k = 3) {
  for (const [rr, ll, kk] of [[r, len, k], [r * 0.55, len * 0.62, k * 1.7]]) {
    const geo = shared(`fl${rr}:${ll}`, () => cylZ(rr, rr * 0.08, ll, 18, true).translate(0, 0, ll / 2));
    const m = new THREE.Mesh(geo, flameMat(color, kk));
    m.position.set(x, y, z);
    m.name = 'flame';
    m.renderOrder = 4;
    group.add(m);
  }
}

function addNav(group, x, y, z, port = 0xff2418, star = 0x18ff5a) {
  for (const [sx, c] of [[-1, port], [1, star]]) {
    const b = new THREE.Mesh(shared('navgeo', () => sphere(0.09, 10, 8)), glow(c, 6));
    b.position.set(sx * x, y, z);
    const s = sprite(c, 0.8, 1.5);
    s.position.copy(b.position);
    s.name = 'nav';
    group.add(b, s);
  }
}

/** Radial engine face: crankcase, two rows of finned cylinders, pushrods. */
function radialEngine(kit, y, z, r) {
  kit.add('dark', cylZ(r * 0.98, r * 0.98, 0.1, 30), xf(0, y, z + 0.55));
  kit.add('steel', cylZ(r * 0.2, r * 0.3, 0.5, 18), xf(0, y, z + 0.1));
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + row * 0.35;
      const cx = Math.cos(a) * r * 0.58;
      const cy = Math.sin(a) * r * 0.58;
      for (let f = 0; f < 4; f++) kit.add(f % 2 ? 'gun' : 'dark', cyl(r * 0.145, r * 0.145, r * 0.06, 10), xf(cx * (0.75 + f * 0.15), y + cy * (0.75 + f * 0.15), z + 0.22 + row * 0.2, 0, 0, a - Math.PI / 2));
      if (!row) kit.add('steel', cyl(0.018, 0.018, r * 0.6, 5), xf(cx * 0.8, y + cy * 0.8, z + 0.05, 0, 0, a - Math.PI / 2));
    }
  }
}

/** Open cowling with a rolled lip. */
function cowling(kit, key, y, z, r, len, ry = r, share = 0.16) {
  kit.add(key, loft([
    { z: z + 0.42, w: r * 0.8, h: ry * 0.8, y, hard: true },
    { z: z + 0.02, w: r * 0.78, h: ry * 0.78, y },
    { z: z - 0.05, w: r * 0.84, h: ry * 0.84, y },
    { z: z + 0.06, w: r * 0.93, h: ry * 0.93, y },
    { z: z + 0.35, w: r, h: ry, y },
    { z: z + len * 0.7, w: r * 1.02, h: ry * 1.02, y },
    { z: z + len, w: r * 0.97, h: ry * 0.97, y },
  ], { radial: 36, capNose: false, capTail: false }), null, [share, 1]);
}

function canopyFrames(kit, key, list) {
  for (const [z, y, w, h, tilt = 0] of list) {
    const g = torus(1, 0.045, 6, 20, Math.PI);
    kit.add(key, g, xf(0, y, z, tilt, 0, 0, w, h, 1));
  }
}

function pilot(kit, y, z, helmet = 'helmet') {
  kit.add('dark', box(0.62, 0.75, 0.14), xf(0, y - 0.05, z + 0.34, -0.12));
  kit.add('cloth', loft([{ z: -0.22, w: 0.08, h: 0.12 }, { z: 0, w: 0.3, h: 0.27, y: -0.03 }, { z: 0.24, w: 0.24, h: 0.24 }], { radial: 14 }), xf(0, y - 0.2, z + 0.02));
  kit.add(helmet, sphere(0.19, 18, 14), xf(0, y + 0.2, z));
  kit.add('visor', sphere(0.15, 14, 10), xf(0, y + 0.19, z - 0.085, 0, 0, 0, 1, 0.62, 0.9));
}

function finish(kit, mat, meta) {
  const g = kit.build({
    dark: dark(), steel: steel(), gun: gun(), rubber: rubber(),
    cloth: shared('cloth', () => std(0x2a2f33, 0.9, 0)),
    visor: shared('visor', () => std(0x0a0f18, 0.08, 0.7)),
    helmet: shared('hcat', () => std(0x12335c, 0.25, 0.2)),
    helmetRed: shared('hred', () => std(0xa3141d, 0.25, 0.2)),
    ...mat,
  });
  for (const c of g.children) if (c.material.transparent) c.renderOrder = 2;
  g.userData.meta = meta;
  return g;
}

// ---------------------------------------------------------------- F6F-V Voidcat

function voidcat() {
  const chevron = (g, s) => {
    g.fillStyle = '#5fd6ff';
    g.beginPath();
    g.moveTo(-s, -s * 0.7);
    g.lineTo(0, s * 0.25);
    g.lineTo(s, -s * 0.7);
    g.lineTo(s, -s * 0.12);
    g.lineTo(0, s * 0.85);
    g.lineTo(-s, -s * 0.12);
    g.fill();
  };
  const skin = aircraftSkin('voidcat', {
    seed: 47, res: 1, top: '#24528a', side: '#3a78ab', belly: '#b9c7cf', fin: '#28588f', rough: 0.36, metal: 0.42, cowl: 0.2, env: 1.35,
    bands: [{ x0: 0.755, x1: 0.785, color: '#e9edf0' }],
    guns: [0.37, 0.42, 0.47],
    wingBands: [{ x0: 0.9, x1: 0.93, color: '#5fd6ff' }],
    finBands: [{ x0: 0.8, x1: 0.9, color: '#5fd6ff' }],
    paint(p) {
      onFlanks(p, 0.64, 0.62, (g) => starBar(g, 0, 0, 74), -20);
      onFlanks(p, 0.86, 0.62, (g) => {
        g.fillStyle = '#eef2f4';
        g.font = '800 italic 96px "Barlow Condensed", sans-serif';
        g.textAlign = 'center';
        g.fillText('07', 0, 30);
      }, -10);
      onFlanks(p, 0.33, 0.62, (g) => {
        g.fillStyle = '#eef2f4';
        g.font = '800 italic 50px "Barlow Condensed", sans-serif';
        g.textAlign = 'center';
        g.fillText('VOIDCAT', 0, 0);
        g.fillStyle = '#5fd6ff';
        for (let i = 0; i < 6; i++) g.fillRect(-88 + i * 30, 12, 20, 13);
      }, -52);
      // Cat mouth on the cowl, after the VF-27 Hellcats.
      onFlanks(p, 0.105, 0.62, (g, nose) => {
        g.scale(nose, 1);
        g.fillStyle = '#0a0d14';
        g.beginPath();
        g.moveTo(150, 34);
        g.quadraticCurveTo(20, 128, -130, 4);
        g.quadraticCurveTo(-20, 44, 150, -26);
        g.fill();
        g.fillStyle = '#c4141c';
        g.beginPath();
        g.moveTo(148, 24);
        g.quadraticCurveTo(20, 108, -108, 10);
        g.quadraticCurveTo(-10, 44, 148, -16);
        g.fill();
        g.fillStyle = '#f7f5ee';
        for (let i = 0; i < 9; i++) {
          const t = i / 9;
          const x = 140 - t * 220;
          const yt = -14 + t * 44;
          g.beginPath();
          g.moveTo(x, yt);
          g.lineTo(x - 22, yt + 6);
          g.lineTo(x - 12, yt + 30 * (1 - t * 0.5));
          g.fill();
          const yb = 34 + Math.sin(t * 2.6) * 34 - t * 8;
          g.beginPath();
          g.moveTo(x - 4, yb);
          g.lineTo(x - 24, yb);
          g.lineTo(x - 15, yb - 26 * (1 - t * 0.5));
          g.fill();
        }
        g.fillStyle = '#f4d23a';
        g.beginPath();
        g.ellipse(52, -84, 40, 21, -0.28, 0, 7);
        g.fill();
        g.fillStyle = '#07090d';
        g.beginPath();
        g.ellipse(58, -84, 9, 20, 0, 0, 7);
        g.fill();
        g.lineWidth = 7;
        g.strokeStyle = '#07090d';
        g.beginPath();
        g.moveTo(2, -98);
        g.quadraticCurveTo(50, -124, 100, -96);
        g.stroke();
      });
    },
    paintWing(p, W, H) {
      starBar(p.a, W * 0.66, H * 0.2, 88, 0);
      starBar(p.a, W * 0.66, H * 0.72, 88, 0);
    },
    paintFin(p) {
      onFin(p, 0.42, 0.58, (g) => chevron(g, 150));
    },
  });
  const k = new Kit();
  cowling(k, 'fus', 0, -4.9, 1.04, 1.7, 1.08);
  radialEngine(k, 0, -4.86, 0.86);
  k.add('fus', loft([
    { z: -3.35, w: 0.9, h: 0.96 }, { z: -2.9, w: 0.98, h: 1.03, y: 0.02 }, { z: -1.9, w: 0.9, h: 1.08, y: 0.03, n: 2.1 }, { z: -0.4, w: 0.86, h: 1.13, y: 0.02, n: 2.2 },
    { z: 1.4, w: 0.76, h: 1.02, y: 0.06, n: 2.1 }, { z: 3.0, w: 0.52, h: 0.78, y: 0.14 }, { z: 4.4, w: 0.3, h: 0.52, y: 0.24 }, { z: 5.4, w: 0.12, h: 0.24, y: 0.34 }, { z: 5.75, w: 0.03, h: 0.06, y: 0.38 },
  ], { radial: 36, smooth: 5 }), null, [0.85, 1, 0.15]);
  k.add('dark', cylZ(1.0, 0.95, 0.5, 36, true), xf(0, 0, -3.15));
  // Cowl flaps
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    k.add('plain', box(0.36, 0.035, 0.42), xf(Math.sin(a) * 1.07, Math.cos(a) * 1.09, -3.08, -0.16 * Math.cos(a), 0.16 * Math.sin(a), -a));
  }
  // Spinner hub and blade roots
  k.add('steel', loft([{ z: -5.72, w: 0.02, h: 0.02 }, { z: -5.6, w: 0.13, h: 0.13 }, { z: -5.3, w: 0.2, h: 0.2 }, { z: -4.95, w: 0.22, h: 0.22 }], { radial: 18 }));
  for (let i = 0; i < 3; i++) k.add('dark', box(0.2, 0.9, 0.07), xf(Math.sin((i * 2 * Math.PI) / 3) * 0.42, Math.cos((i * 2 * Math.PI) / 3) * 0.42, -5.25, 0, 0.35, (-i * 2 * Math.PI) / 3));
  // Gull centre section into an elliptical outer panel
  const w = wing([
    { x: 0.45, y: -0.5, z: -2.15, c: 3.45, t: 0.15 }, { x: 1.3, y: -0.62, z: -2.1, c: 3.3, t: 0.145 }, { x: 2.15, y: -0.64, z: -2.0, c: 3.12, t: 0.14 },
    { x: 3.4, y: -0.42, z: -1.82, c: 2.8, t: 0.13 }, { x: 4.8, y: -0.16, z: -1.52, c: 2.3, t: 0.115 }, { x: 5.8, y: 0.03, z: -1.18, c: 1.72, t: 0.1 }, { x: 6.35, y: 0.13, z: -0.86, c: 1.22, t: 0.09 },
  ], { smooth: 4 });
  k.pair('wing', w);
  k.pair('plain', loft([{ z: -2.6, w: 0.05, h: 0.05 }, { z: -1.7, w: 0.42, h: 0.34 }, { z: 0.2, w: 0.38, h: 0.32 }, { z: 1.7, w: 0.05, h: 0.05 }], { radial: 16 }), xf(0.72, -0.5, 0));
  for (const x of [2.55, 2.88, 3.21]) {
    k.pair('gun', cylZ(0.045, 0.06, 0.95, 10), xf(x, -0.57 + (x - 2.5) * 0.19, -2.2));
    k.pair('steel', cylZ(0.07, 0.07, 0.16, 10), xf(x, -0.57 + (x - 2.5) * 0.19, -2.62));
  }
  k.pair('dark', cylZ(0.02, 0.02, 0.9, 6), xf(5.4, -0.05, -1.85));
  // Tail
  k.pair('plain', wing([{ x: 0.1, y: 0.42, z: 3.75, c: 1.65, t: 0.1 }, { x: 1.4, y: 0.44, z: 3.98, c: 1.3, t: 0.09 }, { x: 2.5, y: 0.46, z: 4.3, c: 0.84, t: 0.08 }]));
  k.add('fin', wing([{ x: 0, y: 0.45, z: 3.1, c: 2.5, t: 0.09 }, { x: 0, y: 1.1, z: 3.72, c: 1.95, t: 0.09 }, { x: 0, y: 1.9, z: 4.15, c: 1.42, t: 0.085 }, { x: 0, y: 2.35, z: 4.42, c: 1.02, t: 0.08 }]));
  // Bubble canopy
  k.add('glass', loft([{ z: -1.55, w: 0.1, h: 0.05, y: 0.98 }, { z: -1.1, w: 0.4, h: 0.44, y: 0.98 }, { z: -0.35, w: 0.5, h: 0.72, y: 0.98 }, { z: 0.6, w: 0.48, h: 0.68, y: 0.98 }, { z: 1.5, w: 0.33, h: 0.42, y: 0.98 }, { z: 2.3, w: 0.05, h: 0.05, y: 0.98 }], { radial: 28, smooth: 5 }));
  canopyFrames(k, 'frame', [[-1.02, 1.0, 0.43, 0.5, 0.35], [-0.32, 1.0, 0.505, 0.73], [0.62, 1.0, 0.485, 0.69], [1.4, 1.0, 0.36, 0.46]]);
  k.pair('frame', box(0.05, 0.07, 3.1), xf(0.46, 1.02, 0.2));
  pilot(k, 1.18, 0.05);
  k.add('dark', box(0.7, 0.2, 0.5), xf(0, 1.02, -0.85, 0.3));
  // Mast, pitot, tailhook, exhaust stacks
  k.add('dark', cyl(0.018, 0.035, 0.85, 6), xf(0, 1.75, 2.35, -0.15));
  k.add('steel', cylZ(0.04, 0.05, 1.5, 8), xf(0, -0.32, 5.1, -0.14));
  k.add('steel', torus(0.12, 0.035, 6, 12, 4), xf(0, -0.47, 5.85, 0, Math.PI / 2));
  for (let i = 0; i < 5; i++) k.pair('gun', cylZ(0.06, 0.07, 0.34, 8), xf(1.0, -0.5 + i * 0.16, -2.72, 0, 0.12));
  // Lunar booster pods and glowing vents
  k.pair('plain', loft([{ z: 0.4, w: 0.06, h: 0.06 }, { z: 1.1, w: 0.36, h: 0.36 }, { z: 2.3, w: 0.42, h: 0.42 }, { z: 3.35, w: 0.36, h: 0.36 }], { radial: 22, capTail: false }), xf(0.92, 0.02, 0));
  k.pair('steel', cylZ(0.36, 0.42, 0.45, 22, true), xf(0.92, 0.02, 3.5));
  k.pair('dark', cylZ(0.33, 0.33, 0.05, 22), xf(0.92, 0.02, 3.3));
  k.pair('vent', torus(0.3, 0.045, 8, 26), xf(0.92, 0.02, 3.68));
  k.pair('vent', cylZ(0.2, 0.2, 0.04, 18), xf(0.92, 0.02, 3.36));
  for (let i = 0; i < 4; i++) k.pair('vent', box(0.02, 0.07, 0.3), xf(1.325 - i * 0.004, 0.02, 1.35 + i * 0.42));
  const g = finish(k, { ...skin, glass: glass(), frame: frame(0x234f7d), vent: glow(0x58d4ff, 5) }, {
    radius: 5.2, muzzles: [[2.88, -0.5, -2.8], [-2.88, -0.5, -2.8]], tips: [[-6.55, 0.17, -0.3], [6.55, 0.17, -0.3]], tail: [0, 0.2, 5.6],
    boosters: [[-0.92, 0.02, 3.8], [0.92, 0.02, 3.8]],
  });
  addProp(g, 0, 0, -5.28, 2.0, propDisc('#cfd6dc', 3, '#f0bd2e'));
  for (const x of [-0.92, 0.92]) addFlame(g, x, 0.02, 3.62, 0.33, 4.4, 0x49c8ff, 2.6);
  addNav(g, 6.55, 0.17, -0.35);
  return g;
}

// ---------------------------------------------------------------- P-38 Starfork

function starfork() {
  const skin = aircraftSkin('starfork', {
    seed: 38, top: '#5d7f93', side: '#86a3b2', belly: '#cfd8dc', fin: '#5d7f93', rough: 0.3, metal: 0.6, env: 1.4,
    bands: [{ x0: 0.7, x1: 0.73, color: '#59e0ff' }], guns: [], wingBands: [{ x0: 0.88, x1: 0.92, color: '#59e0ff' }], finBands: [{ x0: 0.72, x1: 0.95, color: '#59e0ff' }],
    paint(p) { onFlanks(p, 0.62, 0.62, (g) => starBar(g, 0, 0, 60)); },
    paintWing(p, W, H) {
      starBar(p.a, W * 0.72, H * 0.21, 84);
      starBar(p.a, W * 0.72, H * 0.73, 84);
    },
    paintFin(p) {
      onFin(p, 0.38, 0.5, (g) => {
        g.strokeStyle = '#eaf6fb';
        g.lineWidth = 26;
        g.beginPath();
        for (const x of [-60, 0, 60]) {
          g.moveTo(x, -130);
          g.lineTo(x, -20);
        }
        g.moveTo(-60, -20);
        g.lineTo(60, -20);
        g.moveTo(0, -20);
        g.lineTo(0, 150);
        g.stroke();
      });
    },
  });
  const k = new Kit();
  // Central nacelle
  k.add('fus', loft([{ z: -4.2, w: 0.04, h: 0.04, y: 0.02 }, { z: -3.6, w: 0.34, h: 0.36, y: 0.05 }, { z: -2.2, w: 0.55, h: 0.66, y: 0.1 }, { z: -0.4, w: 0.58, h: 0.74, y: 0.12 }, { z: 1.2, w: 0.42, h: 0.5, y: 0.15 }, { z: 2.5, w: 0.05, h: 0.08, y: 0.2 }], { radial: 28, smooth: 5 }));
  k.add('glass', loft([{ z: -2.0, w: 0.06, h: 0.04, y: 0.6 }, { z: -1.4, w: 0.4, h: 0.5, y: 0.62 }, { z: -0.4, w: 0.45, h: 0.68, y: 0.62 }, { z: 0.6, w: 0.38, h: 0.5, y: 0.62 }, { z: 1.5, w: 0.05, h: 0.05, y: 0.62 }], { radial: 24, smooth: 5 }));
  canopyFrames(k, 'frame', [[-1.35, 0.64, 0.42, 0.52, 0.3], [-0.5, 0.64, 0.455, 0.69], [0.5, 0.64, 0.4, 0.54]]);
  pilot(k, 0.76, -0.25);
  for (const [x, y] of [[0.14, 0.12], [-0.14, 0.12], [0.2, -0.08], [-0.2, -0.08]]) k.add('gun', cylZ(0.04, 0.05, 0.9, 8), xf(x, y, -4.1));
  // Booms
  const boom = loft([{ z: -4.0, w: 0.3, h: 0.32, y: 0 }, { z: -3.5, w: 0.46, h: 0.52, y: -0.04 }, { z: -2.0, w: 0.5, h: 0.64, y: -0.08 }, { z: 0.0, w: 0.46, h: 0.56, y: 0 }, { z: 2.4, w: 0.3, h: 0.36, y: 0.08 }, { z: 5.6, w: 0.17, h: 0.24, y: 0.16 }, { z: 6.6, w: 0.05, h: 0.08, y: 0.18 }], { radial: 26, smooth: 5 });
  k.pair('fus', boom, xf(2.45, 0, 0));
  k.pair('steel', loft([{ z: -4.75, w: 0.02, h: 0.02 }, { z: -4.45, w: 0.2, h: 0.2 }, { z: -4.0, w: 0.3, h: 0.32 }], { radial: 18 }), xf(2.45, 0, 0));
  k.pair('dark', loft([{ z: -3.3, w: 0.3, h: 0.24, n: 3 }, { z: -2.4, w: 0.34, h: 0.28, n: 3 }, { z: -1.6, w: 0.1, h: 0.08 }], { radial: 16 }), xf(2.45, -0.52, 0));
  k.pair('gun', cyl(0.24, 0.28, 0.2, 18), xf(2.45, 0.56, -0.3));
  for (const s of [-0.42, 0.42]) k.pair('plain', loft([{ z: 1.0, w: 0.05, h: 0.1 }, { z: 1.5, w: 0.18, h: 0.26 }, { z: 2.6, w: 0.15, h: 0.24 }, { z: 3.2, w: 0.03, h: 0.06 }], { radial: 12 }), xf(2.45 + s, 0.05, 0));
  // Wing: centre section plus outer panels
  k.pair('wing', wing([{ x: 0.3, y: 0.02, z: -1.55, c: 2.6, t: 0.15 }, { x: 2.4, y: 0.06, z: -1.45, c: 2.45, t: 0.14 }, { x: 5.0, y: 0.36, z: -1.0, c: 1.75, t: 0.12 }, { x: 7.6, y: 0.68, z: -0.45, c: 1.0, t: 0.1 }], { smooth: 4 }));
  k.pair('plain', wing([{ x: 0, y: 0.3, z: 5.0, c: 1.15, t: 0.1 }, { x: 1.4, y: 0.3, z: 5.0, c: 1.15, t: 0.1 }, { x: 3.3, y: 0.3, z: 5.15, c: 0.95, t: 0.1 }]));
  const fin = wing([{ x: 0, y: -0.1, z: 4.75, c: 1.6, t: 0.09 }, { x: 0, y: 0.75, z: 4.9, c: 1.4, t: 0.09 }, { x: 0, y: 1.45, z: 5.2, c: 0.95, t: 0.08 }]);
  k.pair('fin', fin, xf(2.45, 0.2, 0));
  k.pair('plain', wing([{ x: 0, y: 0, z: 5.0, c: 1.2, t: 0.09 }, { x: 0, y: 0.55, z: 5.3, c: 0.8, t: 0.08 }]), xf(2.45, 0.05, 0, 0, 0, Math.PI));
  k.pair('vent', torus(0.18, 0.03, 8, 20), xf(2.45, 0.62, 0.1, 0.4));
  const g = finish(k, { ...skin, glass: glass(), frame: frame(0x4f7185), vent: glow(0x58d4ff, 4) }, {
    radius: 6, muzzles: [[0.1, 0, -4.6]], tips: [[-7.8, 0.72, 0], [7.8, 0.72, 0]], tail: [0, 0.2, 5.5], boosters: [[-2.45, 0.1, 6.5], [2.45, 0.1, 6.5]],
  });
  for (const x of [-2.45, 2.45]) {
    addProp(g, x, 0, -4.35, 1.75, propDisc('#cfd6dc', 3, '#f0bd2e'));
    addFlame(g, x, 0.18, 6.5, 0.2, 2.8, 0x49c8ff, 2.4);
  }
  addNav(g, 7.85, 0.72, -0.1);
  return g;
}

// ---------------------------------------------------------------- Nachtschwalbe

function nachtschwalbe() {
  const skin = aircraftSkin('nacht', {
    seed: 109, top: '#3a1d28', side: '#6b2a34', belly: '#9a8a86', fin: '#a3202a', rough: 0.4, metal: 0.45,
    mottle: ['#24131b', '#7c3a40', '#2c1a22'], guns: [0.25],
    bands: [{ x0: 0.08, x1: 0.1, color: '#d8c9a8' }, { x0: 0.7, x1: 0.74, color: '#c9a53a' }], wingBands: [{ x0: 0.86, x1: 0.99, color: '#b81e28' }],
    paint(p) { onFlanks(p, 0.56, 0.6, (g) => axisMark(g, 0, 0, 58)); },
    paintWing(p, W, H) {
      axisMark(p.a, W * 0.6, H * 0.2, 74);
      axisMark(p.a, W * 0.6, H * 0.72, 74);
    },
    paintFin(p) { onFin(p, 0.45, 0.55, (g) => crescent(g, 0, 0, 150, '#f2e9dc')); },
  });
  const k = new Kit();
  k.add('fus', loft([{ z: -4.7, w: 0.33, h: 0.35, y: 0 }, { z: -4.2, w: 0.43, h: 0.46 }, { z: -2.4, w: 0.52, h: 0.62, y: 0.02 }, { z: 0, w: 0.52, h: 0.7, y: 0.04 }, { z: 2.4, w: 0.42, h: 0.56, y: 0.08 }, { z: 4.4, w: 0.34, h: 0.36, y: 0.12 }], { radial: 28, smooth: 5, capNose: false, capTail: false }));
  k.add('steel', torus(0.33, 0.04, 8, 26), xf(0, 0, -4.7));
  k.add('gun', loft([{ z: -5.35, w: 0.01, h: 0.01 }, { z: -4.7, w: 0.16, h: 0.16 }, { z: -4.2, w: 0.22, h: 0.22 }], { radial: 18 }));
  k.add('dark', cylZ(0.36, 0.36, 0.05, 24), xf(0, 0, -4.2));
  // 36-degree swept wing with bat-scalloped trailing vanes
  k.pair('wing', wing([{ x: 0.35, y: -0.1, z: -1.9, c: 2.9, t: 0.11 }, { x: 1.8, y: 0.0, z: -0.85, c: 2.15, t: 0.1 }, { x: 3.6, y: 0.14, z: 0.55, c: 1.55, t: 0.09 }, { x: 5.1, y: 0.28, z: 1.85, c: 0.85, t: 0.08 }], { smooth: 4 }));
  for (const [x, z] of [[1.9, 1.15], [3.1, 1.75], [4.2, 2.3]]) k.pair('plain', wing([{ x: 0, y: 0, z: 0, c: 0.75, t: 0.07 }, { x: 0, y: 0.42, z: 0.45, c: 0.35, t: 0.06 }], { smooth: 1 }), xf(x, 0.08 + x * 0.04, z - 0.75));
  k.pair('plain', wing([{ x: 0.1, y: 0.4, z: 3.0, c: 1.25, t: 0.08 }, { x: 1.9, y: 0.55, z: 4.2, c: 0.65, t: 0.07 }]));
  k.add('fin', wing([{ x: 0, y: 0.45, z: 2.2, c: 2.0, t: 0.08 }, { x: 0, y: 1.3, z: 3.35, c: 1.4, t: 0.08 }, { x: 0, y: 2.1, z: 4.3, c: 0.8, t: 0.07 }]));
  k.add('glass', loft([{ z: -2.2, w: 0.05, h: 0.04, y: 0.55 }, { z: -1.5, w: 0.32, h: 0.38, y: 0.55 }, { z: -0.6, w: 0.36, h: 0.48, y: 0.57 }, { z: 0.4, w: 0.26, h: 0.3, y: 0.6 }, { z: 1.3, w: 0.04, h: 0.04, y: 0.64 }], { radial: 22, smooth: 4 }));
  canopyFrames(k, 'frame', [[-1.45, 0.56, 0.335, 0.4, 0.3], [-0.6, 0.58, 0.365, 0.49], [0.35, 0.6, 0.28, 0.33]]);
  pilot(k, 0.62, -0.6, 'helmetRed');
  for (const [x, y] of [[0.24, 0.32], [0.34, 0.12]]) k.pair('gun', cylZ(0.04, 0.05, 1.1, 8), xf(x, y, -4.5));
  k.pair('gun', cylZ(0.05, 0.07, 1.4, 8), xf(1.55, -0.12, -1.6));
  k.add('steel', cylZ(0.33, 0.27, 0.5, 24, true), xf(0, 0.12, 4.6));
  k.add('vent', torus(0.24, 0.05, 8, 22), xf(0, 0.12, 4.82));
  const g = finish(k, { ...skin, glass: glass(0x2a0d12), frame: frame(0x2c1a22), vent: glow(0xff4a2a, 5) }, {
    radius: 5, muzzles: [[0.3, 0.1, -5.2], [-0.3, 0.1, -5.2]], tips: [[-5.4, 0.3, 2.4], [5.4, 0.3, 2.4]], tail: [0, 0.12, 5], boosters: [[0, 0.12, 5]],
  });
  addFlame(g, 0, 0.12, 4.75, 0.27, 3.6, 0xff5a24, 2.6);
  addNav(g, 5.35, 0.3, 2.3, 0xff2418, 0xff2418);
  return g;
}

// ---------------------------------------------------------------- Würger

function wuerger() {
  const skin = aircraftSkin('wuerger', {
    seed: 190, top: '#4b4a36', side: '#7d2b26', belly: '#a69c8c', fin: '#8e1f22', rough: 0.45, metal: 0.4, cowl: 0.18,
    mottle: ['#33341f', '#5c2a22', '#6b6040'], guns: [0.24, 0.33],
    bands: [{ x0: 0, x1: 0.05, color: '#e2b32c' }, { x0: 0.72, x1: 0.77, color: '#e2b32c' }], wingBands: [{ x0: 0.88, x1: 0.99, color: '#e2b32c' }],
    paint(p) {
      onFlanks(p, 0.58, 0.62, (g) => axisMark(g, 0, 0, 66));
      onFlanks(p, 0.27, 0.62, (g) => {
        g.fillStyle = '#0c0c0e';
        g.beginPath();
        g.moveTo(-90, -40);
        g.quadraticCurveTo(0, -70, 100, 0);
        g.quadraticCurveTo(0, 60, -90, 40);
        g.lineTo(-40, 0);
        g.fill();
      });
    },
    paintWing(p, W, H) {
      axisMark(p.a, W * 0.62, H * 0.2, 80);
      axisMark(p.a, W * 0.62, H * 0.72, 80);
    },
    paintFin(p) { onFin(p, 0.45, 0.5, (g) => crescent(g, 0, 0, 150, '#f2e9dc')); },
  });
  const k = new Kit();
  cowling(k, 'fus', 0, -4.35, 0.92, 1.5);
  radialEngine(k, 0, -4.3, 0.76);
  k.add('fus', loft([{ z: -3.0, w: 0.84, h: 0.86 }, { z: -2.5, w: 0.88, h: 0.92 }, { z: -1.2, w: 0.72, h: 0.92, y: 0.04 }, { z: 0.8, w: 0.6, h: 0.82, y: 0.08 }, { z: 2.8, w: 0.36, h: 0.56, y: 0.16 }, { z: 4.4, w: 0.14, h: 0.3, y: 0.26 }, { z: 4.9, w: 0.03, h: 0.08, y: 0.32 }], { radial: 30, smooth: 5 }), null, [0.85, 1, 0.15]);
  k.add('spin', loft([{ z: -5.2, w: 0.02, h: 0.02 }, { z: -4.95, w: 0.24, h: 0.24 }, { z: -4.5, w: 0.4, h: 0.4 }, { z: -4.2, w: 0.42, h: 0.42 }], { radial: 22 }));
  k.add('dark', cylZ(0.78, 0.78, 0.06, 28), xf(0, 0, -4.05));
  k.pair('wing', wing([{ x: 0.4, y: -0.42, z: -2.2, c: 2.7, t: 0.15 }, { x: 2.2, y: -0.26, z: -2.02, c: 2.3, t: 0.14 }, { x: 4.0, y: -0.06, z: -1.72, c: 1.85, t: 0.12 }, { x: 5.2, y: 0.08, z: -1.4, c: 1.4, t: 0.1 }], { smooth: 4 }));
  k.pair('gun', cylZ(0.05, 0.075, 1.5, 10), xf(1.35, -0.36, -2.5));
  k.pair('gun', cylZ(0.05, 0.075, 1.2, 10), xf(1.95, -0.3, -2.35));
  k.pair('gun', cylZ(0.035, 0.05, 0.9, 8), xf(0.24, 0.92, -2.9));
  k.pair('plain', wing([{ x: 0.1, y: 0.3, z: 3.0, c: 1.25, t: 0.1 }, { x: 1.9, y: 0.32, z: 3.3, c: 0.85, t: 0.08 }]));
  k.add('fin', wing([{ x: 0, y: 0.35, z: 2.7, c: 1.9, t: 0.09 }, { x: 0, y: 1.2, z: 3.2, c: 1.45, t: 0.09 }, { x: 0, y: 2.0, z: 3.6, c: 0.95, t: 0.08 }]));
  k.add('glass', loft([{ z: -1.6, w: 0.05, h: 0.04, y: 0.8 }, { z: -1.0, w: 0.35, h: 0.44, y: 0.8 }, { z: -0.2, w: 0.4, h: 0.56, y: 0.8 }, { z: 1.0, w: 0.3, h: 0.34, y: 0.8 }, { z: 2.1, w: 0.04, h: 0.04, y: 0.78 }], { radial: 22, smooth: 4 }));
  canopyFrames(k, 'frame', [[-0.98, 0.81, 0.36, 0.45, 0.4], [-0.2, 0.81, 0.405, 0.57], [0.9, 0.81, 0.32, 0.38]]);
  pilot(k, 0.92, -0.1, 'helmetRed');
  k.add('gun', cylZ(0.13, 0.13, 1.5, 12), xf(0, -0.85, -0.6));
  for (let i = 0; i < 4; i++) k.pair('gun', cylZ(0.055, 0.065, 0.36, 8), xf(0.86, -0.36 + i * 0.17, -2.5, 0, 0.16));
  k.add('steel', cylZ(0.24, 0.3, 0.4, 18, true), xf(0, 0.2, 4.95));
  k.add('vent', torus(0.22, 0.05, 8, 20), xf(0, 0.2, 5.1));
  const g = finish(k, { ...skin, glass: glass(0x2a1408), frame: frame(0x33341f), vent: glow(0xff7a2a, 5), spin: shared('spinY', () => std(0x141416, 0.35, 0.5)) }, {
    radius: 5, muzzles: [[1.35, -0.36, -3.3], [-1.35, -0.36, -3.3]], tips: [[-5.6, 0.12, -0.9], [5.6, 0.12, -0.9]], tail: [0, 0.2, 5], boosters: [[0, 0.2, 5.2]],
  });
  addProp(g, 0, 0, -4.62, 1.8, propDisc('#c9c0ac', 3, '#c9382c'));
  addFlame(g, 0, 0.2, 5.05, 0.24, 2.6, 0xff7a2a, 2.4);
  addNav(g, 5.55, 0.12, -0.9, 0xff2418, 0xff2418);
  return g;
}

// ---------------------------------------------------------------- Stuka-Selene

function stuka() {
  const skin = aircraftSkin('stuka', {
    seed: 87, top: '#3b3350', side: '#554a6e', belly: '#8f93a3', fin: '#554a6e', rough: 0.55, metal: 0.3, soft: 0.02,
    mottle: ['#2a2440', '#4e5a4a', '#3a3352'], guns: [0.5],
    bands: [{ x0: 0.66, x1: 0.7, color: '#ff4fa3' }], wingBands: [{ x0: 0.84, x1: 0.97, color: '#c9366f' }], finBands: [{ x0: 0.55, x1: 0.75, color: '#c9366f' }],
    paint(p) {
      onFlanks(p, 0.56, 0.62, (g) => axisMark(g, 0, 0, 62));
      onFlanks(p, 0.09, 0.62, (g, n) => {
        g.scale(n, 1);
        g.fillStyle = '#b31822';
        g.beginPath();
        g.moveTo(90, 20);
        g.quadraticCurveTo(0, 90, -70, 20);
        g.quadraticCurveTo(0, 44, 90, 0);
        g.fill();
        g.fillStyle = '#f4efe4';
        for (let i = 0; i < 7; i++) {
          g.beginPath();
          g.moveTo(80 - i * 20, 6 + i * 4);
          g.lineTo(62 - i * 20, 10 + i * 4);
          g.lineTo(71 - i * 20, 28 + i * 3);
          g.fill();
        }
      });
    },
    paintWing(p, W, H) {
      axisMark(p.a, W * 0.66, H * 0.2, 74);
      axisMark(p.a, W * 0.66, H * 0.72, 74);
    },
  });
  const k = new Kit();
  k.add('fus', loft([{ z: -4.6, w: 0.42, h: 0.52, y: -0.05, n: 2.6 }, { z: -4.0, w: 0.54, h: 0.72, y: -0.08, n: 2.8 }, { z: -2.6, w: 0.6, h: 0.82, y: 0, n: 2.8 }, { z: -0.6, w: 0.6, h: 0.86, y: 0.06, n: 2.5 }, { z: 1.8, w: 0.48, h: 0.66, y: 0.1, n: 2.3 }, { z: 4.2, w: 0.24, h: 0.38, y: 0.2 }, { z: 5.4, w: 0.06, h: 0.14, y: 0.26 }], { radial: 30, smooth: 5 }));
  k.add('dark', loft([{ z: -4.66, w: 0.28, h: 0.2, n: 4 }, { z: -4.0, w: 0.4, h: 0.32, n: 4 }, { z: -3.1, w: 0.12, h: 0.1 }], { radial: 16 }), xf(0, -0.72, 0));
  k.add('spin', loft([{ z: -5.35, w: 0.02, h: 0.02 }, { z: -5.0, w: 0.22, h: 0.22 }, { z: -4.6, w: 0.32, h: 0.32 }], { radial: 20 }), xf(0, -0.02, 0));
  // Cranked gull wing
  k.pair('wing', wing([{ x: 0.4, y: -0.2, z: -1.95, c: 2.7, t: 0.15 }, { x: 1.4, y: -0.75, z: -1.9, c: 2.6, t: 0.15 }, { x: 2.0, y: -1.02, z: -1.85, c: 2.5, t: 0.15 }, { x: 2.7, y: -0.86, z: -1.8, c: 2.4, t: 0.14 }, { x: 4.6, y: -0.3, z: -1.55, c: 1.95, t: 0.12 }, { x: 6.7, y: 0.3, z: -1.2, c: 1.4, t: 0.1 }], { smooth: 3 }));
  // Spatted gear with siren pods
  k.pair('fus', loft([{ z: -0.75, w: 0.06, h: 0.1 }, { z: -0.4, w: 0.23, h: 0.42 }, { z: 0.25, w: 0.24, h: 0.44 }, { z: 1.25, w: 0.04, h: 0.08 }], { radial: 18 }), xf(2.05, -2.05, -1.35));
  k.pair('plain', box(0.26, 1.0, 0.75), xf(2.05, -1.45, -1.2));
  k.pair('rubber', cyl(0.32, 0.32, 0.2, 20), xf(2.05, -2.36, -1.42, 0, 0, Math.PI / 2));
  k.pair('siren', cylZ(0.16, 0.12, 0.5, 14), xf(2.05, -1.25, -1.9));
  k.pair('steel', box(0.62, 0.05, 0.05), xf(2.05, -1.25, -2.2, 0, 0, 0.7));
  k.add('gun', loft([{ z: -1.3, w: 0.03, h: 0.03 }, { z: -0.9, w: 0.3, h: 0.3 }, { z: 0.6, w: 0.32, h: 0.32 }, { z: 1.4, w: 0.06, h: 0.06 }], { radial: 18 }), xf(0, -1.15, -0.4));
  k.add('hot', torus(0.32, 0.03, 6, 22), xf(0, -1.15, -0.9));
  for (let i = 0; i < 4; i++) k.add('gun', box(i % 2 ? 0.04 : 0.8, i % 2 ? 0.8 : 0.04, 0.4), xf(0, -1.15, 0.85));
  k.pair('plain', wing([{ x: 0.1, y: 0.34, z: 3.9, c: 1.35, t: 0.09 }, { x: 2.4, y: 0.36, z: 4.0, c: 1.05, t: 0.08 }]));
  k.pair('steel', cyl(0.03, 0.03, 1.5, 6), xf(0.75, -0.05, 4.5, 0, 0, -1.0));
  k.add('fin', wing([{ x: 0, y: 0.3, z: 3.5, c: 1.9, t: 0.08 }, { x: 0, y: 1.2, z: 3.95, c: 1.5, t: 0.08 }, { x: 0, y: 1.85, z: 4.3, c: 1.1, t: 0.07 }]));
  k.add('glass', loft([{ z: -2.3, w: 0.3, h: 0.08, y: 0.72, n: 3 }, { z: -1.6, w: 0.42, h: 0.56, y: 0.72, n: 3 }, { z: 0.6, w: 0.42, h: 0.58, y: 0.72, n: 3 }, { z: 1.6, w: 0.32, h: 0.4, y: 0.72, n: 2.6 }, { z: 2.2, w: 0.1, h: 0.08, y: 0.72 }], { radial: 22, smooth: 3 }));
  canopyFrames(k, 'frame', [[-1.65, 0.74, 0.43, 0.56], [-1.0, 0.74, 0.44, 0.6], [-0.3, 0.74, 0.44, 0.6], [0.4, 0.74, 0.44, 0.6], [1.0, 0.74, 0.41, 0.54], [1.55, 0.74, 0.36, 0.43]]);
  pilot(k, 0.82, -0.9, 'helmetRed');
  k.pair('gun', cylZ(0.04, 0.04, 1.2, 8), xf(0.08, 1.05, 1.9, 0.35, Math.PI));
  k.pair('gun', cylZ(0.045, 0.06, 1.0, 8), xf(3.4, -0.66, -1.95));
  k.add('vent', torus(0.18, 0.04, 8, 18), xf(0, 0.0, 5.35));
  const g = finish(k, { ...skin, glass: glass(0x1a1030), frame: frame(0x2a2440), vent: glow(0xff5ac0, 5), hot: glow(0xff5ac0, 3), siren: shared('siren', () => std(0xb02a5c, 0.4, 0.5, { emissive: 0xff2a80, emissiveIntensity: 0.5 })), spin: shared('spinS', () => std(0x7a1c40, 0.35, 0.5)) }, {
    radius: 5.5, muzzles: [[3.4, -0.66, -2.6], [-3.4, -0.66, -2.6]], tips: [[-7.05, 0.35, -0.7], [7.05, 0.35, -0.7]], tail: [0, 0, 5.4], boosters: [[0, 0, 5.5]],
  });
  addProp(g, 0, -0.02, -4.75, 1.75, propDisc('#c9c0ac', 3, '#e2b32c'));
  addFlame(g, 0, 0, 5.3, 0.2, 2.6, 0xff5ac0, 2.2);
  addNav(g, 7.0, 0.35, -0.75, 0xff2418, 0xff2418);
  return g;
}

// ---------------------------------------------------------------- Silbergeist

function silbergeist() {
  const skin = aircraftSkin('geist', {
    seed: 262, top: '#c9d2da', side: '#dbe3ea', belly: '#eef2f5', fin: '#dbe3ea', rough: 0.13, metal: 0.97, env: 1.7, chips: 20, guns: [],
    bands: [{ x0: 0.06, x1: 0.075, color: '#b5141f' }], wingBands: [{ x0: 0.9, x1: 0.92, color: '#b5141f' }],
    paint(p) { onFlanks(p, 0.62, 0.6, (g) => crescent(g, 0, 0, 58, '#c21622')); },
    paintWing(p, W, H) {
      crescent(p.a, W * 0.66, H * 0.2, 84, '#c21622');
      crescent(p.a, W * 0.66, H * 0.72, 84, '#c21622');
    },
    paintFin(p) { onFin(p, 0.45, 0.55, (g) => crescent(g, 0, 0, 150, '#c21622')); },
  });
  const k = new Kit();
  k.add('fus', loft([{ z: -5.6, w: 0.02, h: 0.02, y: -0.1 }, { z: -4.9, w: 0.26, h: 0.24, y: -0.06 }, { z: -3.0, w: 0.52, h: 0.5, y: 0, n: 2.1, bot: 0.85 }, { z: -0.6, w: 0.62, h: 0.66, y: 0.04, n: 2.2, bot: 0.82 }, { z: 1.8, w: 0.46, h: 0.56, y: 0.1, bot: 0.85 }, { z: 4.2, w: 0.2, h: 0.32, y: 0.2 }, { z: 5.6, w: 0.03, h: 0.06, y: 0.28 }], { radial: 32, smooth: 6 }));
  k.pair('wing', wing([{ x: 0.4, y: -0.26, z: -2.3, c: 3.2, t: 0.11 }, { x: 2.2, y: -0.14, z: -1.35, c: 2.5, t: 0.1 }, { x: 4.4, y: 0.06, z: -0.05, c: 1.65, t: 0.09 }, { x: 6.2, y: 0.24, z: 1.05, c: 0.9, t: 0.08 }], { smooth: 4 }));
  const nac = loft([{ z: -2.7, w: 0.36, h: 0.36 }, { z: -2.3, w: 0.45, h: 0.46 }, { z: -0.9, w: 0.5, h: 0.52 }, { z: 0.8, w: 0.42, h: 0.42 }, { z: 1.7, w: 0.3, h: 0.3 }], { radial: 26, smooth: 5, capNose: false, capTail: false });
  k.pair('fus', nac, xf(2.2, -0.55, 0));
  k.pair('steel', torus(0.36, 0.035, 8, 26), xf(2.2, -0.55, -2.7));
  k.pair('gun', loft([{ z: -2.95, w: 0.01, h: 0.01 }, { z: -2.5, w: 0.13, h: 0.13 }, { z: -2.0, w: 0.16, h: 0.16 }], { radial: 14 }), xf(2.2, -0.55, 0));
  k.pair('dark', cylZ(0.4, 0.4, 0.05, 22), xf(2.2, -0.55, -2.1));
  k.pair('vent', torus(0.25, 0.05, 8, 24), xf(2.2, -0.55, 1.72));
  k.pair('plain', wing([{ x: 0.08, y: 0.85, z: 3.7, c: 1.25, t: 0.08 }, { x: 2.1, y: 0.95, z: 4.65, c: 0.65, t: 0.07 }]));
  k.add('fin', wing([{ x: 0, y: 0.4, z: 2.9, c: 2.2, t: 0.08 }, { x: 0, y: 1.3, z: 3.9, c: 1.5, t: 0.08 }, { x: 0, y: 2.1, z: 4.65, c: 0.9, t: 0.07 }]));
  k.add('glass', loft([{ z: -2.0, w: 0.05, h: 0.04, y: 0.55 }, { z: -1.3, w: 0.34, h: 0.42, y: 0.55 }, { z: -0.4, w: 0.4, h: 0.54, y: 0.55 }, { z: 0.6, w: 0.32, h: 0.38, y: 0.57 }, { z: 1.7, w: 0.04, h: 0.04, y: 0.58 }], { radial: 24, smooth: 5 }));
  canopyFrames(k, 'frame', [[-1.28, 0.56, 0.35, 0.43, 0.3], [-0.4, 0.56, 0.405, 0.55], [0.55, 0.57, 0.33, 0.4]]);
  pilot(k, 0.66, -0.4, 'silver');
  for (const [x, y] of [[0.12, 0.12], [0.2, -0.04]]) k.pair('gun', cylZ(0.035, 0.045, 0.8, 8), xf(x, y, -4.9));
  const g = finish(k, { ...skin, glass: glass(0x101c2c), frame: frame(0x8b97a3), vent: glow(0x9ffcec, 6), silver: shared('hsil', () => std(0xd9dee4, 0.15, 0.95)) }, {
    radius: 5.5, muzzles: [[0.2, 0, -5.4], [-0.2, 0, -5.4]], tips: [[-6.45, 0.27, 1.6], [6.45, 0.27, 1.6]], tail: [0, 0.2, 5.4], boosters: [[-2.2, -0.55, 1.9], [2.2, -0.55, 1.9]],
  });
  for (const x of [-2.2, 2.2]) addFlame(g, x, -0.55, 1.7, 0.28, 4.4, 0x86ffe6, 2.6);
  addNav(g, 6.4, 0.27, 1.55, 0xff2418, 0xff2418);
  return g;
}

// ---------------------------------------------------------------- Mondsichel

function mondsichel() {
  const skin = aircraftSkin('sichel', {
    seed: 229, res: 1, top: '#9a1424', side: '#8a1220', belly: '#84101e', fin: '#9a1424', rough: 0.3, metal: 0.5, env: 1.4, chips: 60,
    mottle: ['#7a0e1a', '#b01c2c', '#640c16'], guns: [0.2, 0.42],
    wingBands: [{ x0: 0.94, x1: 0.97, color: '#e9dcc6' }],
    paintWing(p, W, H) {
      const { a } = p;
      a.strokeStyle = 'rgba(240,220,190,0.8)';
      a.lineWidth = 7;
      a.strokeRect(-20, H * 0.07, W * 0.9, H * 0.3);
      axisMark(a, W * 0.52, H * 0.22, 78, { cross: false, ground: '#120a0e' });
      axisMark(a, W * 0.52, H * 0.73, 88, { cross: false, ground: '#e9e4da' });
    },
  });
  const k = new Kit();
  // One continuous crescent: horns sweep aft and taper to points
  k.pair('wing', wing([
    { x: 0, y: 0.1, z: -5.6, c: 9.2, t: 0.15 }, { x: 2.6, y: 0.14, z: -5.1, c: 8.4, t: 0.14 }, { x: 5.4, y: 0.34, z: -3.6, c: 6.9, t: 0.125 }, { x: 8.4, y: 0.6, z: -1.2, c: 5.2, t: 0.11 },
    { x: 11.4, y: 0.66, z: 2.2, c: 3.7, t: 0.1 }, { x: 13.8, y: 0.44, z: 5.9, c: 2.3, t: 0.09 }, { x: 15.2, y: 0.12, z: 9.0, c: 1.0, t: 0.08 },
  ], { smooth: 6, roundTip: false }));
  k.add('fus', loft([{ z: -7.4, w: 0.05, h: 0.05, y: 0.1 }, { z: -6.4, w: 0.62, h: 0.46, y: 0.16 }, { z: -4.0, w: 1.15, h: 0.95, y: 0.3 }, { z: -0.6, w: 1.2, h: 1.15, y: 0.4 }, { z: 2.6, w: 0.8, h: 0.8, y: 0.4 }, { z: 5.4, w: 0.1, h: 0.12, y: 0.3 }], { radial: 32, smooth: 6 }));
  k.add('glass', loft([{ z: -4.9, w: 0.06, h: 0.05, y: 0.95 }, { z: -3.9, w: 0.5, h: 0.62, y: 0.98 }, { z: -2.6, w: 0.58, h: 0.86, y: 1.05 }, { z: -1.2, w: 0.42, h: 0.56, y: 1.2 }, { z: 0.2, w: 0.05, h: 0.05, y: 1.35 }], { radial: 24, smooth: 5 }));
  canopyFrames(k, 'frame', [[-3.85, 1.0, 0.52, 0.64, 0.35], [-2.6, 1.06, 0.59, 0.87], [-1.3, 1.2, 0.45, 0.6]]);
  pilot(k, 1.25, -2.7, 'helmetRed');
  // Exhaust bank, dorsal intakes, wing fences
  for (const x of [1.7, 3.3]) {
    k.pair('fus', loft([{ z: -3.4, w: 0.5, h: 0.3, n: 3 }, { z: -2.0, w: 0.62, h: 0.52, n: 2.6 }, { z: 1.6, w: 0.56, h: 0.5 }, { z: 3.9, w: 0.42, h: 0.4 }], { radial: 22, capTail: false }), xf(x, 0.62 + x * 0.03, 0));
    k.pair('dark', box(0.8, 0.4, 0.1), xf(x, 0.64 + x * 0.03, -3.38));
    k.pair('hot', box(0.7, 0.05, 0.06), xf(x, 0.6 + x * 0.03, -3.46));
    k.pair('steel', cylZ(0.42, 0.36, 0.5, 22, true), xf(x, 0.62 + x * 0.03, 4.0));
    k.pair('vent', torus(0.33, 0.06, 8, 24), xf(x, 0.62 + x * 0.03, 4.22));
  }
  k.pair('fin', wing([{ x: 0, y: 0, z: 0, c: 2.6, t: 0.08 }, { x: 0, y: 1.2, z: 1.0, c: 1.6, t: 0.08 }, { x: 0, y: 1.9, z: 1.9, c: 0.8, t: 0.07 }]), xf(6.6, 0.7, 0.4, 0, 0, -0.22));
  for (const [x, z] of [[2.6, -5.4], [5.2, -4.0]]) {
    k.pair('gun', cylZ(0.12, 0.17, 2.8, 14), xf(x, 0.12, z - 0.7));
    k.pair('steel', cylZ(0.2, 0.2, 0.5, 14), xf(x, 0.12, z - 2.0));
  }
  // The leading edge burns: one hot line traces the whole crescent
  for (const sx of [-1, 1]) {
    const edge = [[0, 0.1, -5.66], [2.6, 0.14, -5.16], [5.4, 0.34, -3.66], [8.4, 0.6, -1.26], [11.4, 0.66, 2.14], [13.8, 0.44, 5.84], [15.2, 0.12, 8.94]];
    k.add('hot', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge.map(([x, y, z]) => new THREE.Vector3(x * sx, y, z))), 48, 0.085, 6));
  }
  // Slots behind it follow the same sweep
  for (const [x, z, ry] of [[7.2, -2.28, -0.68], [9.2, -0.45, -0.82], [11.0, 1.62, -0.92], [12.6, 3.9, -1.0]]) k.pair('hot', box(1.7, 0.09, 0.09), xf(x, 0.6, z, 0, ry, 0));
  k.add('hot', torus(0.62, 0.05, 8, 30, 4.4), xf(0, 1.34, 1.4, -Math.PI / 2 + 0.16, 0, 0.9));
  const g = finish(k, { ...skin, glass: glass(0x33060c), frame: frame(0x2a0a10), vent: glow(0xff3a48, 6), hot: glow(0xff2a34, 4.5) }, {
    radius: 11, muzzles: [[2.6, 0.12, -7.6], [-2.6, 0.12, -7.6], [5.2, 0.12, -6], [-5.2, 0.12, -6]], tips: [[-15.2, 0.12, 9.8], [15.2, 0.12, 9.8]], tail: [0, 0.4, 5], boosters: [[-3.3, 0.7, 4.4], [3.3, 0.7, 4.4]],
  });
  for (const x of [-3.3, -1.7, 1.7, 3.3]) addFlame(g, x, 0.62 + Math.abs(x) * 0.03, 4.1, 0.36, 5.6, 0xff3040, 2.8);
  addNav(g, 15.2, 0.14, 9.6, 0xff2418, 0xff2418);
  return g;
}

// ---------------------------------------------------------------- TBF Moonhog

function moonhog() {
  const skin = aircraftSkin('moonhog', {
    seed: 71, top: '#4a4f38', side: '#6d7350', belly: '#b9b8a4', fin: '#d6a72c', rough: 0.6, metal: 0.25, cowl: 0.18, guns: [],
    bands: [{ x0: 0.78, x1: 0.8, color: '#e9edf0' }],
    paint(p) {
      onFlanks(p, 0.62, 0.62, (g) => starBar(g, 0, 0, 68), -10);
      onFlanks(p, 0.3, 0.62, (g) => {
        g.fillStyle = '#eef2f4';
        g.font = '800 italic 58px "Barlow Condensed", sans-serif';
        g.textAlign = 'center';
        g.fillText('MOONHOG', 0, 0);
      }, -40);
    },
    paintWing(p, W, H) {
      starBar(p.a, W * 0.7, H * 0.2, 78);
      starBar(p.a, W * 0.7, H * 0.72, 78);
    },
  });
  const k = new Kit();
  cowling(k, 'fus', 0, -5.9, 1.15, 1.7, 1.15, 0.134);
  radialEngine(k, 0, -5.85, 0.95);
  k.add('fus', loft([{ z: -4.4, w: 1.05, h: 1.1 }, { z: -3.6, w: 1.12, h: 1.3, y: -0.05, n: 2.2 }, { z: -1.4, w: 1.12, h: 1.55, y: -0.12, n: 2.3 }, { z: 1.4, w: 1.0, h: 1.45, y: -0.06, n: 2.3 }, { z: 3.4, w: 0.72, h: 0.95, y: 0.2 }, { z: 5.6, w: 0.36, h: 0.55, y: 0.42 }, { z: 6.8, w: 0.06, h: 0.12, y: 0.5 }], { radial: 32, smooth: 5 }), null, [0.87, 1, 0.13]);
  k.pair('wing', wing([{ x: 0.7, y: -0.3, z: -2.7, c: 3.6, t: 0.15 }, { x: 2.8, y: -0.2, z: -2.6, c: 3.4, t: 0.145 }, { x: 5.6, y: 0.2, z: -2.1, c: 2.6, t: 0.125 }, { x: 8.0, y: 0.6, z: -1.5, c: 1.7, t: 0.1 }], { smooth: 4 }));
  k.pair('plain', wing([{ x: 0.1, y: 0.55, z: 4.6, c: 1.9, t: 0.1 }, { x: 3.0, y: 0.6, z: 5.0, c: 1.25, t: 0.08 }]));
  k.add('fin', wing([{ x: 0, y: 0.6, z: 3.8, c: 2.7, t: 0.09 }, { x: 0, y: 1.8, z: 4.5, c: 2.0, t: 0.09 }, { x: 0, y: 2.7, z: 5.0, c: 1.4, t: 0.08 }]));
  k.add('glass', loft([{ z: -3.5, w: 0.1, h: 0.06, y: 1.15 }, { z: -2.8, w: 0.5, h: 0.62, y: 1.18 }, { z: 0.4, w: 0.52, h: 0.66, y: 1.25 }, { z: 1.4, w: 0.42, h: 0.4, y: 1.25 }], { radial: 22, smooth: 4 }));
  canopyFrames(k, 'frame', [[-2.8, 1.2, 0.51, 0.63], [-2.0, 1.21, 0.53, 0.66], [-1.2, 1.22, 0.53, 0.67], [-0.4, 1.24, 0.53, 0.67], [0.4, 1.25, 0.53, 0.67]]);
  pilot(k, 1.36, -2.3);
  k.add('glass', sphere(0.7, 22, 16), xf(0, 1.45, 2.1));
  k.add('frame', torus(0.71, 0.04, 6, 24), xf(0, 1.45, 2.1, Math.PI / 2));
  k.add('frame', torus(0.71, 0.04, 6, 24), xf(0, 1.45, 2.1, 0, 0));
  k.add('gun', cylZ(0.06, 0.05, 1.5, 8), xf(0, 1.55, 3.1, 0.2));
  k.add('steel', cylZ(0.2, 0.24, 0.5, 14), xf(0, 0, -6.1));
  k.pair('vent', torus(0.24, 0.04, 8, 20), xf(0.6, 0.2, 5.4));
  const g = finish(k, { ...skin, glass: glass(), frame: frame(0x3a3f2a), vent: glow(0xffc04a, 4) }, {
    radius: 7, muzzles: [[0, 1.4, 3.8]], tips: [[-8.4, 0.65, -0.8], [8.4, 0.65, -0.8]], tail: [0, 0.5, 6.6], boosters: [[-0.6, 0.2, 5.6], [0.6, 0.2, 5.6]],
  });
  addProp(g, 0, 0, -6.25, 2.15, propDisc('#cfd6dc', 3, '#f0bd2e'));
  for (const x of [-0.6, 0.6]) addFlame(g, x, 0.2, 5.4, 0.24, 2.4, 0xffc04a, 2.2);
  addNav(g, 8.35, 0.65, -0.9);
  return g;
}

// ---------------------------------------------------------------- Stabzug

const railMats = () => ({
  hull: armour('rail', { base: [98, 88, 92], seed: 21, rust: 0.38, hazard: true }),
  dark: dark(), steel: steel(), gun: gun(),
  hot: glow(0xff3a5a, 4), amber: glow(0xffa030, 4),
  red: shared('railRed', () => std(0x7a1524, 0.45, 0.5)),
  rod: shared('rod', () => std(0xd2d8df, 0.16, 1)),
  ore: shared('ore', () => std(0x8c8a92, 0.28, 0.95, { flatShading: true })),
});

/** Bogies, frame, buffers. The deck top sits at y = 3. */
function chassis(k, len) {
  k.plate('hull', 9.4, 1.5, len, xf(0, 2.2, 0), 14);
  k.plate('dark', 7.2, 1.0, len - 2, xf(0, 1.2, 0));
  for (const z of [-len * 0.33, len * 0.33]) {
    k.plate('hull', 10.2, 1.1, 6.2, xf(0, 1.0, z), 10);
    for (const dz of [-1.9, 0, 1.9]) {
      k.pair('steel', cyl(1.0, 1.0, 0.5, 26), xf(4.5, 0.75, z + dz, 0, 0, Math.PI / 2));
      k.pair('dark', cyl(0.62, 0.62, 0.62, 18), xf(4.55, 0.75, z + dz, 0, 0, Math.PI / 2));
    }
    k.pair('amber', box(0.12, 0.22, 4.6), xf(5.15, 1.15, z));
  }
  for (const s of [-1, 1]) {
    k.pair('steel', cylZ(0.42, 0.42, 1.0, 16), xf(3, 2.2, s * (len / 2 + 0.4)));
    k.add('dark', cylZ(0.3, 0.3, 2.6, 12), xf(0, 1.8, s * (len / 2 + 0.6)));
  }
  k.pair('hot', box(0.1, 0.16, len * 0.86), xf(4.76, 2.7, 0));
}

function turretParts(k, y, z, s = 1, barrels = 2, back = false) {
  const f = back ? 1 : -1;
  k.add('hull', cyl(2.5 * s, 2.9 * s, 0.9 * s, 28), xf(0, y + 0.45 * s, z), [3, 0.3]);
  k.add('hull', loft([{ z: -2.6, w: 1.5, h: 0.7, n: 4, y: 0.7 }, { z: -1.2, w: 2.1, h: 1.05, n: 4, y: 1.0 }, { z: 1.6, w: 2.1, h: 1.1, n: 4, y: 1.0 }, { z: 2.7, w: 1.5, h: 0.8, n: 4, y: 0.8 }], { radial: 24, smooth: 2 }), xf(0, y + 0.8 * s, z, 0, back ? Math.PI : 0, 0, s));
  for (let i = 0; i < barrels; i++) {
    const x = (i - (barrels - 1) / 2) * 1.25 * s;
    k.add('gun', cylZ(0.2 * s, 0.28 * s, 5.4 * s, 14), xf(x, y + 2.1 * s, z + f * 4.6 * s, -0.16 * f, back ? Math.PI : 0));
    k.add('steel', cylZ(0.34 * s, 0.34 * s, 0.9 * s, 14), xf(x, y + 2.52 * s, z + f * 7.0 * s, -0.16 * f));
  }
  k.add('hot', box(1.8 * s, 0.14 * s, 0.08 * s), xf(0, y + 2.1 * s, z - f * 2.66 * s));
}

/** variant: gun | ore | rod | flak */
function stabzugCar(variant = 'gun') {
  const k = new Kit();
  const L = 24;
  chassis(k, L);
  if (variant === 'gun') {
    k.plate('hull', 7.6, 2.0, 8, xf(0, 4, 5.4), 12);
    turretParts(k, 5, 5.4, 1.05, 2, true);
    k.plate('hull', 6.8, 3.2, 8, xf(0, 4.6, -5.6), 12);
    k.pair('amber', box(0.1, 0.5, 4), xf(3.45, 5.1, -5.6));
    k.add('red', box(5, 0.3, 6), xf(0, 6.3, -5.6));
  } else if (variant === 'ore') {
    k.pair('hull', box(0.5, 2.2, L - 1.5), xf(4.3, 4, 0), [3, 0.4]);
    for (const z of [-L / 2 + 1, L / 2 - 1]) k.plate('hull', 8.8, 2.2, 0.5, xf(0, 4, z), 12);
    let s = 7;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) k.add('ore', new THREE.IcosahedronGeometry(1.1 + r() * 1.7, 0), xf((r() - 0.5) * 5.6, 4 + r() * 2.6, (r() - 0.5) * (L - 5), r() * 6, r() * 6, r() * 6, 1, 0.8, 1.1));
  } else if (variant === 'rod') {
    for (const z of [-8, -2.7, 2.7, 8]) {
      k.plate('hull', 6.4, 2.6, 1.3, xf(0, 4.2, z), 10);
      k.add('hot', torus(2.0, 0.16, 8, 30), xf(0, 6.6, z));
      k.add('gun', torus(2.35, 0.32, 8, 30), xf(0, 6.6, z));
    }
    k.add('rod', loft([{ z: -14, w: 0.05, h: 0.05 }, { z: -11.4, w: 1.3, h: 1.3 }, { z: 0, w: 1.5, h: 1.5 }, { z: 11, w: 1.45, h: 1.45 }, { z: 12, w: 1.1, h: 1.1 }], { radial: 28, smooth: 4 }), xf(0, 6.6, 0));
  } else {
    k.plate('hull', 8, 1.8, 16, xf(0, 3.9, 0), 12);
    turretParts(k, 4.7, 5, 0.85, 4, true);
    turretParts(k, 4.7, -4.6, 0.85, 4, true);
    k.pair('steel', cyl(0.1, 0.1, 4, 6), xf(3.2, 6.4, 0));
    k.pair('hot', sphere(0.25, 10, 8), xf(3.2, 8.5, 0));
  }
  const g = k.build(railMats());
  g.userData.meta = { radius: 9, muzzles: [[0, 7.6, 12]], tips: [], boosters: [], hitY: 4.5 };
  return g;
}

/** Eisenwurm: the armoured rail-fortress that carries the firing cradle. */
function eisenwurm() {
  const k = new Kit();
  const L = 46;
  chassis(k, L);
  // Hull steps up toward the bridge
  k.add('hull', loft([{ z: -26, w: 3.0, h: 1.2, y: 3.2, n: 5 }, { z: -20, w: 5.0, h: 2.7, y: 4.4, n: 6 }, { z: -8, w: 5.4, h: 3.3, y: 5.0, n: 6 }, { z: 6, w: 5.4, h: 3.3, y: 5.0, n: 6 }, { z: 20, w: 5.0, h: 2.6, y: 4.4, n: 6 }, { z: 24, w: 3.6, h: 1.8, y: 4.0, n: 5 }], { radial: 40, smooth: 3 }), null, [5, 3]);
  k.plate('hull', 6.4, 4.4, 8, xf(0, 9.6, 2), 12);
  k.plate('hull', 7.4, 1.0, 9.2, xf(0, 11.6, 2), 12);
  k.pair('amber', box(0.12, 0.8, 6.4), xf(3.24, 10.2, 2));
  k.add('amber', box(5.4, 0.8, 0.12), xf(0, 10.2, 6.06));
  k.pair('steel', cyl(0.12, 0.2, 7, 8), xf(2.6, 15.2, 0.4));
  k.pair('hot', sphere(0.34, 12, 10), xf(2.6, 18.8, 0.4));
  k.add('red', cylZ(1.7, 1.7, 0.2, 30), xf(0, 9.4, 6.2));
  // Heavy guns fore and aft
  turretParts(k, 7.4, 15, 1.35, 3, true);
  turretParts(k, 8.0, -7, 1.3, 2, true);
  for (const z of [-15, -4, 9]) {
    k.pair('hull', sphere(1.5, 18, 12), xf(5.2, 5.6, z), [2, 1]);
    k.pair('gun', cylZ(0.18, 0.22, 3.6, 12), xf(6.0, 5.8, z + 2.2));
  }
  // Stacks and reactor louvres
  for (const z of [-16, -13, -10.4]) {
    k.pair('gun', cyl(0.75, 0.95, 5, 18), xf(2.5, 9, z, 0.1));
    k.pair('hot', cyl(0.6, 0.6, 0.1, 18), xf(2.5, 11.52, z - 0.26, 0.1));
  }
  for (let i = 0; i < 9; i++) k.pair('hot', box(0.1, 1.5, 0.36), xf(5.44, 5.4, -1.5 + i * 0.95));
  // The cradle and its rod
  for (const z of [-1, 21]) k.add('gun', torus(3.0, 0.4, 10, 34), xf(0, 15.4, z - 6));
  for (const z of [-7, 15]) k.pair('steel', cyl(0.4, 0.5, 6, 12), xf(2.6, 12.4, z, 0, 0, 0.12));
  k.add('rod', loft([{ z: -26, w: 0.06, h: 0.06 }, { z: -21, w: 1.5, h: 1.5 }, { z: 0, w: 1.7, h: 1.7 }, { z: 18, w: 1.6, h: 1.6 }, { z: 19.5, w: 1.1, h: 1.1 }], { radial: 30, smooth: 4 }), xf(0, 15.4, 0));
  for (let i = 0; i < 6; i++) k.add('hot', torus(2.0, 0.14, 8, 30), xf(0, 15.4, -14 + i * 5.6));
  const g = k.build(railMats());
  g.userData.meta = { radius: 15, muzzles: [[0, 11, 22], [0, 12, 0]], tips: [], boosters: [], hitY: 8 };
  return g;
}

// ---------------------------------------------------------------- Registry

const BUILD = { voidcat, starfork, nachtschwalbe, wuerger, stuka, silbergeist, mondsichel, moonhog, eisenwurm, 'stabzug-gun': () => stabzugCar('gun'), 'stabzug-ore': () => stabzugCar('ore'), 'stabzug-rod': () => stabzugCar('rod'), 'stabzug-flak': () => stabzugCar('flak') };
const protos = new Map();

export const NAMES = {
  voidcat: 'F6F-V VOIDCAT', starfork: 'P-38 STARFORK', nachtschwalbe: 'NACHTSCHWALBE', wuerger: 'WÜRGER', stuka: 'STUKA-SELENE', silbergeist: 'SILBERGEIST',
  mondsichel: 'MONDSICHEL', moonhog: 'MOONHOG', eisenwurm: 'EISENWURM', 'stabzug-gun': 'STABZUG GUN CAR', 'stabzug-ore': 'STABZUG ORE CAR', 'stabzug-rod': 'STABZUG ROD CAR', 'stabzug-flak': 'STABZUG FLAK CAR',
};

/** Returns { root, props, flames, navs, meta }. Geometry and materials are shared between instances. */
export function buildAircraft(kind) {
  if (!protos.has(kind)) {
    const g = BUILD[kind]();
    const meta = g.userData.meta;
    g.userData = {};
    // A little self-light keeps paint and markings readable when a hull is backlit or in shadow.
    const lift = { mondsichel: 1.25, nachtschwalbe: 0.5, wuerger: 0.45, stuka: 0.5, moonhog: 0.2, starfork: 0.12, voidcat: 0.1 }[kind];
    if (lift) g.traverse((o) => {
      for (const m of [].concat(o.material || [])) if (m.isMeshStandardMaterial && m.map) {
        m.emissive.set(0xffffff);
        m.emissiveMap = m.map;
        m.emissiveIntensity = lift;
      }
    });
    protos.set(kind, { g, meta });
  }
  const { g, meta } = protos.get(kind);
  const root = g.clone(true);
  const props = [];
  const flames = [];
  const navs = [];
  for (const c of root.children) {
    if (c.name === 'prop') props.push(c);
    else if (c.name === 'flame') flames.push(c);
    else if (c.name === 'nav') navs.push(c);
  }
  return {
    kind, root, props, flames, navs, meta,
    /** Spin the discs, stretch the flames with throttle, blink the nav lights. */
    animate(dt, time, throttle = 0.6) {
      for (const p of props) p.rotation.z += dt * 23;
      const s = 0.35 + throttle * 1.0;
      for (const f of flames) f.scale.set(0.85 + throttle * 0.3, 0.85 + throttle * 0.3, s);
      const b = (time % 1.1) < 0.12 ? 1.5 : 0.75;
      for (const n of navs) n.scale.setScalar(b);
    },
  };
}
