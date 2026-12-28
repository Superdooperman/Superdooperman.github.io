// WebGL2 renderer, post chain, light rig and procedural image-based lighting.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { initTextures } from './textures.js';

const QUALITY = {
  high: { ratio: 2, samples: 4, shadow: 2048, composer: true },
  medium: { ratio: 1.5, samples: 2, shadow: 1024, composer: true },
  low: { ratio: 1, samples: 0, shadow: 0, composer: false },
};

export function createRenderer(canvas, settings) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 1);
  renderer.info.autoReset = false;
  initTextures(renderer);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 1, 60000);
  scene.add(camera);

  // Light rig. The light count never changes, so materials never recompile mid-fight.
  const sun = new THREE.DirectionalLight(0xfff1dc, 4.2);
  sun.castShadow = true;
  const sc = sun.shadow.camera;
  sc.near = 10;
  sc.far = 900;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.12;
  const rim = new THREE.DirectionalLight(0x7fb4ff, 1.4);
  const hemi = new THREE.HemisphereLight(0x8fb6e8, 0x4b443c, 0.55);
  scene.add(sun, sun.target, rim, rim.target, hemi);
  const flashes = [];
  for (let i = 0; i < 3; i++) {
    const l = new THREE.PointLight(0xffa550, 0, 420, 1.6);
    l.userData.life = 0;
    flashes.push(l);
    scene.add(l);
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;

  let composer = null;
  let bloom = null;
  let width = 2;
  let height = 2;
  let q = QUALITY.high;
  let bloomBase = 0.55;

  function buildComposer() {
    if (composer) {
      composer.renderTarget1.dispose();
      composer.renderTarget2.dispose();
      bloom?.dispose();
      composer = null;
      bloom = null;
    }
    if (!q.composer && !settings.bloom) return;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: q.samples });
    composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(width, height);
    composer.addPass(new RenderPass(scene, camera));
    if (settings.bloom) {
      bloom = new UnrealBloomPass(new THREE.Vector2(width, height), bloomBase, 0.6, 1.25);
      bloom.highPassUniforms.smoothWidth.value = 0.5;
      // Cap highlights feeding the blur so a chrome glint sparkles instead of whiting out the frame.
      const hp = bloom.materialHighPassFilter;
      hp.fragmentShader = hp.fragmentShader.replace('texture2D( tDiffuse, vUv )', 'min( texture2D( tDiffuse, vUv ), vec4( 7.0 ) )');
      composer.addPass(bloom);
    }
    composer.addPass(new OutputPass());
  }

  function applyQuality() {
    q = QUALITY[settings.quality] || QUALITY.high;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.ratio));
    renderer.setSize(width, height, false);
    const on = q.shadow > 0;
    if (renderer.shadowMap.enabled !== on) {
      renderer.shadowMap.enabled = on;
      scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
    }
    if (on && sun.shadow.mapSize.x !== q.shadow) {
      sun.shadow.mapSize.set(q.shadow, q.shadow);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    buildComposer();
  }

  function resize() {
    width = Math.max(2, window.innerWidth);
    height = Math.max(2, window.innerHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    applyQuality();
  }

  /** Builds an image-based light from an emissive mini scene: sun, Earth, ground and sky. */
  function setEnvironment(o) {
    const s = new THREE.Scene();
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        sunDir: { value: o.sunDir },
        sunCol: { value: new THREE.Color(o.sunColor ?? 0xfff0dc) },
        earthDir: { value: o.earthDir || new THREE.Vector3(0, -1, 0) },
        earthCol: { value: new THREE.Color(o.earthColor ?? 0x3f86ff) },
        sky: { value: new THREE.Color(o.sky ?? 0x0a1020) },
        horizon: { value: new THREE.Color(o.horizon ?? 0x1a2233) },
        ground: { value: new THREE.Color(o.ground ?? 0x6a655e) },
        k: { value: new THREE.Vector3(o.sunPower ?? 16, o.earthPower ?? 2.4, o.groundPower ?? 0.6) },
        strips: { value: o.strips ?? 0 },
        stripCol: { value: new THREE.Color(o.stripColor ?? 0xffa040) },
      },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 sunDir,sunCol,earthDir,earthCol,sky,horizon,ground,k,stripCol; uniform float strips;
        void main(){ vec3 n = normalize(d); vec3 c = mix(horizon, sky, smoothstep(0.,.6,n.y));
          c = mix(c, ground*k.z*(.35+.65*smoothstep(-.2,.9,dot(n*vec3(1.,-1.,1.),sunDir))), smoothstep(.04,-.06,n.y));
          c += sunCol*k.x*smoothstep(.972,.992,dot(n,sunDir)); c += sunCol*k.x*.03*pow(max(dot(n,sunDir),0.),14.);
          float e = dot(n,normalize(earthDir)); c += earthCol*k.y*(smoothstep(.86,.93,e)+.18*pow(max(e,0.),5.));
          float s = smoothstep(.93,.985,abs(sin(n.z*7.)))*smoothstep(.95,.4,abs(n.y)); c += stripCol*strips*s;
          gl_FragColor = vec4(c,1.); }`,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat);
    s.add(mesh);
    const rt = pmrem.fromScene(s, 0.012, 0.1, 50);
    envRT?.dispose();
    envRT = rt;
    scene.environment = rt.texture;
    scene.environmentIntensity = o.intensity ?? 1;
    mat.dispose();
    mesh.geometry.dispose();
  }

  const lightDir = new THREE.Vector3(0.5, 0.6, 0.4).normalize();
  const rimDir = new THREE.Vector3(-0.5, 0.3, 0.6).normalize();
  const snap = new THREE.Vector3();
  const bx = new THREE.Vector3();
  const by = new THREE.Vector3();
  const bz = new THREE.Vector3();
  const lm = new THREE.Matrix4();
  const lmi = new THREE.Matrix4();

  function setLights(o) {
    lightDir.copy(o.sunDir).normalize();
    rimDir.copy(o.rimDir || lightDir.clone().multiplyScalar(-1).setY(0.35)).normalize();
    sun.color.set(o.sunColor ?? 0xfff1dc);
    sun.intensity = o.sun ?? 4.2;
    rim.color.set(o.rimColor ?? 0x7fb4ff);
    rim.intensity = o.rim ?? 1.4;
    hemi.color.set(o.hemiSky ?? 0x8fb6e8);
    hemi.groundColor.set(o.hemiGround ?? 0x4b443c);
    hemi.intensity = o.hemi ?? 0.55;
    renderer.toneMappingExposure = o.exposure ?? 1;
    bloomBase = o.bloom ?? 0.55;
    if (bloom) bloom.strength = bloomBase;
    const r = o.shadowRange ?? 130;
    sc.left = sc.bottom = -r;
    sc.right = sc.top = r;
    sc.updateProjectionMatrix();
    lm.lookAt(lightDir, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
    lmi.copy(lm).invert();
  }

  /** Keep the shadow frustum centred on the action, snapped to texels so edges don't crawl. */
  function focusLights(p) {
    const texel = ((sc.right - sc.left) / (sun.shadow.mapSize.x || 1024)) * 2;
    snap.copy(p).applyMatrix4(lmi);
    snap.x = Math.round(snap.x / texel) * texel;
    snap.y = Math.round(snap.y / texel) * texel;
    snap.applyMatrix4(lm);
    sun.target.position.copy(snap);
    sun.position.copy(snap).addScaledVector(lightDir, 450);
    // The rim follows the lens: high behind the camera's shoulder, so the hero ship always reads.
    camera.matrixWorld.extractBasis(bx, by, bz);
    snap.copy(rimDir).multiplyScalar(0.55).addScaledVector(bz, 0.75).addScaledVector(by, 0.75).addScaledVector(bx, 0.35).normalize();
    rim.target.position.copy(p);
    rim.position.copy(p).addScaledVector(snap, 200);
  }

  function flash(pos, color, power, life = 0.35) {
    let best = flashes[0];
    for (const l of flashes) if (l.userData.life < best.userData.life) best = l;
    best.position.copy(pos);
    best.color.set(color);
    best.userData.life = best.userData.max = life;
    best.userData.power = power;
  }

  function tick(dt) {
    for (const l of flashes) {
      l.userData.life = Math.max(0, l.userData.life - dt);
      const k = l.userData.max ? l.userData.life / l.userData.max : 0;
      l.intensity = (l.userData.power || 0) * k * k;
    }
  }

  function render() {
    renderer.info.reset();
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }

  window.addEventListener('resize', resize);
  resize();

  return {
    renderer, scene, camera, sun, rim, hemi, lightDir,
    setEnvironment, setLights, focusLights, flash, tick, render, resize, applyQuality,
    get width() { return width; },
    get height() { return height; },
    get bloomEnabled() { return !!bloom; },
    setBloomBoost(k) { if (bloom) bloom.strength = bloomBase * k; },
  };
}
