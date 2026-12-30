// Collision against boxes and a ground function, and bullets against everything.
import * as THREE from 'three';

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const w = new THREE.Vector3();
const u = new THREE.Vector3();
const v = new THREE.Vector3();

export function groundAt(level, x, z, y = 0) {
  let g = level.ground(x, z);
  for (const f of level.floors) if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1 && f.y <= y + 0.5 && f.y > g) g = f.y;
  return g;
}

/** Push a standing circle out of the boxes it overlaps. */
export function collide(level, p, r = 0.3, y = p.y) {
  let touched = false;
  for (let pass = 0; pass < 2; pass++) {
    for (const s of level.solids) {
      if (p.x < s.x0 - r || p.x > s.x1 + r || p.z < s.z0 - r || p.z > s.z1 + r) continue;
      if (s.y1 < y + 0.36 || s.y0 > y + 1.7) continue;
      const cx = Math.max(s.x0, Math.min(p.x, s.x1));
      const cz = Math.max(s.z0, Math.min(p.z, s.z1));
      const dx = p.x - cx;
      const dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      touched = true;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x += (dx / d) * (r - d); p.z += (dz / d) * (r - d); continue; }
      // centre is inside: leave by the nearest face
      const o = [[p.x - s.x0, -1, 0], [s.x1 - p.x, 1, 0], [p.z - s.z0, 0, -1], [s.z1 - p.z, 0, 1]].sort((m, n) => m[0] - n[0])[0];
      if (o[1]) p.x = o[1] < 0 ? s.x0 - r : s.x1 + r; else p.z = o[2] < 0 ? s.z0 - r : s.z1 + r;
    }
  }
  const B = level.bounds;
  if (B) { p.x = Math.max(B.x0, Math.min(B.x1, p.x)); p.z = Math.max(B.z0, Math.min(B.z1, p.z)); }
  return touched;
}

function boxHit(s, o, d, max) {
  let t0 = 0;
  let t1 = max;
  let ax = 0;
  for (let i = 0; i < 3; i++) {
    const k = 'xyz'[i];
    const lo = s[`${k}0`];
    const hi = s[`${k}1`];
    if (Math.abs(d[k]) < 1e-9) { if (o[k] < lo || o[k] > hi) return -1; continue; }
    let m = (lo - o[k]) / d[k];
    let n = (hi - o[k]) / d[k];
    if (m > n) [m, n] = [n, m];
    if (m > t0) { t0 = m; ax = i; }
    if (n < t1) t1 = n;
    if (t0 > t1) return -1;
  }
  boxHit.axis = ax;
  return t0 > 0 ? t0 : -1;
}

/** Nearest wall or ground. ghost boxes (rails, fences) stop boots, not bullets. */
export function rayWorld(level, o, d, max = 120, { ground = true } = {}) {
  let best = null;
  let t = max;
  for (const s of level.solids) {
    if (s.ghost) continue;
    const h = boxHit(s, o, d, t);
    if (h > 0 && h < t) { t = h; best = { t, kind: s.wood ? 'wood' : 'dirt', solid: s, n: new THREE.Vector3().setComponent(boxHit.axis, -Math.sign(d.getComponent(boxHit.axis))) }; }
  }
  if (ground) {
    let prev = 0;
    for (let q = 0.5; q < t; q += 0.25 + q * 0.03) {
      const y = o.y + d.y * q;
      if (y < groundAt(level, o.x + d.x * q, o.z + d.z * q, y)) {
        let lo = prev;
        let hi = q;
        for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (o.y + d.y * m < groundAt(level, o.x + d.x * m, o.z + d.z * m, o.y + d.y * m)) hi = m; else lo = m; }
        t = hi;
        best = { t, kind: 'dirt', solid: null, n: new THREE.Vector3(0, 1, 0) };
        break;
      }
      prev = q;
    }
  }
  if (best) best.p = new THREE.Vector3().copy(o).addScaledVector(d, best.t);
  return best;
}

/** Ray against a capsule p-q of radius r; distance along the ray or -1. */
function capsuleHit(o, d, p, q, r, max) {
  // closest approach between the ray and the segment, good enough for thin capsules
  u.copy(d);
  v.subVectors(q, p);
  w.subVectors(o, p);
  const B = u.dot(v);
  const C = v.dot(v);
  const D = u.dot(w);
  const E = v.dot(w);
  const den = C - B * B;
  let s = den < 1e-6 ? 0 : (B * E - C * D) / den;
  let t = C < 1e-9 ? 0 : (E + B * s) / C;
  t = Math.max(0, Math.min(1, t));
  s = B * t - D;
  if (s < 0 || s > max) return -1;
  a.copy(o).addScaledVector(d, s);
  b.copy(p).addScaledVector(v, t);
  const m2 = a.distanceToSquared(b);
  if (m2 > r * r) return -1;
  return Math.max(0, s - Math.sqrt(r * r - m2));
}

const bone = (p, n, out) => p.rig.bone(n).getWorldPosition(out);
/** Where, if anywhere, a bullet finds this person. */
export function rayPerson(person, o, d, max, fat = 0) {
  person.headPos(c);
  c.y += 0.02;
  const head = c.clone();
  let t = capsuleHit(o, d, head, head.clone().setY(head.y + 0.05), 0.125 + fat, max);
  let part = 'head';
  const hips = bone(person, 'hips', new THREE.Vector3());
  const chest = person.chestPos(new THREE.Vector3());
  const top = chest.clone().lerp(head, 0.35);
  const body = capsuleHit(o, d, hips, top, 0.215 + fat, max);
  if (body >= 0 && (t < 0 || body < t - 0.05)) { t = body; part = 'body'; }
  for (const S of ['L', 'R']) {
    const l = capsuleHit(o, d, hips, bone(person, `foot${S}`, new THREE.Vector3()), 0.105 + fat, max);
    if (l >= 0 && (t < 0 || l < t)) { t = l; part = 'leg'; }
  }
  return t < 0 ? null : { t, part, p: new THREE.Vector3().copy(o).addScaledVector(d, t), person, n: new THREE.Vector3().copy(d).negate() };
}
