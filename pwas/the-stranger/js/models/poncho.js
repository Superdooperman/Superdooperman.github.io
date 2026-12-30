// The poncho: a cloth simulation baked to three shapes, blended on the GPU, then swayed by wind and motion and pushed clear of the limbs beneath it.
import * as THREE from 'three';
import { mesh, tex } from '../engine/assets.js';
import { ARM_A, ARM_B } from './rig.js';

const NAMES = ['hips', 'spine', 'chest', 'clavL', 'armL', 'foreL', 'clavR', 'armR', 'foreR'];
const CAPS = 6;

const HEAD = /* glsl */ `
attribute vec3 aMid; attribute vec3 aBack; attribute vec3 nMid; attribute vec3 nBack; attribute float loose; attribute vec2 fold;
uniform float uThrow; uniform float uTime; uniform vec3 uSway; uniform float uWind; uniform vec4 uCapA[${CAPS}]; uniform vec4 uCapB[${CAPS}]; uniform vec2 uBend;
varying float vFold;
vec2 thr(){ float t = clamp(uThrow, 0., 1.); return vec2(4. * t * (1. - t) * .85, t * t * (3. - 2. * t)); }
vec3 drape(vec3 p, vec3 n){
  float L = loose * 1.3; float L2 = L * L;
  float w = sin(uTime * 2.1 + p.x * 5. + p.z * 3.) * .5 + sin(uTime * 3.7 + p.z * 9. - p.x * 4.) * .3 + sin(uTime * 6.3 + p.y * 14.) * .2;
  p += uSway * L2 + n * w * uWind * L2;
  for (int i = 0; i < ${CAPS}; i++) {
    vec3 a = uCapA[i].xyz, ab = uCapB[i].xyz - a; float r = mix(uCapA[i].w, uCapB[i].w, .5);
    if (r <= 0.) continue;
    float t = clamp(dot(p - a, ab) / dot(ab, ab), 0., 1.);
    float rr = mix(uCapA[i].w, uCapB[i].w, t);
    vec3 d = p - a - ab * t + n * .025; float l = length(d);
    p += d / max(l, 1e-4) * max(0., rr - l) * smoothstep(.0, .05, L);
  }
  return p;
}
`;
function patch(s, u) {
  Object.assign(s.uniforms, u);
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`)
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vec2 th = thr(); objectNormal = normalize(objectNormal + nMid * th.x + nBack * th.y);')
    .replace('#include <begin_vertex>', `vec3 transformed = position + aMid * thr().x + aBack * thr().y; vFold = mix(fold.x, fold.y, thr().y);`)
    .replace('#include <skinning_vertex>', `#include <skinning_vertex>
      #ifdef USE_SKINNING
      #ifndef PONCHO_DEPTH
        vec3 dn = normalize(objectNormal);
      #else
        vec3 dn = normalize((bindMatrixInverse * (skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW) * bindMatrix * vec4(normal + nBack * thr().y, 0.)).xyz);
      #endif
        transformed = drape(transformed, dn);
      #endif`);
}

export function createPoncho(rig) {
  const g0 = mesh('poncho');
  const g = g0.clone();
  const ex = g0.userData.extra;
  g.setAttribute('aMid', ex.morphPos_mid);
  g.setAttribute('aBack', ex.morphPos_back);
  g.setAttribute('nMid', ex.morphNor_mid);
  g.setAttribute('nBack', ex.morphNor_back);

  // The cloth was draped with the arms hanging, so bind it to the skeleton in that pose.
  const P = (n) => rig.p[rig[n]];
  const V3 = THREE.Vector3;
  for (const n of ['hips', 'spine', 'chest', 'neck', 'head']) rig.rot(n, 0, 0, 0);
  for (const s of [1, -1]) {
    const S = s > 0 ? 'L' : 'R';
    rig.rot(`clav${S}`, 0, 0, 0);
    rig.arm(S, new V3(s * 0.265, 1.468 - ARM_A - ARM_B + 0.012, 0.05), new V3(s * 0.2, 0, -1));
  }
  rig.tilt.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(rig.tilt.matrixWorld).invert();
  const bones = NAMES.map((n) => rig.bone(n));
  const inverses = bones.map((b) => new THREE.Matrix4().multiplyMatrices(inv, b.matrixWorld).invert());
  const u = {
    uThrow: { value: 0 }, uTime: { value: 0 }, uSway: { value: new V3() }, uWind: { value: 0.012 },
    uCapA: { value: Array.from({ length: CAPS }, () => new THREE.Vector4()) }, uCapB: { value: Array.from({ length: CAPS }, () => new THREE.Vector4()) }, uBend: { value: new THREE.Vector2() },
  };
  const mat = new THREE.MeshStandardMaterial({ map: tex('poncho_c'), normalMap: tex('poncho_n'), normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.96, side: THREE.DoubleSide, envMapIntensity: 0.75 });
  mat.onBeforeCompile = (s) => {
    patch(s, u);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFold;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= vFold * (gl_FrontFacing ? 1. : .55);')
      // wool catches the light on its loose fibres
      .replace('#include <opaque_fragment>', 'float fz = pow(1. - abs(dot(normalize(vViewPosition), normal)), 3.); outgoingLight += diffuseColor.rgb * fz * .9 * (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse);\n#include <opaque_fragment>');
  };
  const mesh_ = new THREE.SkinnedMesh(g, mat);
  mesh_.frustumCulled = false;
  mesh_.castShadow = mesh_.receiveShadow = true;
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.defines = { PONCHO_DEPTH: 1 };
  depth.onBeforeCompile = (s) => patch(s, u);
  mesh_.customDepthMaterial = depth;
  rig.tilt.add(mesh_);
  mesh_.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4());

  const vel = new V3();
  const last = new V3();
  const cur = new V3();
  const sway = new V3();
  const sv = new V3();
  const want = new V3();
  const q = new THREE.Quaternion();
  let started = false;
  const setCap = (i, a, b, ra, rb) => {
    u.uCapA.value[i].set(a.x, a.y, a.z, ra);
    u.uCapB.value[i].set(b.x, b.y, b.z, rb);
  };
  return {
    mesh: mesh_, u,
    /** throwK: 0 hanging, 1 thrown back. wind in m/s along world axes. */
    update(dt, throwK, wind) {
      u.uThrow.value = throwK;
      u.uTime.value += dt;
      rig.bone('chest').getWorldPosition(cur);
      if (!started || cur.distanceTo(last) > 3) {
        last.copy(cur);
        started = true;
      }
      if (dt > 0) vel.copy(cur).sub(last).divideScalar(dt);
      last.copy(cur);
      // hem lags behind the shoulders on a damped spring
      want.copy(vel).multiplyScalar(-0.055);
      if (wind) want.addScaledVector(wind, 0.030);
      if (want.length() > 0.34) want.setLength(0.34);
      rig.tilt.getWorldQuaternion(q).invert();
      want.applyQuaternion(q);
      want.y += Math.min(0.14, vel.length() * 0.020);
      const h = Math.min(dt, 0.033);
      sv.addScaledVector(want.sub(sway), 70 * h).multiplyScalar(Math.exp(-7 * h));
      sway.addScaledVector(sv, h);
      u.uSway.value.copy(sway);
      u.uWind.value = 0.010 + Math.min(0.03, vel.length() * 0.005) + (wind ? wind.length() * 0.0035 : 0);
      setCap(0, P('thighL'), P('shinL'), 0.118, 0.092);
      setCap(1, P('thighR'), P('shinR'), 0.118, 0.092);
      setCap(2, P('foreL'), P('handL'), 0.066, 0.056);
      setCap(3, P('armL'), P('foreL'), 0.086, 0.086);
      const g_ = 1 - throwK;
      setCap(4, P('foreR'), P('handR'), 0.074 * g_, 0.058 * g_);
      setCap(5, P('armR'), P('foreR'), 0.088 * g_, 0.088 * g_);
    },
  };
}
