// Deep space: star dome, sun, hero Earth and the Moon's limb. The group rides with the camera.
// Every piece draws in the transparent pass without writing depth, so renderOrder alone layers the sky
// and anything in the world always sits in front of it.
import * as THREE from 'three';
import { earthMaps, nebula, glowSprite, moonGlobe, GLSL_NOISE } from '../engine/textures.js';
import { mulberry } from '../engine/noise.js';

const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

function stars(n = 3000, seed = 9) {
  const rnd = mulberry(seed);
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const u = rnd() * 2 - 1;
    const a = rnd() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    pos.set([Math.cos(a) * s * 28000, u * 28000, Math.sin(a) * s * 28000], i * 3);
    const m = Math.pow(rnd(), 9);
    const t = rnd();
    c.setRGB(t < 0.3 ? 1 : 0.78, 0.86, t < 0.3 ? 0.72 : 1);
    const k = 0.22 + m * 5;
    col.set([c.r * k, c.g * k, c.b * k], i * 3);
    size[i] = 1.0 + m * 2.4;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    uniforms: { px: { value: 1 } },
    vertexShader: 'attribute float size; varying vec3 vC; uniform float px; void main(){ vC = color; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize = size*px; }',
    fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord-.5)*2.; float a = smoothstep(1.,.1,d); gl_FragColor = vec4(vC*a, a);${TAIL}}`,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.renderOrder = -19;
  return p;
}

export function createEarth(radius = 3200) {
  const { day, clouds } = earthMaps();
  const group = new THREE.Group();
  const u = {
    day: { value: day }, clouds: { value: clouds }, sun: { value: new THREE.Vector3(1, 0, 0) }, t: { value: 0 }, shift: { value: 0 },
  };
  const vert = `varying vec2 vUv; varying vec3 vN, vW, vO; void main(){ vUv = uv; vO = normalize(position); vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
  const surface = new THREE.Mesh(new THREE.SphereGeometry(radius, 128, 80), new THREE.ShaderMaterial({
    uniforms: u, vertexShader: vert, transparent: true, depthWrite: false,
    fragmentShader: `varying vec2 vUv; varying vec3 vN, vW, vO; uniform sampler2D day, clouds; uniform vec3 sun; uniform float t, shift; ${GLSL_NOISE}
      void main(){
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float ndl = dot(n, sun);
        vec4 tx = texture2D(day, vUv); vec3 alb = tx.rgb;
        float sea = smoothstep(.02,.0, alb.r - alb.b*.62);
        float cs = texture2D(clouds, vUv + vec2(shift + .0022, .0012)).r;
        float lit = smoothstep(-.09,.32,ndl);
        vec3 col = alb*3.4*max(ndl,0.)*(1.-cs*.55);
        vec3 h = normalize(sun+v); float sp = pow(max(dot(n,h),0.), 90.)*sea*(1.-cs);
        col += vec3(1.,.86,.66)*sp*3.2*lit + vec3(.10,.2,.34)*pow(max(dot(n,h),0.),9.)*sea*.7*lit;
        float night = smoothstep(.06,-.16,ndl);
        float cn = texture2D(clouds, vUv + vec2(shift,0.)).r;
        col += vec3(1.,.62,.26)*tx.a*night*(1.-cn*.75)*2.6;
        col += vec3(.004,.008,.02)*night;
        col += vec3(1.,.34,.10)*exp(-pow((ndl-.015)*11.,2.))*.16;
        float fr = pow(1.-max(dot(n,v),0.), 2.6);
        col = mix(col, vec3(.20,.52,1.25)*1.5*smoothstep(-.22,.45,ndl), clamp(fr*.92,0.,1.));
        float lat = abs(vO.y); float oval = exp(-pow((lat-.915-.018*sin(atan(vO.z,vO.x)*3.+t*.1))*42.,2.));
        float cur = pow(fbm3(vec3(vO.xz*13., t*.12), 4), 2.2)*2.6;
        col += mix(vec3(.08,1.,.42), vec3(.45,.2,.9), smoothstep(.915,.96,lat))*oval*cur*night*.62;
        gl_FragColor = vec4(col,1.);${TAIL}}`,
  }));
  const cloud = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.009, 112, 72), new THREE.ShaderMaterial({
    uniforms: u, vertexShader: vert, transparent: true, depthWrite: false,
    fragmentShader: `varying vec2 vUv; varying vec3 vN, vW, vO; uniform sampler2D clouds; uniform vec3 sun; uniform float shift;
      void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition-vW); vec2 q = vUv + vec2(shift,0.); float c = texture2D(clouds,q).r;
        float d = texture2D(clouds, q + vec2(.0016,.0009)).r; float ndl = dot(n,sun);
        float relief = clamp(1. + (c-d)*2.6, .55, 1.5);
        vec3 col = vec3(1.,.985,.97)*1.3*max(ndl,0.)*relief*relief; col += vec3(1.,.42,.16)*exp(-pow((ndl-.05)*9.,2.))*.42; col += vec3(.012,.018,.032);
        float a = c*.93*smoothstep(0.,.32,dot(n,v)); gl_FragColor = vec4(col, a);${TAIL}}`,
  }));
  const air = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.16, 96, 64), new THREE.ShaderMaterial({
    uniforms: { ...u, R: { value: radius }, C: { value: new THREE.Vector3() } }, vertexShader: vert, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    fragmentShader: `varying vec3 vN, vW, vO; uniform vec3 sun, C; uniform float R, t; ${GLSL_NOISE}
      void main(){ vec3 rd = normalize(vW-cameraPosition), oc = C-cameraPosition; float k = dot(oc,rd); vec3 p = cameraPosition + rd*k - C; float b = length(p);
        float h = (b-R)/(R*.16); if (h < -.10) discard; vec3 n = p/b;
        float s = dot(n,sun); float day = smoothstep(-.32,.42,s);
        float lo = exp(-max(h,0.)*17.), hi = exp(-max(h,0.)*5.2); float edge = smoothstep(-.10,0.,h);
        vec3 c = (vec3(.42,.78,1.5)*lo*2.3 + vec3(.10,.34,1.15)*hi*.95)*day;
        c += vec3(1.,.38,.12)*lo*exp(-pow((s+.03)*5.5,2.))*.75;
        float au = smoothstep(.80,.95,abs(n.y))*smoothstep(.12,-.3,s)*exp(-pow((h-.10)*13.,2.));
        c += vec3(.10,1.,.45)*au*(.35+.9*n3(vec3(n.xz*26.,t*.25)))*.5;
        gl_FragColor = vec4(c*edge*smoothstep(1.,.72,h), 1.);${TAIL}}`,
  }));
  surface.renderOrder = -15;
  cloud.renderOrder = -14;
  air.renderOrder = -13;
  const spin = new THREE.Group();
  spin.add(surface, cloud);
  spin.rotation.z = 0.32;
  group.add(spin, air);
  return {
    group, spin,
    setSun(d) { u.sun.value.copy(d).normalize(); },
    update(dt) {
      u.t.value += dt;
      u.shift.value += dt * 0.00035;
      surface.rotation.y += dt * 0.0035;
      cloud.rotation.y = surface.rotation.y;
      air.material.uniforms.C.value.setFromMatrixPosition(group.matrixWorld);
    },
    face(rad) { surface.rotation.y = rad; },
    dispose() { for (const m of [surface, cloud, air]) { m.geometry.dispose(); m.material.dispose(); } },
  };
}

/**
 * opts: { sunDir, earth: { dir, dist, radius, face }, limb: { drop, radius }, starfield }
 */
export function createSky(opts) {
  const group = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(30000, 48, 32), new THREE.MeshBasicMaterial({ map: nebula(), side: THREE.BackSide, transparent: true, depthWrite: false, fog: false }));
  dome.renderOrder = -20;
  dome.rotation.set(0.4, opts.domeSpin ?? 1.2, 0.2);
  group.add(dome);
  const st = stars();
  st.material.uniforms.px.value = Math.min(window.devicePixelRatio || 1, 2) * Math.max(1, window.innerHeight / 900);
  group.add(st);

  // Sun: hot disc, halo and an anamorphic streak
  const sun = new THREE.Group();
  const mk = (size, color, k, sy = 1) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(), color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    s.scale.set(size, size * sy, 1);
    s.renderOrder = -16;
    return s;
  };
  sun.add(mk(2600, 0xfff2dc, 22), mk(9500, 0xffd9a8, 0.55), mk(17000, 0xbfd4ff, 0.16, 0.05));
  sun.position.copy(opts.sunDir).normalize().multiplyScalar(26000);
  group.add(sun);

  let earth = null;
  if (opts.earth) {
    earth = createEarth(opts.earth.radius ?? 3200);
    earth.group.position.copy(opts.earth.dir).normalize().multiplyScalar(opts.earth.dist ?? 17000);
    earth.setSun(opts.earth.sun || opts.sunDir);
    earth.face(opts.earth.face ?? 2.6);
    group.add(earth.group);
  }

  let limb = null;
  if (opts.limb) {
    const R = opts.limb.radius;
    limb = new THREE.Mesh(new THREE.SphereGeometry(R, 200, 120), new THREE.ShaderMaterial({
      uniforms: { map: { value: moonGlobe() }, sun: { value: opts.sunDir.clone().normalize() } },
      vertexShader: 'varying vec2 vUv; varying vec3 vN, vT, vB; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix)*normal); vT = normalize(mat3(modelMatrix)*vec3(normal.z,0.,-normal.x)); vB = cross(vN,vT); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z = gl_Position.w*.99999; }',
      transparent: true, depthWrite: false,
      fragmentShader: `varying vec2 vUv; varying vec3 vN, vT, vB; uniform sampler2D map; uniform vec3 sun;
        void main(){ vec2 k = vec2(6.,3.); vec2 q = vUv*k; vec2 e = vec2(.0011,0.);
          float h = texture2D(map,q).a, hx = texture2D(map,q+e.xy).a, hy = texture2D(map,q+e.yx*2.).a;
          vec3 n = normalize(vN + (vT*(h-hx) + vB*(h-hy))*2.1); vec3 a = texture2D(map,q).rgb*(.6+texture2D(map,vUv*1.7).rgb);
          float d = max(dot(n,sun),0.); gl_FragColor = vec4(a*(d*1.9*vec3(1.,.95,.87) + vec3(.012,.020,.036)), 1.);${TAIL}}`,
    }));
    limb.position.set(0, -(R + opts.limb.drop), 0);
    limb.rotation.set(1.1, 0.6, 0.2);
    limb.renderOrder = -12;
    group.add(limb);
  }

  return {
    group, earth, sun,
    update(dt, camera) {
      group.position.copy(camera.position);
      group.updateMatrixWorld(true);
      earth?.update(dt);
      if (limb) limb.rotation.x -= dt * 0.0012;
    },
    dispose() {
      dome.geometry.dispose();
      dome.material.dispose();
      st.geometry.dispose();
      st.material.dispose();
      earth?.dispose();
      if (limb) { limb.geometry.dispose(); limb.material.dispose(); }
    },
  };
}
