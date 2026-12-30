// WebGL2 renderer, light rig, atmosphere and the cinematic post chain (depth of field, bloom, shafts, heat haze, grade, grain).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { setAnisotropy } from './assets.js';
import { isMobile } from '../settings.js';

const QUALITY = {
  high: { ratio: isMobile ? 1.5 : 2, samples: 4, shadow: 2048, range: 26, bloom: true, dof: true, shafts: 14, post: true, foliage: 1, shadowEvery: 1 },
  medium: { ratio: isMobile ? 1.15 : 1.5, samples: 2, shadow: 1536, range: 22, bloom: true, dof: true, shafts: 8, post: true, foliage: 0.6, shadowEvery: isMobile ? 2 : 1 },
  low: { ratio: isMobile ? 0.9 : 1, samples: 0, shadow: 1024, range: 18, bloom: false, dof: false, shafts: 0, post: true, foliage: 0.32, shadowEvery: 2 },
};

// Height fog that glows toward the sun, patched into every built-in material through the shared chunks.
// The sun's bearing rides in the whole-number part of fogDensity (degrees), so no extra uniform is needed.
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogW;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogW = (vec4(mvPosition.xyz, 0.) * viewMatrix).xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
 uniform vec3 fogColor; varying vec3 vFogW; uniform float fogDensity;
#endif`;

THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
 { float fd = length(vFogW); vec3 fr = vFogW / max(fd, 1e-3); float fz = floor(fogDensity); float fa = 1. - exp(-(fogDensity - fz) * fd * (1. + 1.4 * exp(-max(cameraPosition.y + vFogW.y * .5, 0.) * .10)));
   vec3 fs = normalize(vec3(sin(radians(fz)), .27, cos(radians(fz)))); float fg = pow(max(dot(fr, fs), 0.), 6.);
   gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * (1. + fg * vec3(.75, .42, .18)), clamp(fa, 0., .96)); }
#endif`;

const Finish = {
  uniforms: {
    tDiffuse: { value: null }, tDepth: { value: null }, uT: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uNear: { value: 0.1 }, uFar: { value: 1000 }, uSun: { value: new THREE.Vector3(0.5, 0.5, 0) }, uSunCol: { value: new THREE.Color(1, 0.7, 0.4) },
    uHeat: { value: 0.5 }, uGrain: { value: 0.05 }, uVig: { value: 0.9 }, uExp: { value: 1 }, uFlash: { value: 0 }, uHurt: { value: 0 }, uSlow: { value: 0 }, uFade: { value: 0 }, uSepia: { value: 0 }, uShaft: { value: 0.5 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: /* glsl */ `
    varying vec2 vUv; uniform sampler2D tDiffuse, tDepth; uniform vec2 uRes; uniform vec3 uSun, uSunCol;
    uniform float uT, uNear, uFar, uHeat, uGrain, uVig, uExp, uFlash, uHurt, uSlow, uFade, uSepia, uShaft;
    float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    float lin(float z){ return uNear * uFar / (uFar - z * (uFar - uNear)); }
    vec3 aces(vec3 x){ const mat3 a = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 b = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
      x = a * x; x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081); return clamp(b * x, 0., 1.); }
    void main(){
      vec2 uv = vUv;
      #ifdef HAZE
        float dz = lin(texture2D(tDepth, uv).x);
        float far = smoothstep(22., 110., dz) * smoothstep(.72, .40, uv.y) * uHeat;
        vec2 w = vec2(vn(vec2(uv.x * 46., uv.y * 90. - uT * 2.6)) - .5, vn(vec2(uv.x * 60. + 9., uv.y * 120. - uT * 3.4)) - .5);
        vec2 u2 = uv + w * far * vec2(.0030, .0042);
        if (lin(texture2D(tDepth, u2).x) > 20.) uv = u2;
      #endif
      vec3 c;
      #ifdef FRINGE
        vec2 q = (uv - .5); float ca = dot(q, q) * .0042 * (1. + uSlow * 2.);
        c = vec3(texture2D(tDiffuse, uv - q * ca).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv + q * ca).b);
      #else
        c = texture2D(tDiffuse, uv).rgb;
      #endif
      #if SHAFTS > 0
        if (uSun.z > 0.) {
          vec2 d = (uSun.xy - uv) / float(SHAFTS) * .82; vec2 p = uv + d * h(gl_FragCoord.xy + uT); float s = 0., k = 1.;
          for (int i = 0; i < SHAFTS; i++) { p += d; float z = texture2D(tDepth, clamp(p, 0., 1.)).x; s += step(.99995, z) * k * step(abs(p.x - .5), .5) * step(abs(p.y - .5), .5); k *= .93; }
          float r = length((uSun.xy - uv) * vec2(uRes.x / uRes.y, 1.));
          c += uSunCol * s / float(SHAFTS) * uShaft * exp(-r * 2.1) * uSun.z;
        }
      #endif
      c *= uExp;
      c = aces(c);
      // the grade: amber highlights, umber shadows, a little silver left in the mids
      float l = dot(c, vec3(.2126, .7152, .0722));
      c = mix(vec3(l), c, .90 - uSlow * .35);
      c = mix(c, c * vec3(1.05, .98, .86), .75);
      c += vec3(.028, .014, .000) * (1. - smoothstep(0., .4, l));
      c = mix(c, vec3(1.04, .97, .84) * l * vec3(1.05, 1., .92), .10 + uSepia);
      c = mix(c, smoothstep(vec3(-.02), vec3(1.02), c), .55);
      vec2 v = vUv - .5; v.x *= 1. + .12 * (uRes.x / uRes.y - 1.); float vg = 1. - smoothstep(.35, .95, length(v) * 1.22) * uVig; c *= mix(vec3(1., .96, .90), vec3(1.), vg) * vg;
      c = mix(c, vec3(.42, .035, .012) * (.4 + l), uHurt * smoothstep(.18, .75, length(v)));
      c += vec3(1., .86, .6) * uFlash;
      c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
      float g = h(gl_FragCoord.xy * .73 + fract(uT * 7.13) * 311.) + h(gl_FragCoord.xy * .41 + fract(uT * 5.77) * 127.) - 1.;
      c += g * uGrain * (1.15 - l * .75);
      c *= 1. - uFade;
      gl_FragColor = vec4(c, 1.);
    }`,
};

const Dof = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uFocus: { value: 3 }, uAmount: { value: 0 }, uAspect: { value: 1.6 }, uNear: { value: 0.1 }, uFar: { value: 1000 } },
  vertexShader: Finish.vertexShader,
  fragmentShader: /* glsl */ `
    varying vec2 vUv; uniform sampler2D tDiffuse, tDepth; uniform float uFocus, uAmount, uAspect, uNear, uFar;
    float lin(float z){ return uNear * uFar / (uFar - z * (uFar - uNear)); }
    float coc(vec2 p){ float z = lin(texture2D(tDepth, p).x); return clamp(abs(z - uFocus) / z * uAmount, 0., 1.); }
    void main(){
      float c0 = coc(vUv); float z0 = lin(texture2D(tDepth, vUv).x); vec3 s = texture2D(tDiffuse, vUv).rgb; float w = 1.;
      float R = .017;
      for (int i = 1; i < 34; i++) {
        float f = float(i); float r = sqrt(f / 34.); float a = f * 2.39996;
        vec2 o = vec2(cos(a), sin(a) * uAspect) * r * R; vec2 p = vUv + o * max(c0, .001);
        float z = lin(texture2D(tDepth, p).x); float c = coc(p);
        float k = z > z0 - .05 ? c0 : c; // sharp things in front never smear into what is behind them
        k = smoothstep(r - .25, r + .05, max(c, k * step(z0, z)) + .02);
        vec3 t = min(texture2D(tDiffuse, p).rgb, vec3(9.));
        s += t * k; w += k;
      }
      gl_FragColor = vec4(s / w, 1.);
    }`,
};

export function createRenderer(canvas, settings) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the finishing pass owns tone and gamma
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;
  setAnisotropy(Math.min(isMobile ? 4 : 8, renderer.capabilities.getMaxAnisotropy()));

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xffc890, 0.004);
  const camera = new THREE.PerspectiveCamera(52, 1, 0.08, 1400);
  scene.add(camera);

  const sun = new THREE.DirectionalLight(0xffd0a0, 5);
  sun.castShadow = true;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.022;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 190;
  const hemi = new THREE.HemisphereLight(0xa9bfdc, 0xb9825a, 0.7);
  const fill = new THREE.DirectionalLight(0xffc79a, 0); // reflector-board fill for the close-ups
  scene.add(sun, sun.target, hemi, fill, fill.target);
  const flashes = [];
  for (let i = 0; i < 2; i++) {
    const l = new THREE.PointLight(0xffa050, 0, 14, 1.8);
    l.userData = { life: 0, max: 1, power: 0 };
    flashes.push(l);
    scene.add(l);
  }

  let composer = null;
  let bloom = null;
  let finish = null;
  let dof = null;
  let depthTex = null;
  let q = QUALITY.high;
  let width = 2;
  let height = 2;
  let scale = 1; // dynamic resolution
  let exposure = 1;
  const lightDir = new THREE.Vector3(0.5, 0.4, 0.5).normalize();
  const look = { heat: 0.6, vig: 0.55, flash: 0, hurt: 0, slow: 0, fade: 0, sepia: 0, focus: 3, dof: 0, shaft: 0.5, bloom: 0.34, grain: 0.042, fill: 0 };

  function build() {
    composer?.renderTarget1.dispose();
    composer?.renderTarget2.dispose();
    bloom?.dispose();
    dof?.material.dispose();
    finish?.material.dispose();
    depthTex?.dispose();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.ratio) * scale);
    renderer.setSize(width, height, false);
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    depthTex = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType);
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: q.samples });
    composer = new EffectComposer(renderer, rt);
    // The scene is always drawn into its own target so later passes can read its depth.
    const main = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: q.samples, depthTexture: depthTex });
    composer.renderTarget1.dispose();
    composer.renderTarget2.dispose();
    composer.renderTarget1 = main;
    composer.renderTarget2 = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType });
    composer.writeBuffer = composer.renderTarget2;
    composer.readBuffer = composer.renderTarget1;
    composer.addPass(new RenderPass(scene, camera)); // draws into readBuffer, which owns the depth texture
    dof = null;
    if (q.dof) {
      dof = new ShaderPass(Dof);
      dof.uniforms.tDepth.value = depthTex;
      dof.uniforms.uAspect.value = width / height;
      composer.addPass(dof);
    }
    bloom = null;
    if (q.bloom) {
      bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), look.bloom, 0.62, 1.05);
      bloom.highPassUniforms.smoothWidth.value = 0.6;
      const hp = bloom.materialHighPassFilter;
      hp.fragmentShader = hp.fragmentShader.replace('texture2D( tDiffuse, vUv )', 'min( texture2D( tDiffuse, vUv ), vec4( 6.0 ) )');
      composer.addPass(bloom);
    }
    finish = new ShaderPass(Finish);
    finish.material.defines = { SHAFTS: q.shafts, ...(q.bloom ? { HAZE: 1, FRINGE: 1 } : {}) };
    finish.uniforms.tDepth.value = depthTex;
    finish.uniforms.uRes.value.copy(size);
    composer.addPass(finish);
  }

  function applyQuality() {
    q = QUALITY[settings.quality] || QUALITY.high;
    if (sun.shadow.mapSize.x !== q.shadow) {
      sun.shadow.mapSize.set(q.shadow, q.shadow);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    setRange(q.range);
    build();
  }

  let range = 0;
  function setRange(r) {
    if (r === range) return;
    range = r;
    const c = sun.shadow.camera;
    c.left = c.bottom = -r;
    c.right = c.top = r;
    c.updateProjectionMatrix();
  }

  function resize() {
    width = Math.max(2, window.innerWidth);
    height = Math.max(2, window.innerHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    applyQuality();
  }

  const m = new THREE.Matrix4();
  const mi = new THREE.Matrix4();
  const snap = new THREE.Vector3();
  const sp = new THREE.Vector3();
  const vd = new THREE.Vector3();

  function setAtmosphere(p, u) {
    lightDir.copy(u.uSunDir.value);
    sun.color.set(p.light);
    sun.intensity = p.power;
    hemi.color.set(p.hemiSky);
    hemi.groundColor.set(p.hemiGround);
    hemi.intensity = p.hemi;
    scene.fog.color.setRGB(...p.haze.map((v, i) => v * [0.74, 0.78, 0.86][i]));
    scene.fog.density = p.fog + (Math.round(THREE.MathUtils.radToDeg(p.az)) + 360) % 360;
    exposure = p.exposure;
    m.lookAt(lightDir, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
    mi.copy(m).invert();
  }

  /** Keep the shadow box on the action, snapped to texels so edges never crawl. */
  function focusLights(p, r = q.range) {
    setRange(r);
    const texel = (range * 2) / sun.shadow.mapSize.x;
    snap.copy(p).applyMatrix4(mi);
    snap.x = Math.round(snap.x / texel) * texel;
    snap.y = Math.round(snap.y / texel) * texel;
    snap.applyMatrix4(m);
    sun.target.position.copy(snap);
    sun.position.copy(snap).addScaledVector(lightDir, 95);
  }

  function flash(pos, color = 0xffa050, power = 30, life = 0.09) {
    const l = flashes[0].userData.life <= flashes[1].userData.life ? flashes[0] : flashes[1];
    l.position.copy(pos);
    l.color.set(color);
    l.userData.life = l.userData.max = life;
    l.userData.power = power;
  }

  function tick(dt) {
    for (const l of flashes) {
      l.userData.life = Math.max(0, l.userData.life - dt);
      l.intensity = l.userData.power * (l.userData.life / l.userData.max) ** 2;
    }
    finish.uniforms.uT.value = (finish.uniforms.uT.value + dt) % 600;
  }

  let odd = false;
  function render() {
    // small screens redraw the shadows every other frame; nobody has ever noticed
    odd = !odd;
    renderer.shadowMap.autoUpdate = q.shadowEvery === 1 || odd;
    const F = finish.uniforms;
    F.uNear.value = camera.near;
    F.uFar.value = camera.far;
    F.uExp.value = exposure;
    F.uHeat.value = look.heat;
    F.uVig.value = look.vig;
    F.uFlash.value = look.flash;
    F.uHurt.value = look.hurt;
    F.uSlow.value = look.slow;
    F.uFade.value = look.fade;
    F.uSepia.value = look.sepia;
    F.uShaft.value = look.shaft;
    F.uGrain.value = settings.grain ? look.grain : 0;
    F.uSunCol.value.copy(sun.color);
    camera.updateMatrixWorld();
    camera.getWorldDirection(vd);
    sp.copy(camera.position).addScaledVector(lightDir, 500).project(camera);
    F.uSun.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5, Math.max(0, vd.dot(lightDir)) ** 1.5);
    if (vd.dot(lightDir) <= 0.05) F.uSun.value.z = 0;
    fill.intensity = look.fill;
    if (look.fill) {
      fill.target.position.copy(camera.position).addScaledVector(vd, 4);
      fill.position.copy(camera.position).add(snap.set(0, -0.4, 0));
    }
    if (dof) {
      dof.enabled = look.dof > 0.01;
      dof.uniforms.uFocus.value = look.focus;
      dof.uniforms.uAmount.value = look.dof;
      dof.uniforms.uNear.value = camera.near;
      dof.uniforms.uFar.value = camera.far;
    }
    if (bloom) bloom.strength = look.bloom;
    renderer.info.reset();
    composer.readBuffer = composer.renderTarget1; // the target that owns the depth texture
    composer.writeBuffer = composer.renderTarget2;
    composer.render();
  }

  // Dynamic resolution: trade pixels for a steady frame rate, slowly and rarely.
  let slowT = 0;
  let fastT = 0;
  function governor(dt) {
    if (!isMobile && settings.quality === 'high') return;
    if (dt > 1 / 40) { slowT += dt; fastT = 0; } else if (dt < 1 / 56) { fastT += dt; slowT = Math.max(0, slowT - dt); }
    if (slowT > 1.4 && scale > 0.62) {
      scale = Math.max(0.62, scale - 0.12);
      slowT = 0;
      build();
    } else if (fastT > 14 && scale < 1) {
      scale = Math.min(1, scale + 0.08);
      fastT = 0;
      build();
    }
  }

  window.addEventListener('resize', resize);
  resize();
  return {
    renderer, scene, camera, sun, hemi, look, lightDir, setAtmosphere, focusLights, flash, tick, render, resize, applyQuality, governor,
    get quality() { return q; },
    get width() { return width; },
    get height() { return height; },
    get scale() { return scale; },
  };
}
