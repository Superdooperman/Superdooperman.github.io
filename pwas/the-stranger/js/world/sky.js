// Golden-hour sky: a physically flavoured gradient with a hard sun, dust haze on the horizon and long wind-combed clouds.
import * as THREE from 'three';

const NOISE = /* glsl */ `
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fb(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++){ s += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p + 3.1; a *= .5; } return s; }
`;
export const SKY_FN = /* glsl */ `
uniform vec3 uSunDir, uZenith, uMid, uHorizon, uSunCol, uHaze; uniform float uSunSize, uCloud, uT;
${NOISE}
vec3 skyBase(vec3 d){
  float y = max(d.y, 0.); float s = max(dot(d, uSunDir), 0.);
  vec3 c = mix(uMid, uZenith, pow(smoothstep(0., .75, y), .62));
  c = mix(uHorizon, c, smoothstep(0., .26, y));
  float band = exp(-y * 9.);
  c = mix(c, uHaze, band * .62);
  c += uSunCol * (pow(s, 5.) * .16 + pow(s, 28.) * .34 + pow(s, 260.) * 1.1) * (1. + band);
  return c;
}
vec3 skyFull(vec3 d){
  vec3 c = skyBase(d); float s = max(dot(d, uSunDir), 0.);
  if (uCloud > 0. && d.y > .012) {
    vec2 p = d.xz / (d.y + .10); vec2 w = vec2(p.x * .55 + p.y * .22, p.y * 1.5 - p.x * .3) + uT * .004;
    float n = fb(w * .9 + fb(w * .5) * 1.4); float m = fb(w * 2.6 + 9.);
    float a = smoothstep(.50, .86, n + m * .22 - .06) * smoothstep(.012, .14, d.y) * uCloud;
    float edge = smoothstep(.80, .52, n);
    vec3 lit = mix(uHaze * 1.05, uSunCol * 1.15, pow(s, 2.5) * .8 + .12) ; vec3 dark = mix(uMid, uHorizon, .45) * .72;
    c = mix(c, mix(dark, lit, .30 + edge * .7), a * .85);
  }
  c += uSunCol * 26. * smoothstep(uSunSize, uSunSize + .00035, s);
  return c;
}
`;

const PRESETS = {
  // the town and the trail: low sun, honeyed air
  golden: { az: 2.35, el: 0.30, zenith: [0.13, 0.27, 0.52], mid: [0.42, 0.50, 0.58], horizon: [0.95, 0.70, 0.44], haze: [1.02, 0.72, 0.44], sun: [1.0, 0.72, 0.42], size: 0.99989, cloud: 0.9, light: 0xffc88c, power: 5.2, hemiSky: 0xa9bfdc, hemiGround: 0xb9825a, hemi: 1.25, env: 0.95, fog: 0.0028, fogH: 0.035, exposure: 1.22, bounce: 1 },
  // the mission: later, redder
  ember: { az: 0.85, el: 0.21, zenith: [0.12, 0.20, 0.42], mid: [0.44, 0.42, 0.48], horizon: [1.02, 0.58, 0.32], haze: [1.10, 0.62, 0.34], sun: [1.0, 0.60, 0.30], size: 0.99986, cloud: 1.0, light: 0xffb272, power: 5.0, hemiSky: 0x9fb0d4, hemiGround: 0xb0704a, hemi: 1.25, env: 0.95, fog: 0.0036, fogH: 0.045, exposure: 1.24, bounce: 1 },
  // the graveyard: white-hot late afternoon that bleaches the ring
  bleach: { az: -0.55, el: 0.46, zenith: [0.16, 0.32, 0.56], mid: [0.50, 0.57, 0.62], horizon: [0.98, 0.82, 0.60], haze: [1.05, 0.86, 0.62], sun: [1.0, 0.86, 0.62], size: 0.99990, cloud: 0.75, light: 0xffdcb0, power: 5.6, hemiSky: 0xb6c8de, hemiGround: 0xc79a6c, hemi: 1.2, env: 0.95, fog: 0.0030, fogH: 0.03, exposure: 1.16, bounce: 1 },
  // the title: sun on the horizon
  sunset: { az: Math.PI, el: 0.062, zenith: [0.07, 0.10, 0.27], mid: [0.42, 0.26, 0.32], horizon: [1.15, 0.46, 0.18], haze: [1.25, 0.50, 0.20], sun: [1.0, 0.50, 0.20], size: 0.99915, cloud: 1.15, light: 0xff9550, power: 4.4, hemiSky: 0x7f86b8, hemiGround: 0x9a5534, hemi: 1.1, env: 0.9, fog: 0.0036, fogH: 0.030, exposure: 1.2, bounce: 1 },
};

PRESETS.dusk = { ...PRESETS.sunset, az: 0, el: 0.075 }; // the way out of town

const v3 = (a) => new THREE.Vector3(...a);

export function createSky(R) {
  const u = {
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uZenith: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uHorizon: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Vector3() },
    uHaze: { value: new THREE.Vector3() }, uSunSize: { value: 0.9999 }, uCloud: { value: 1 }, uT: { value: 0 },
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; gl_Position.z = p.w * .99999; }',
    fragmentShader: `varying vec3 vD; ${SKY_FN} void main(){ gl_FragColor = vec4(skyFull(normalize(vD)), 1.); #include <tonemapping_fragment>\n#include <colorspace_fragment>\n }`.replace('#include <tonemapping_fragment>', '\n#include <tonemapping_fragment>'),
  }));
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  dome.onBeforeRender = () => {};
  R.scene.add(dome);

  // image-based light: the same sky over warm sand
  const envScene = new THREE.Scene();
  const envMat = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { ...u, uGround: { value: new THREE.Vector3(0.40, 0.27, 0.165) } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uGround; ${SKY_FN} void main(){ vec3 d = normalize(vD); vec3 c = skyBase(d); float s = max(dot(d, uSunDir), 0.); c += uSunCol * 5. * smoothstep(.985, .998, s);
      c = mix(c, uGround * (.75 + uSunDir.y), smoothstep(.02, -.04, d.y)); gl_FragColor = vec4(c, 1.); }` });
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), envMat));
  const pm = new THREE.PMREMGenerator(R.renderer);
  let rt = null;

  const sky = {
    u, dome, sunDir: u.uSunDir.value, preset: null,
    set(name) {
      const p = PRESETS[name];
      sky.preset = name;
      u.uSunDir.value.set(Math.sin(p.az) * Math.cos(p.el), Math.sin(p.el), Math.cos(p.az) * Math.cos(p.el)).normalize();
      u.uZenith.value.copy(v3(p.zenith));
      u.uMid.value.copy(v3(p.mid));
      u.uHorizon.value.copy(v3(p.horizon));
      u.uHaze.value.copy(v3(p.haze));
      u.uSunCol.value.copy(v3(p.sun));
      u.uSunSize.value = p.size;
      u.uCloud.value = p.cloud;
      const next = pm.fromScene(envScene, 0.01, 0.1, 50);
      rt?.dispose();
      rt = next;
      R.scene.environment = rt.texture;
      R.scene.environmentIntensity = p.env;
      R.setAtmosphere(p, u);
    },
    update(dt) { u.uT.value += dt; },
  };
  return sky;
}
