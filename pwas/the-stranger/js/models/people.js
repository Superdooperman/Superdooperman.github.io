// The cast. Each person is a rig, an actor, a wardrobe, a baked head and whatever they are holding.
import * as THREE from 'three';
import { mesh, tex } from '../engine/assets.js';
import { clamp, damp, lerp } from '../engine/noise.js';
import { Rig, Actor, BP } from './rig.js';
import { createHead } from './head.js';
import { createRevolver, createLongGun } from './revolver.js';
import { createPoncho } from './poncho.js';
import { M } from './materials.js';
import { Suit, bodice, shirt, trousers, boots, gunbelt, vest, coat, skirt, neckerchief, neckline, bandolier, hatGeometry, cigarillo, sleeve, HOLSTER } from './wardrobe.js';
import { flipWinding, tube } from '../engine/geo.js';

const A30 = Math.PI / 6;
const handGeo = new Map();
function handMesh(p, S, lod) {
  const pose = lod ? `${p}_lo` : p;
  const key = pose + S;
  if (!handGeo.has(key)) {
    let g = mesh(`hand_${pose}`);
    if (S === 'L') {
      g = g.clone().applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1));
      flipWinding(g);
    }
    handGeo.set(key, g);
  }
  const m = new THREE.Mesh(handGeo.get(key), M.skin());
  m.castShadow = m.receiveShadow = true;
  return m;
}

// Palm-space seat of a pistol grip: barrel along the fingers, sights toward the thumb.
const GRIP_M = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0));

const OUTFITS = {
  stranger: {
    // two faces for one man; the first is the one a new player meets
    faces: {
      bearded: { label: 'Bearded', head: 'bearded', iris: '#4a2c17', squint: 0.60 },
      classic: { label: 'Classic', head: 'stranger', iris: '#6f7f5a', squint: 0.50 },
    },
    scale: 1.0, hat: ['drifter', 0x5b4632, 0x24170f], gun: 'colt', poncho: true, cigar: true,
    dress(s, q) {
      shirt(s, 0x929aa0, { q });
      trousers(s, 0x4b3b2c, { q });
      boots(s, 0x7a5232, { q });
      vest(s, 0x8a6238, { q, fleece: true });
      gunbelt(s, 0x6b3f20);
    },
  },
  vane: {
    head: 'vane', iris: '#7d97a8', squint: 0.50, scale: 1.02, hat: ['boss', 0x1c1a1a, 0x4a4038], gun: 'colt',
    dress(s, q) {
      shirt(s, 0xe6dfd0, { q });
      vest(s, 0x4a1f1c, { q, key: 'cloth', gap: 0.035 });
      trousers(s, 0x2b2927, { q });
      boots(s, 0x1c1614, { q, tall: true });
      coat(s, 0x26231f, { q, hem: 0.40, gap: 0.085, lapel: 0x1a1816 });
      gunbelt(s, 0x1f1613, { buckle: 0xcfc8ba });
      neckerchief(s, 0x201c1c, q);
    },
  },
  cuervo: {
    head: 'cuervo', iris: '#4a2f18', squint: 0.42, scale: 0.99, hat: ['sombrero', 0x8b6a42, 0x5a2318], gun: 'colt',
    dress(s, q) {
      shirt(s, 0x7a4a36, { q, fat: 0.7 });
      trousers(s, 0x5a4634, { q, fat: 0.7, stripe: 0xc8a867 });
      boots(s, 0x4e2f1b, { q, tall: true });
      vest(s, 0x3b2a1f, { q, fat: 0.7 });
      gunbelt(s, 0x4a2a16, { fat: 0.7 });
      bandolier(s, 0x5a351c, q);
      neckerchief(s, 0xc9b48a, q);
    },
  },
  banditA: {
    head: 'gangA', iris: '#46301c', squint: 0.45, hat: ['sombrero', 0xa5855a, 0x3a2414], gun: 'colt',
    dress(s, q) { shirt(s, 0xb9a88c, { q }); trousers(s, 0x54483a, { q }); boots(s, 0x4e3420, { q }); vest(s, 0x5a3a24, { q }); gunbelt(s, 0x4a2c18); bandolier(s, 0x4a2c18, q); neckerchief(s, 0x7a3428, q); },
  },
  banditB: {
    head: 'gangB', iris: '#6d7f86', squint: 0.5, hat: ['slouch', 0x4a3b2d, 0x1e1510], gun: 'colt',
    dress(s, q) { shirt(s, 0x6f7a70, { q }); trousers(s, 0x3e4450, { q }); boots(s, 0x3a2618, { q }); coat(s, 0x9c8560, { q, hem: 0.46, gap: 0.09 }); gunbelt(s, 0x3f2616); neckerchief(s, 0xb79a62, q); },
  },
  banditC: {
    head: 'gangA', iris: '#3b2b1b', squint: 0.4, hat: ['drifter', 0x2f2620, 0x7a2d20], gun: 'rifle', scale: 0.97,
    dress(s, q) { shirt(s, 0x6e3f33, { q, fat: 0.3 }); trousers(s, 0x6a5a45, { q, fat: 0.3 }); boots(s, 0x5a3c26, { q }); gunbelt(s, 0x5a351c, { fat: 0.3, holster: false }); bandolier(s, 0x5a351c, q); neckerchief(s, 0x2c3a44, q); },
  },
  shotgunner: {
    head: 'cuervo', iris: '#5a4a2a', squint: 0.5, hat: ['slouch', 0x6e5a44, 0x2a1a10], gun: 'shotgun', scale: 1.06,
    dress(s, q) { shirt(s, 0x4e5a63, { q, fat: 1 }); trousers(s, 0x4a3a2a, { q, fat: 1 }); boots(s, 0x3a2618, { q, tall: true }); vest(s, 0x7a5a36, { q, fat: 1, fleece: true }); gunbelt(s, 0x3f2616, { fat: 1, holster: false }); neckerchief(s, 0x8a7a58, q); },
  },
  undertaker: {
    head: 'elder', iris: '#7a8a90', squint: 0.35, scale: 0.98, hat: ['topper', 0x1e1c1b, 0x0e0d0d],
    dress(s, q) { shirt(s, 0xd8cfbd, { q }); vest(s, 0x3a3836, { q, key: 'cloth', gap: 0.03 }); trousers(s, 0x2e2c2a, { q }); boots(s, 0x1c1614, { q, spurs: false }); coat(s, 0x23211f, { q, hem: 0.50, gap: 0.08 }); neckerchief(s, 0x151414, q); },
  },
  sheriff: {
    head: 'lawman', iris: '#5d6f7c', squint: 0.4, scale: 1.0, hat: ['slouch', 0x8a7354, 0x3a2414], star: true, gun: 'colt',
    dress(s, q) { shirt(s, 0x9c8f78, { q, fat: 0.9 }); trousers(s, 0x54432f, { q, fat: 0.9 }); boots(s, 0x5a3c26, { q }); vest(s, 0x4a3524, { q, fat: 0.9, key: 'cloth' }); gunbelt(s, 0x4a2c18, { fat: 0.9 }); neckerchief(s, 0x5a2a20, q); },
  },
  ringer: {
    head: 'elder', iris: '#4a3a24', squint: 0.4, scale: 0.93, hat: ['straw', 0xc9ab6e, 0x6a4a2a],
    dress(s, q) { shirt(s, 0xd9ccb0, { q }); trousers(s, 0xb8a684, { q, wide: 0.010 }); boots(s, 0x7a5a3a, { q, spurs: false }); s.add('cloth', sash(), waist, 0x7a3428); },
  },
  marisol: {
    head: 'marisol', iris: '#4b3018', squint: 0.30, scale: 0.93, slim: 0.90, fem: true, bun: true,
    dress(s, q) { shirt(s, 0xe0d2b6, { q, fem: true, collar: false }); neckline(s, 0xb57e5c, 0xe0d2b6, q); skirt(s, 0x6e2c24, { q, trim: 0x2a1a16 }); bodice(s, 0x3a2622, 0xb98a5a, q); boots(s, 0x2a1a12, { q, spurs: false }); },
  },
  peon: {
    head: 'gangB', iris: '#4a3a24', squint: 0.35, scale: 0.96, hat: ['straw', 0xbf9f62, 0x4a3020],
    dress(s, q) { shirt(s, 0xcfc2a6, { q }); trousers(s, 0x9a8a6c, { q, wide: 0.010 }); boots(s, 0x6a4a2e, { q, spurs: false }); },
  },
};
const waist = (x, y, z) => [[0, 1]];
function sash() {
  const g = new THREE.TorusGeometry(1, 0.13, 8, 40).rotateX(Math.PI / 2);
  g.scale(0.168, 0.26, 0.130);
  g.translate(0, 1.03, 0);
  return g;
}

export const headFiles = (kinds) => [...new Set(kinds.map((k) => OUTFITS[k].head))].flatMap((h) => [`head_${h}`, `hair_${h}`]);

/** The Stranger's faces, by the name kept in the settings. */
export const FACES = OUTFITS.stranger.faces;
export const faceName = (f) => (Object.hasOwn(FACES, f) ? f : Object.keys(FACES)[0]);
export const faceMeshes = (f) => { const h = FACES[faceName(f)].head; return [`head_${h}`, `hair_${h}`, `stubble_${h}`, ...(h === 'bearded' ? [`locks_${h}`] : [])]; };
/** Everything one face needs on disk, for the offline bag. */
export const faceUrls = (f) => [...faceMeshes(f).map((n) => `assets/mesh/${n}.bin`), ...['c', 'n', 'o'].map((k) => `assets/tex/head_${FACES[faceName(f)].head}_${k}.webp`)];

export class Person {
  constructor(kind, { q = 0.7, quality = 'high', lod = 0, face } = {}) {
    const o = OUTFITS[kind];
    this.kind = kind;
    this.o = o;
    this.rig = new Rig(o.scale ?? 1);
    if (o.slim) this.rig.tilt.scale.x *= o.slim;
    this.actor = new Actor(this.rig);
    this.actor.cloaked = !!o.poncho;
    this.actor.female = !!o.fem;
    this.root = this.rig.root;
    const s = new Suit();
    o.dress(s, q);
    this.suit = s.build(this.rig);
    if (lod > 1) for (const m of this.suit) if (m.name !== 'cloth') m.castShadow = false; // buckles and straps cast nothing worth paying for
    // head: the sculpt's origin sits 7 cm above the head joint
    const seat = new THREE.Vector3(0, o.fem ? 0.088 : 0.072, 0.008);
    this.makeHead = (h) => {
      const head = createHead(h.head, { iris: h.iris, squint: h.squint, quality, lod, skeleton: this.rig.skeleton, at: seat.clone().add(BP.head) });
      head.group.position.copy(seat);
      return head;
    };
    this.heads = {};
    this.face = o.faces ? faceName(face) : null;
    this.head = this.makeHead(o.faces ? o.faces[this.face] : o);
    if (this.face) this.heads[this.face] = this.head;
    this.rig.bone('head').add(this.head.group);
    if (o.hat) {
      const hat = new THREE.Mesh(hatGeometry(o.hat[0], o.hat[1], o.hat[2], q >= 1 ? 1 : 0.6), M.felt());
      hat.castShadow = hat.receiveShadow = true;
      this.head.group.add(hat);
      this.hat = hat;
    }
    if (o.bun) this.bun();
    if (o.star) this.star();
    // hands
    this.hands = {};
    for (const S of ['L', 'R']) {
      const holder = new THREE.Group();
      holder.rotation.z = S === 'L' ? A30 : -A30;
      this.rig.bone(`hand${S}`).add(holder);
      const open = handMesh('open', S, lod);
      const shut = handMesh(S === 'R' ? 'grip' : 'fist', S, lod);
      shut.visible = false;
      holder.add(open, shut);
      this.hands[S] = { holder, open, shut };
    }
    // weapon
    this.armed = false;
    if (o.gun) {
      this.weapon = o.gun === 'colt' ? createRevolver({ snakes: kind === 'stranger' }) : createLongGun(o.gun);
      this.long = !!this.weapon.long;
      this.seat = new THREE.Group();
      this.seat.matrixAutoUpdate = false;
      this.seat.matrix.copy(GRIP_M).setPosition(0.030, -0.072, 0.008);
      this.hands.R.holder.add(this.seat);
      this.sheath = new THREE.Group();
      const hips = this.rig.bone('hips');
      const H = HOLSTER;
      this.sheath.position.set(H.x, H.y - 0.98 + 0.038, H.z - 0.012);
      this.sheath.rotation.set(Math.PI / 2 - 0.10, 0, 0);
      hips.add(this.sheath);
      this.draw(this.long);
    }
    if (o.cigar) {
      this.cigar = cigarillo();
      this.cigar.group.rotation.set(0.10, -0.36, 0);
      this.clamp();
    }
    if (o.poncho) this.poncho = createPoncho(this.rig);
    this.throwK = 0;
    this.throwWant = 0;
    this.fx = null;
  }

  /** The cigarillo sits between whichever teeth he has. */
  clamp() {
    this.cigar.group.position.set(-0.0125, this.head.meta.mouth[1] + 0.0005, 0.0925);
    this.head.group.add(this.cigar.group);
  }

  /** Build a face without showing it, so its textures can arrive first. Its meshes must be loaded. */
  readyFace(face) { return (this.heads[face] ??= this.makeHead(this.o.faces[face])); }

  /** Same man, same hat, same smoke, other face. */
  setFace(face) {
    if (face === this.face) return;
    const was = this.head;
    const now = this.readyFace(face);
    now.look.copy(was.look);
    now.squint = now.rest + (was.squint - was.rest);
    was.group.removeFromParent();
    this.rig.bone('head').add(now.group);
    this.head = now;
    this.face = face;
    if (this.hat) now.group.add(this.hat);
    if (this.cigar) this.clamp();
  }

  /** Move the pistol between holster and hand. */
  draw(on) {
    if (!this.weapon) return;
    this.armed = on;
    (on ? this.seat : this.sheath).add(this.weapon.group);
    this.weapon.group.position.set(0, 0, 0);
    this.hands.R.open.visible = !on;
    this.hands.R.shut.visible = on;
    if (this.long) this.fistL(on);
  }

  fistL(on) {
    this.hands.L.open.visible = !on;
    this.hands.L.shut.visible = on;
  }

  /** Parted in the middle, pinned up, with one braid let down over the shoulder. */
  bun() {
    const mat = this.head.hair.material;
    const c = new THREE.Color(...this.head.meta.hair).multiplyScalar(0.13);
    const paint = (g, f) => { const n = g.attributes.position.count; const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = f(i, g.attributes.position); a.set([c.r * k, c.g * k, c.b * k], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const cap = new THREE.SphereGeometry(1, 120, 44, 0, Math.PI * 2, 0, Math.PI * 0.60);
    const p = cap.attributes.position;
    const strand = (x, y, z) => Math.sin(Math.atan2(y * 0.8 + 0.35, z + 0.9) * 46 + Math.abs(x) * 5) * 0.5 + Math.sin(Math.atan2(y, z + 1.1) * 101 + x * 9) * 0.3;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const part = Math.exp(-((x / 0.05) ** 2)) * (z > -0.35 && y > 0.1 ? 1 : 0);
      const swell = 1 + 0.045 * Math.exp(-(((Math.abs(x) - 0.55) / 0.35) ** 2)) + strand(x, y, z) * 0.010 - part * 0.045;
      p.setXYZ(i, x * swell, y * swell, z * swell);
    }
    cap.computeVertexNormals();
    paint(cap, (i, q) => { const x = q.getX(i); const s = strand(x, q.getY(i), q.getZ(i)); return (1 + s * 0.55) * (1 - 0.65 * Math.exp(-((x / 0.03) ** 2)) * (q.getZ(i) > -0.3 ? 1 : 0)); });
    const m = new THREE.Mesh(cap, mat);
    m.scale.set(0.0815, 0.094, 0.102);
    m.position.set(0, 0.031, -0.014);
    m.rotation.x = -0.34;
    const add = (o, par = this.head.group) => { o.castShadow = o.receiveShadow = true; par.add(o); };
    add(m);
    const knot = new THREE.Mesh(paint(new THREE.TorusKnotGeometry(0.022, 0.017, 90, 14, 2, 3), (i) => 0.7 + 0.6 * Math.abs(Math.sin(i * 0.9))), mat);
    knot.position.set(0, 0.045, -0.118);
    add(knot);
    // loose locks by the ears
    for (const s of [1, -1]) for (const [dx, len, bow] of [[0, 0.115, 0.010], [0.006, 0.085, 0.016]]) {
      const pts = [0, 0.3, 0.65, 1].map((t) => [s * (0.071 + dx + Math.sin(t * 2.6) * bow), 0.040 - len * t, 0.030 - dx * 2 + t * 0.006]);
      add(new THREE.Mesh(paint(tube(pts, (t) => 0.0048 * (1 - t * 0.75), { radial: 6, seg: 18 }), (i) => 0.8 + 0.4 * Math.sin(i)), mat));
    }
    // the braid
    const path = new THREE.CatmullRomCurve3([[0.045, 1.60, -0.095], [0.098, 1.555, -0.060], [0.122, 1.510, 0.030], [0.108, 1.440, 0.120], [0.098, 1.340, 0.158], [0.094, 1.235, 0.160]].map((v) => new THREE.Vector3(...v)));
    const chest = this.rig.bone('chest');
    const base = new THREE.Vector3(0, 0, 0);
    for (let b = chest; b?.isBone; b = b.parent) base.add(b.position);
    for (let k = 0; k < 3; k++) {
      const pts = [];
      for (let i = 0; i <= 64; i++) {
        const t = i / 64;
        const w = t * Math.PI * 2 * 5.5 + (k * Math.PI * 2) / 3;
        const q = path.getPoint(t);
        const taper = 1 - t * 0.35;
        pts.push([q.x + Math.sin(w) * 0.0125 * taper - base.x, q.y - base.y, q.z + Math.sin(w * 2) * 0.006 * taper - base.z]);
      }
      add(new THREE.Mesh(paint(tube(pts, (t) => 0.0125 * (1 - t * 0.4), { radial: 8, seg: 90 }), (i) => 0.75 + 0.45 * Math.abs(Math.sin(i * 0.39))), mat), chest);
    }
    const end = path.getPoint(1).sub(base);
    const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.006, 8, 18).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xa3201a, roughness: 0.8 }));
    ribbon.position.copy(end);
    add(ribbon, chest);
    const flower = new THREE.Mesh(new THREE.IcosahedronGeometry(0.016, 1), ribbon.material);
    flower.position.set(0.070, 0.065, -0.055);
    add(flower);
  }

  star() {
    const pts = [];
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2; const r = i % 2 ? 0.0125 : 0.030; pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)); }
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.002, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.001, bevelSegments: 1 });
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xc9b98a, metalness: 1, roughness: 0.3 }));
    m.position.set(0.095, 0.085, 0.172);
    m.rotation.set(-0.12, 0.42, 0);
    m.castShadow = true;
    this.rig.bone('chest').add(m);
  }

  muzzle(out = new THREE.Vector3()) { return this.weapon.muzzle.getWorldPosition(out); }
  headPos(out = new THREE.Vector3()) { return this.head.group.getWorldPosition(out); }
  chestPos(out = new THREE.Vector3()) { return this.rig.bone('chest').getWorldPosition(out); }

  update(dt, wind = null) {
    const a = this.actor;
    a.twoHand = this.long && this.armed;
    a.update(dt);
    this.throwK = clamp(this.throwK + clamp(this.throwWant - this.throwK, -dt * 2.6, dt * 4.4));
    if (this.weapon?.hammer) this.weapon.cock(a.aimK > 0.5 ? clamp(1 - a.recoil * 2) : 0);
    const h = this.head;
    if (a.dead >= 0) h.squint = lerp(h.squint, 1, damp(5, dt));
    h.update(dt);
    if (this.poncho) {
      this.root.updateMatrixWorld(true);
      this.poncho.update(dt, this.throwK, wind);
    }
  }

  dispose() {
    this.root.removeFromParent();
    for (const m of this.suit) m.geometry.dispose();
    this.hat?.geometry.dispose();
  }
}
