// Procedural PBR textures. Aircraft skins, insignia and armour plating are painted on canvases;
// regolith, Earth, clouds, sky and smoke are baked once on the GPU.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { mulberry } from './noise.js';

let renderer = null;
let maxAniso = 4;
const cache = new Map();

export function initTextures(r) {
  renderer = r;
  maxAniso = Math.min(8, r.capabilities.getMaxAnisotropy());
}

function memo(key, build) {
  if (!cache.has(key)) cache.set(key, build());
  return cache.get(key);
}

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function tex(c, { srgb = false, repeat = false, flipY = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.flipY = flipY;
  t.anisotropy = maxAniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------------------------------------------------------------- GLSL shared by the bakes

export const GLSL_NOISE = /* glsl */ `
float h31(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n3(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(mix(h31(i), h31(i+vec3(1,0,0)), f.x), mix(h31(i+vec3(0,1,0)), h31(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)), h31(i+vec3(1,0,1)), f.x), mix(h31(i+vec3(0,1,1)), h31(i+vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm3(vec3 p, int oct){ float s = 0., a = .5, n = 0.; for (int i = 0; i < 9; i++){ if (i >= oct) break; s += a*n3(p); n += a; a *= .5; p = p*2.03 + vec3(17.1, 9.2, 4.7); } return s/n; }
`;

// Development pages can shrink the bakes for software GPUs.
const BAKE = globalThis.__MA_BAKE__ || 1;

function bake(w, h, fragment, uniforms = {}, { srgb = false, wrap = true, type = THREE.UnsignedByteType } = {}) {
  w = Math.round(w * BAKE);
  h = Math.round(h * BAKE);
  const rt = new THREE.WebGLRenderTarget(w, h, {
    type,
    format: THREE.RGBAFormat,
    colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
    wrapT: wrap === true ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
    depthBuffer: false,
    anisotropy: maxAniso,
  });
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 vUv;\n${GLSL_NOISE}\n${fragment}`,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  });
  const quad = new FullScreenQuad(mat);
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  quad.render(renderer);
  renderer.setRenderTarget(prev);
  quad.dispose();
  mat.dispose();
  return rt.texture;
}

// ---------------------------------------------------------------- Regolith

const REGOLITH = /* glsl */ `
float ph(vec2 p, float per){ return h21(mod(p, per) + 7.3); }
float pn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(ph(i,per), ph(i+vec2(1,0),per), f.x), mix(ph(i+vec2(0,1),per), ph(i+vec2(1,1),per), f.x), f.y); }
float pf(vec2 uv, float per, int oct){ float s=0., a=.5, n=0.; for(int i=0;i<7;i++){ if(i>=oct) break; s += a*pn(uv*per, per); n += a; a *= .55; per *= 2.; } return s/n; }
float craters(vec2 uv, float per, float density, float soft){
  vec2 p = uv*per, i = floor(p), f = fract(p); float h = 0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 g = vec2(float(x), float(y)); vec2 c = mod(i+g, per);
    vec2 r = h22(c + per*3.7); float on = step(1.-density, h21(c + per*1.3 + 4.));
    float rad = mix(.12, .42, r.x*r.x + .02);
    float d = length(g + .25 + r*.5 - f) / rad;
    float bowl = smoothstep(1., .15, d); float rim = exp(-pow((d-1.05)*soft, 2.));
    h += on * rad * (rim*.42 - bowl*.95);
  }
  return h;
}
float H(vec2 uv){
  float h = pf(uv, 6., 7) * .85;
  h += craters(uv, 4., .55, 4.) * .55;
  h += craters(uv, 11., .6, 4.) * .26;
  h += craters(uv, 29., .6, 3.5) * .11;
  h += craters(uv, 71., .5, 3.) * .045;
  return h;
}`;

export function regolith() {
  return memo('regolith', () => {
    const size = 1024;
    const map = bake(size, size, `${REGOLITH}
      void main(){
        float h = H(vUv); float n = pf(vUv, 9., 6); float g = pf(vUv + .37, 90., 3);
        float ej = smoothstep(.35, .75, h);
        vec3 c = mix(vec3(.30,.285,.27), vec3(.62,.60,.57), clamp(h*.8 + n*.35 - .1, 0., 1.));
        c *= .8 + .34*g; c += ej*.05;
        c = mix(c, c*vec3(1.05,1.,.93), n);
        gl_FragColor = vec4(c, 1.);
      }`, {}, { srgb: true });
    const normal = bake(size, size, `${REGOLITH}
      void main(){
        float e = 1./${size}.; float h = H(vUv), hx = H(vUv+vec2(e,0.)), hy = H(vUv+vec2(0.,e));
        float g = 26.;
        gl_FragColor = vec4(normalize(vec3((h-hx)*g, (h-hy)*g, .32))*.5+.5, 1.);
      }`);
    return { map, normal };
  });
}

/** Whole-globe Moon albedo (rgb) with relief height in alpha. */
export function moonGlobe() {
  return memo('moonGlobe', () => bake(2048, 1024, `
    float cr(vec3 d, float s, float seed){ vec3 p = d*s, i = floor(p), f = fract(p); float h = 0.;
      for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec3 g = vec3(float(x),float(y),float(z)); vec3 q = i+g+seed;
        float a = h31(q), b = h31(q+11.), c = h31(q+23.), r = .16 + .34*h31(q+37.);
        float k = length(g + vec3(a,b,c) - f)/r; h += r*(exp(-pow((k-1.)*4.5,2.))*.55 - smoothstep(1.,.3,k)*.8); }
      return h; }
    void main(){
      float lo = (vUv.x-.5)*6.2831853, la = (vUv.y-.5)*3.14159265;
      vec3 d = vec3(cos(la)*cos(lo), sin(la), cos(la)*sin(lo));
      float mare = smoothstep(.44,.6, fbm3(d*1.7+3., 6));
      float h = fbm3(d*14., 6)*.5 + cr(d, 5., 2.)*.5 + cr(d, 13., 9.)*.35 + cr(d, 31., 17.)*.2 + cr(d, 70., 5.)*.1;
      vec3 c = mix(vec3(.54,.52,.49), vec3(.25,.245,.25), mare) * (.72 + h*.75);
      gl_FragColor = vec4(c, clamp(h*.6+.35, 0., 1.));
    }`, {}, { srgb: true }));
}

// ---------------------------------------------------------------- Earth

// Coarse coastlines as [lon, lat, ...]; the bake adds fractal detail.
const LAND = [
  [-168, 66, -156, 71, -130, 70, -110, 73, -95, 72, -82, 73, -82, 67, -94, 60, -92, 57, -82, 55, -79, 52, -78, 58, -78, 62, -68, 60, -64, 58, -56, 52, -60, 47, -66, 44, -70, 42, -74, 40, -76, 35, -81, 31, -80, 25, -83, 29, -90, 30, -97, 27, -97, 21, -91, 19, -87, 21, -88, 16, -83, 15, -83, 10, -78, 8, -80, 7, -86, 11, -94, 16, -105, 20, -110, 24, -114, 31, -109, 24, -115, 30, -121, 35, -124, 41, -124, 48, -131, 55, -140, 60, -150, 60, -158, 57, -164, 55, -158, 59, -165, 61],
  [-78, 8, -72, 12, -62, 10, -52, 5, -50, 0, -44, -3, -35, -6, -38, -13, -41, -22, -48, -27, -54, -34, -58, -38, -65, -42, -66, -47, -69, -52, -68, -55, -74, -52, -75, -45, -73, -37, -71, -30, -70, -18, -76, -14, -81, -6, -80, 1],
  [-17, 15, -16, 21, -10, 29, -6, 35, 3, 37, 10, 37, 11, 33, 20, 31, 32, 31, 35, 27, 38, 20, 43, 12, 51, 12, 48, 5, 40, -4, 40, -14, 35, -20, 35, -24, 31, -30, 26, -34, 18, -34, 15, -27, 12, -17, 13, -7, 9, 0, 9, 4, 4, 6, -5, 5, -8, 4, -13, 9],
  [-9, 37, -9, 43, -2, 44, -1, 47, -4, 48, 2, 51, 8, 54, 9, 57, 12, 54, 20, 55, 24, 59, 29, 60, 22, 60, 21, 64, 25, 66, 18, 61, 17, 57, 13, 56, 10, 59, 5, 59, 6, 63, 15, 69, 26, 71, 41, 67, 34, 65, 44, 66, 60, 69, 70, 73, 85, 74, 104, 78, 114, 74, 140, 73, 160, 70, 180, 69, 180, 65, 170, 60, 163, 58, 161, 53, 156, 51, 156, 58, 163, 62, 150, 59, 137, 54, 141, 52, 140, 47, 132, 43, 128, 40, 129, 35, 126, 35, 125, 39, 118, 39, 122, 37, 119, 34, 122, 30, 118, 24, 109, 21, 106, 18, 109, 12, 105, 9, 100, 13, 100, 7, 104, 1, 100, 6, 98, 9, 98, 16, 94, 16, 91, 22, 87, 21, 80, 15, 80, 10, 77, 8, 73, 16, 72, 21, 67, 25, 57, 26, 50, 30, 48, 30, 51, 25, 56, 25, 60, 22, 52, 16, 44, 13, 39, 21, 35, 28, 34, 31, 36, 36, 27, 37, 27, 41, 41, 41, 38, 46, 31, 46, 28, 42, 23, 40, 22, 37, 19, 42, 13, 45, 18, 40, 16, 38, 12, 42, 8, 44, 3, 42, 0, 39, -2, 37],
  [114, -22, 122, -18, 129, -15, 131, -12, 137, -12, 136, -15, 140, -17, 142, -11, 146, -19, 153, -26, 151, -33, 147, -38, 140, -37, 135, -34, 129, -32, 123, -34, 115, -34],
  [-45, 60, -52, 65, -54, 70, -60, 76, -70, 78, -60, 82, -35, 83, -20, 80, -20, 73, -25, 70, -38, 66],
  [-180, -90, -180, -78, -150, -77, -120, -74, -95, -73, -75, -72, -60, -64, -58, -64, -62, -74, -40, -78, -15, -72, 15, -70, 50, -67, 80, -67, 115, -66, 145, -67, 170, -72, 180, -78, 180, -90],
  [130, 32, 131, 34, 136, 36, 140, 40, 141, 45, 145, 43, 141, 41, 141, 36, 136, 33],
  [-5, 50, 1, 51, 1, 53, -2, 56, -3, 59, -6, 57, -3, 54, -5, 52], [-10, 52, -6, 52, -6, 55, -10, 54],
  [109, 1, 112, 3, 117, 7, 119, 5, 117, 0, 114, -4, 110, -2], [95, 5, 104, -2, 106, -6, 101, -3], [106, -6, 114, -7, 114, -9, 106, -7],
  [131, -1, 141, -3, 147, -6, 150, -10, 143, -8, 138, -8, 133, -4], [119, 1, 125, 1, 121, -1, 123, -5, 120, -5],
  [120, 18, 122, 18, 124, 12, 126, 7, 122, 7, 120, 14], [44, -16, 50, -15, 47, -25, 44, -24],
  [173, -35, 178, -38, 175, -42, 167, -46, 171, -42, 175, -39], [-24, 65, -14, 66, -14, 64, -22, 63], [-85, 22, -75, 20, -80, 23],
  [-90, 66, -62, 66, -72, 73, -90, 73], [-95, 77, -65, 82, -90, 82],
];

export function earthMaps() {
  return memo('earth', () => {
    const c = canvas(1024, 512);
    const g = c.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, 1024, 512);
    g.fillStyle = '#fff';
    for (const p of LAND) {
      g.beginPath();
      for (let i = 0; i < p.length; i += 2) {
        const x = ((p[i] + 180) / 360) * 1024;
        const y = ((90 - p[i + 1]) / 180) * 512;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.fill();
    }
    g.fillStyle = '#000';
    for (const [lon, lat, rx, ry] of [[51, 42, 4, 5], [-86, 45, 6, 3], [34, 43, 6, 2.2]]) {
      g.beginPath();
      g.ellipse(((lon + 180) / 360) * 1024, ((90 - lat) / 180) * 512, rx * 2.8, ry * 2.8, 0, 0, 7);
      g.fill();
    }
    const mask = new THREE.CanvasTexture(c);
    mask.wrapS = THREE.RepeatWrapping;
    const u = { mask: { value: mask } };
    const day = bake(2048, 1024, `
      uniform sampler2D mask;
      float land(vec2 uv){ float s=0.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++) s += texture2D(mask, uv + vec2(float(x)*.0021, float(y)*.0042)).r; return s/25.; }
      void main(){
        float lo = (vUv.x-.5)*6.2831853, la = (vUv.y-.5)*3.14159265;
        vec3 d = vec3(cos(la)*cos(lo), sin(la), cos(la)*sin(lo));
        float n = fbm3(d*9., 7), f = fbm3(d*34.+5., 5);
        float l = land(vUv) + (n-.5)*.75 + (f-.5)*.28;
        float isL = smoothstep(.47,.53,l);
        float lat = abs(la)*57.2958 + (n-.5)*16.;
        float relief = fbm3(d*22.+9., 6);
        float dry = smoothstep(.42,.62, fbm3(d*4.+20., 5)) * smoothstep(8.,16.,lat)*smoothstep(44.,30.,lat);
        vec3 forest = mix(vec3(.022,.075,.020), vec3(.07,.13,.035), relief);
        vec3 desert = mix(vec3(.46,.31,.15), vec3(.30,.19,.09), relief);
        vec3 taiga = mix(vec3(.06,.085,.04), vec3(.16,.15,.10), relief);
        vec3 lc = mix(forest, desert, dry);
        lc = mix(lc, taiga, smoothstep(38.,54.,lat));
        lc = mix(lc, vec3(.80,.85,.9), smoothstep(62.,72.,lat));
        lc *= .65 + relief*.75;
        float shelf = smoothstep(.12,.47,l);
        vec3 sea = mix(vec3(.004,.022,.075), vec3(.012,.10,.17), shelf*shelf);
        sea = mix(sea, vec3(.7,.78,.85), smoothstep(74.,80.,lat));
        vec3 col = mix(sea, lc, isL);
        float pop = smoothstep(.52,.75, fbm3(d*16.+40., 4)) * smoothstep(62.,48.,lat) * (1.-dry*.8);
        float spark = pow(h31(floor(d*330.)), 7.);
        float coast = smoothstep(.75,.5,l);
        float city = isL * (pop*(.25+spark*1.6) + spark*.55*coast) * (1. - smoothstep(58.,66.,lat));
        gl_FragColor = vec4(col, clamp(city, 0., 1.));
      }`, u, { srgb: true, wrap: 'x' });
    const clouds = bake(2048, 1024, `
      void main(){
        float lo = (vUv.x-.5)*6.2831853, la = (vUv.y-.5)*3.14159265;
        vec3 d = vec3(cos(la)*cos(lo), sin(la)*1.6, cos(la)*sin(lo));
        vec3 w = vec3(fbm3(d*3.,4), fbm3(d*3.+7.,4), fbm3(d*3.+13.,4)) - .5;
        float a = fbm3(d*4.2 + w*2.2, 7), b = fbm3(d*13. + w*3.5, 6);
        float band = .5 + .5*cos(la*7.) * .35;
        float c = smoothstep(.47,.72, a*.72 + b*.36 + (band-.5)*.16);
        c = pow(c, 1.15);
        gl_FragColor = vec4(c, b, a, 1.);
      }`, {}, { wrap: 'x' });
    return { day, clouds };
  });
}

/** Deep-sky dome: dust band, nebula tint and unresolved star haze. */
export function nebula() {
  return memo('nebula', () => bake(2048, 1024, `
    void main(){
      float lo = (vUv.x-.5)*6.2831853, la = (vUv.y-.5)*3.14159265;
      vec3 d = vec3(cos(la)*cos(lo), sin(la), cos(la)*sin(lo));
      vec3 ax = normalize(vec3(.35,.8,.45)); float b = dot(d, ax);
      vec3 w = vec3(fbm3(d*2.,5), fbm3(d*2.+5.,5), fbm3(d*2.+9.,5)) - .5;
      float neb = fbm3(d*3.+w*2.4, 7), fil = fbm3(d*7.+w*4.+30., 7);
      float band = exp(-pow((b + (neb-.5)*.4)*3.1, 2.));
      float dust = smoothstep(.42,.66, fil) * exp(-pow(b*5., 2.));
      vec3 c = vec3(.0022,.0030,.0062);
      c += band * mix(vec3(.030,.034,.062), vec3(.085,.058,.045), smoothstep(.4,.65,neb)) * (.45+fil);
      c *= 1. - dust*.82;
      c += pow(smoothstep(.52,.8,neb),2.) * vec3(.05,.014,.045) * smoothstep(.7,0.,abs(b+.25));
      c += pow(smoothstep(.55,.85,fil),2.) * vec3(.008,.035,.06);
      gl_FragColor = vec4(c + (h21(vUv*4096.)-.5)*.0012, 1.);
    }`, {}, { srgb: true, wrap: 'x' }));
}

/** 2x2 atlas of billows: r density, g erosion noise, ba surface normal. */
export function puffs() {
  return memo('puffs', () => bake(1024, 1024, `
    float D(vec2 p, float s){ float r = length(p); vec3 q = vec3(p*2.1, s*9.3);
      float n = fbm3(q + (fbm3(q*1.7+4.,4)-.5)*1.4, 6);
      return clamp((1.-r*1.12)*1.25 + (n-.5)*1.25*smoothstep(0.,.55,r+.25), 0., 1.) * smoothstep(1.,.78,r); }
    void main(){
      vec2 t = vUv*2.; vec2 id = floor(t); vec2 p = fract(t)*2.-1.; float s = id.x + id.y*2. + 1.;
      float d = D(p, s), e = .03; float dx = D(p+vec2(e,0.), s)-d, dy = D(p+vec2(0.,e), s)-d;
      vec3 n = normalize(vec3(-dx*5. + p.x*.55, -dy*5. + p.y*.55, .7));
      float er = fbm3(vec3(p*3.3, s*5.+2.), 6);
      gl_FragColor = vec4(smoothstep(.0,.75,d), smoothstep(.22,.78,er), n.xy*.5+.5);
    }`, {}, { wrap: false }));
}

// ---------------------------------------------------------------- Canvas helpers

export function starBar(g, x, y, r, rot = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  const navy = '#0d1d3a';
  g.fillStyle = navy;
  g.fillRect(-r * 2.12, -r * 0.62, r * 4.24, r * 0.98);
  g.beginPath();
  g.arc(0, 0, r * 1.13, 0, 7);
  g.fill();
  g.fillStyle = '#e6e9ec';
  g.fillRect(-r * 2, -r * 0.5, r * 4, r * 0.74);
  g.fillStyle = navy;
  g.beginPath();
  g.arc(0, 0, r, 0, 7);
  g.fill();
  g.fillStyle = '#eef1f3';
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? r * 0.382 : r * 0.98;
    g.lineTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  g.fill();
  g.restore();
}

/** Moon Axis mark: a white-edged black cross carrying the red crescent. */
export function axisMark(g, x, y, r, { cross = true, red = '#d81e2c', ground = '#e9e4da' } = {}) {
  g.save();
  g.translate(x, y);
  if (cross) {
    const a = r * 0.34;
    for (const [c, w] of [['#e9e4da', a + r * 0.12], ['#0b0b0e', a]]) {
      g.fillStyle = c;
      g.fillRect(-r * 1.5, -w, r * 3, w * 2);
      g.fillRect(-w, -r * 1.5, w * 2, r * 3);
    }
  }
  g.fillStyle = ground;
  g.beginPath();
  g.arc(0, 0, r * 0.94, 0, 7);
  g.fill();
  crescent(g, 0, 0, r * 0.74, red);
  g.restore();
}

export function crescent(g, x, y, r, color) {
  g.save();
  g.translate(x, y);
  g.rotate(-0.35);
  g.fillStyle = color;
  g.beginPath();
  g.arc(0, 0, r, 0.62, Math.PI * 2 - 0.62);
  g.arc(r * 0.42, 0, r * 0.74, Math.PI * 2 - 0.95, 0.95, true);
  g.fill();
  g.restore();
}

/** Three synchronised canvases: albedo, bump, and roughness(G)/metalness(B). */
class Painter {
  /** w/h are virtual paint units; k scales the real pixel size. */
  constructor(w, h, seed, k = 1) {
    this.w = w;
    this.h = h;
    this.rnd = mulberry(seed);
    this.c = canvas(w * k, h * k);
    this.b = canvas(w * k, h * k);
    this.o = canvas(w * k, h * k);
    this.a = this.c.getContext('2d');
    this.bg = this.b.getContext('2d');
    this.og = this.o.getContext('2d');
    for (const g of [this.a, this.bg, this.og]) g.scale(k, k);
    this.bg.fillStyle = '#808080';
    this.bg.fillRect(0, 0, w, h);
  }

  orm(rough, metal, x = 0, y = 0, w = this.w, h = this.h, alpha = 1) {
    this.og.fillStyle = `rgba(0,${Math.round(rough * 255)},${Math.round(metal * 255)},${alpha})`;
    this.og.fillRect(x, y, w, h);
  }

  seam(x0, y0, x1, y1, w = 2, dark = 0.5) {
    const { a, bg, og } = this;
    const line = (g, s, lw, ox = 0, oy = 0) => {
      g.strokeStyle = s;
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(x0 + ox, y0 + oy);
      g.lineTo(x1 + ox, y1 + oy);
      g.stroke();
    };
    line(a, `rgba(4,8,14,${dark})`, w);
    line(a, 'rgba(255,255,255,0.09)', w * 0.6, w * 0.8, w * 0.8);
    line(bg, '#2a2a2a', w * 1.2);
    line(og, 'rgba(0,210,40,0.8)', w);
  }

  rivets(x0, y0, x1, y1, gap = 11, r = 1.3) {
    const { a, bg } = this;
    const L = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.floor(L / gap));
    a.fillStyle = 'rgba(5,9,15,0.34)';
    bg.fillStyle = '#c8c8c8';
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      const y = y0 + ((y1 - y0) * i) / n;
      a.beginPath();
      a.arc(x + 0.5, y + 0.6, r, 0, 7);
      a.fill();
      bg.beginPath();
      bg.arc(x, y, r, 0, 7);
      bg.fill();
    }
    a.fillStyle = 'rgba(255,255,255,0.13)';
    for (let i = 0; i <= n; i++) {
      a.beginPath();
      a.arc(x0 + ((x1 - x0) * i) / n - 0.5, y0 + ((y1 - y0) * i) / n - 0.5, r * 0.6, 0, 7);
      a.fill();
    }
  }

  blotch(n, colors, rmin, rmax, alpha) {
    const { a, rnd } = this;
    for (let i = 0; i < n; i++) {
      const x = rnd() * this.w;
      const y = rnd() * this.h;
      const r = rmin + rnd() * (rmax - rmin);
      const g = a.createRadialGradient(x, y, 0, x, y, r);
      const c = colors[(rnd() * colors.length) | 0];
      g.addColorStop(0, `rgba(${c},${alpha})`);
      g.addColorStop(1, `rgba(${c},0)`);
      a.fillStyle = g;
      a.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  streak(x, y, len, w, color, alpha) {
    const g = this.a.createLinearGradient(x, 0, x + len, 0);
    g.addColorStop(0, `rgba(${color},${alpha})`);
    g.addColorStop(1, `rgba(${color},0)`);
    this.a.fillStyle = g;
    this.a.beginPath();
    this.a.moveTo(x, y - w * 0.4);
    this.a.lineTo(x + len, y - w);
    this.a.lineTo(x + len, y + w);
    this.a.lineTo(x, y + w * 0.4);
    this.a.fill();
  }

  chips(n, x, y, w, h) {
    const { a, og, rnd } = this;
    for (let i = 0; i < n; i++) {
      const px = x + rnd() * w;
      const py = y + rnd() * h;
      const s = 0.8 + rnd() * 3.2;
      a.fillStyle = `rgba(190,198,206,${0.35 + rnd() * 0.5})`;
      a.fillRect(px, py, s * (1 + rnd()), s * 0.7);
      og.fillStyle = 'rgba(0,70,235,0.9)';
      og.fillRect(px, py, s * (1 + rnd()), s * 0.7);
    }
  }

  material(opts = {}) {
    const repeat = !!opts.repeat;
    const orm = tex(this.o, { repeat });
    return new THREE.MeshStandardMaterial({
      map: tex(this.c, { srgb: true, repeat }),
      bumpMap: tex(this.b, { repeat }),
      bumpScale: opts.bump ?? 1.4,
      roughnessMap: orm,
      metalnessMap: orm,
      roughness: 1,
      metalness: 1,
      envMapIntensity: opts.env ?? 1.15,
      ...(opts.extra || {}),
    });
  }
}

// ---------------------------------------------------------------- Aircraft skins

const rgb = (hex) => {
  const c = parseInt(hex.slice(1), 16);
  return `${c >> 16},${(c >> 8) & 255},${c & 255}`;
};

/**
 * Fuselage canvas: x runs nose to tail, y runs around the body
 * (0 belly, 1/4 starboard flank, 1/2 spine, 3/4 port flank).
 */
function paintFuselage(s) {
  const W = 1024;
  const H = 1024;
  const p = new Painter(W, H, s.seed, s.res ?? 0.5);
  const { a, rnd } = p;
  const g = a.createLinearGradient(0, 0, 0, H);
  const soft = s.soft ?? 0.05;
  g.addColorStop(0, s.belly);
  g.addColorStop(0.17 - soft, s.belly);
  g.addColorStop(0.17 + soft, s.side);
  g.addColorStop(0.31 - soft, s.side);
  g.addColorStop(0.31 + soft, s.top);
  g.addColorStop(0.69 - soft, s.top);
  g.addColorStop(0.69 + soft, s.side);
  g.addColorStop(0.83 - soft, s.side);
  g.addColorStop(0.83 + soft, s.belly);
  g.addColorStop(1, s.belly);
  a.fillStyle = g;
  a.fillRect(0, 0, W, H);
  p.orm(s.rough ?? 0.42, s.metal ?? 0.35);
  if (s.mottle) p.blotch(150, s.mottle.map(rgb), 14, 46, 0.5);
  p.blotch(40, ['255,255,255', '0,0,0'], 60, 220, 0.055);
  for (const b of s.bands || []) {
    a.fillStyle = b.color;
    a.fillRect(b.x0 * W, 0, (b.x1 - b.x0) * W, H);
  }
  // Panel lines: frames, stringers, hatches.
  let x = 26;
  const frames = [];
  while (x < W - 14) {
    frames.push(x);
    x += 42 + rnd() * 62;
  }
  for (const f of frames) {
    p.seam(f, 0, f, H, 2, 0.55);
    p.rivets(f - 6, 0, f - 6, H, 10, 1.15);
    p.rivets(f + 6, 0, f + 6, H, 10, 1.15);
  }
  for (const v of [0.08, 0.19, 0.3, 0.42, 0.58, 0.7, 0.81, 0.92]) {
    p.seam(0, v * H, W, v * H, 1.8, 0.48);
    p.rivets(0, v * H + 6, W, v * H + 6, 10, 1.1);
  }
  for (let i = 0; i < 26; i++) {
    const f = frames[(rnd() * (frames.length - 1)) | 0];
    const y = rnd() * H;
    const w = 24 + rnd() * 34;
    const h = 20 + rnd() * 40;
    a.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + rnd() * 0.07})`;
    a.fillRect(f + 8, y, w, h);
    p.seam(f + 8, y, f + 8 + w, y, 1.3, 0.5);
    p.seam(f + 8 + w, y, f + 8 + w, y + h, 1.3, 0.5);
    p.seam(f + 8 + w, y + h, f + 8, y + h, 1.3, 0.5);
    p.seam(f + 8, y + h, f + 8, y, 1.3, 0.5);
  }
  // Exhaust, oil and dust drawn aft with the slipstream.
  for (let i = 0; i < 70; i++) p.streak(rnd() * W, rnd() * H, 50 + rnd() * 200, 1.5 + rnd() * 4, rnd() < 0.65 ? '10,10,12' : '190,185,170', 0.07 + rnd() * 0.12);
  for (const v of [0.2, 0.24, 0.76, 0.8]) p.streak((s.cowl ?? 0.2) * W, v * H, 330, 15, '8,7,8', 0.5);
  p.chips(s.chips ?? 130, 0, 0, W, H);
  p.chips(80, 0, 0, W * 0.05, H);
  if (s.paint) s.paint(p, W, H);
  return p;
}

/** Wing canvas: x root to tip; top half is the upper surface, bottom half the lower. */
function paintWing(s, k = s.res ?? 0.5) {
  const W = 1024;
  const H = 1024;
  const p = new Painter(W, H, s.seed + 77, k);
  const { a, rnd } = p;
  a.fillStyle = s.top;
  a.fillRect(0, 0, W, H / 2);
  a.fillStyle = s.belly;
  a.fillRect(0, H / 2, W, H / 2);
  p.orm(s.rough ?? 0.42, s.metal ?? 0.35);
  if (s.mottle) {
    a.save();
    a.beginPath();
    a.rect(0, 0, W, H / 2);
    a.clip();
    p.blotch(130, s.mottle.map(rgb), 20, 60, 0.45);
    a.restore();
  }
  p.blotch(36, ['255,255,255', '0,0,0'], 60, 200, 0.055);
  for (const b of s.wingBands || []) {
    a.fillStyle = b.color;
    a.fillRect(b.x0 * W, 0, (b.x1 - b.x0) * W, H);
  }
  for (const top of [0, H / 2]) {
    const h = H / 2;
    let x = 30;
    while (x < W - 20) {
      p.seam(x, top, x, top + h, 1.9, 0.5);
      p.rivets(x + 6, top + 6, x + 6, top + h - 6, 11, 1.15);
      x += 56 + rnd() * 58;
    }
    for (const v of [0.13, 0.36, 0.6]) {
      p.seam(0, top + v * h, W, top + v * h, 1.7, 0.45);
      p.rivets(0, top + v * h + 6, W, top + v * h + 6, 11, 1.15);
    }
    // Flap and aileron gaps.
    p.seam(W * 0.06, top + h * 0.77, W * 0.95, top + h * 0.77, 4, 0.8);
    p.seam(W * 0.54, top + h * 0.77, W * 0.54, top + h, 3.5, 0.8);
    p.seam(W * 0.95, top + h * 0.77, W * 0.95, top + h, 3.5, 0.8);
    for (let i = 0; i < 10; i++) {
      const hx = rnd() * W * 0.85;
      const hy = top + (0.15 + rnd() * 0.45) * h;
      const w = 26 + rnd() * 46;
      const k = 22 + rnd() * 40;
      a.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${0.04 + rnd() * 0.06})`;
      a.fillRect(hx, hy, w, k);
      a.strokeStyle = 'rgba(5,8,14,0.4)';
      a.strokeRect(hx, hy, w, k);
    }
    // Leading edge: worn to bare metal.
    p.chips(90, 0, top, W, h * 0.05);
  }
  // Gun soot behind the muzzles.
  if (s.guns) {
    for (const gx of s.guns) {
      a.save();
      for (const top of [0, H / 2]) {
        const g = a.createLinearGradient(0, top, 0, top + H * 0.2);
        g.addColorStop(0, 'rgba(8,8,10,0.75)');
        g.addColorStop(1, 'rgba(8,8,10,0)');
        a.fillStyle = g;
        a.fillRect(gx * W - 9, top, 18, H * 0.2);
      }
      a.restore();
    }
  }
  if (s.paintWing) s.paintWing(p, W, H);
  return p;
}

/** Draw on both flanks of a fuselage canvas. fn(g, noseDir) works in upright, viewer-facing units. */
export function onFlanks(p, x, squash, fn, dy = 0) {
  for (const port of [true, false]) {
    p.a.save();
    p.a.translate(x * p.w, (port ? 0.75 : 0.25) * p.h);
    if (!port) p.a.rotate(Math.PI);
    p.a.scale(squash, 1);
    p.a.translate(0, dy);
    fn(p.a, port ? -1 : 1);
    p.a.restore();
  }
}

/** Draw on both faces of a vertical fin canvas, upright for the viewer. */
export function onFin(p, u, v, fn) {
  const { a, w, h } = p;
  a.save();
  a.transform(0, 1, -1, 0, u * w, v * 0.5 * h);
  a.scale(0.5, 1);
  fn(a, -1);
  a.restore();
  a.save();
  a.transform(0, -1, -1, 0, u * w, (0.5 + v * 0.5) * h);
  a.scale(0.5, 1);
  fn(a, 1);
  a.restore();
}

export function aircraftSkin(name, spec) {
  return memo(`skin:${name}`, () => {
    const m = { bump: 1.6, env: spec.env };
    const plain = { ...spec, guns: null, wingBands: [], paintWing: null };
    return {
      fus: paintFuselage(spec).material(m),
      wing: paintWing(spec).material(m),
      fin: paintWing({ ...plain, top: spec.fin || spec.side, belly: spec.fin || spec.side, wingBands: spec.finBands || [], paintWing: spec.paintFin, seed: spec.seed + 5 }, (spec.res ?? 0.5) * 0.5).material(m),
      plain: paintWing({ ...plain, seed: spec.seed + 9 }, 0.25).material(m),
    };
  });
}

// ---------------------------------------------------------------- Armour plating

/** Tileable fortress plating with greebles; variants tint it for the trench, train and Staff. */
export function armour(name, { base = [92, 94, 100], seed = 5, rust = 0.25, hazard = false, lights = null, rough = 0.52, metal = 0.72, bump = 3 } = {}) {
  return memo(`armour:${name}`, () => {
    const S = 1024;
    const p = new Painter(S, S, seed);
    const { a, bg, rnd } = p;
    const em = canvas(S);
    const eg = em.getContext('2d');
    eg.fillStyle = '#000';
    eg.fillRect(0, 0, S, S);
    a.fillStyle = `rgb(${base})`;
    a.fillRect(0, 0, S, S);
    p.orm(rough, metal);
    const cell = (x, y, w, h, depth) => {
      const big = Math.max(w, h);
      if (depth > 0 && (big > 330 || (big > 90 && rnd() < 0.76))) {
        const vertical = w > h ? rnd() < 0.85 : rnd() < 0.15;
        const k = 0.3 + Math.round(rnd() * 4) * 0.1;
        if (vertical) {
          cell(x, y, w * k, h, depth - 1);
          cell(x + w * k, y, w * (1 - k), h, depth - 1);
        } else {
          cell(x, y, w, h * k, depth - 1);
          cell(x, y + h * k, w, h * (1 - k), depth - 1);
        }
        return;
      }
      const v = 0.7 + rnd() * 0.55;
      a.fillStyle = `rgb(${base.map((c) => Math.min(255, c * v) | 0)})`;
      a.fillRect(x, y, w, h);
      const lift = 100 + ((rnd() * 4) | 0) * 34;
      bg.fillStyle = `rgb(${lift},${lift},${lift})`;
      bg.fillRect(x + 2, y + 2, w - 4, h - 4);
      p.orm(rough + (rnd() - 0.5) * 0.3, metal, x, y, w, h);
      a.fillStyle = 'rgba(255,255,255,0.10)';
      a.fillRect(x + 2, y + 2, w - 4, 2);
      a.fillRect(x + 2, y + 2, 2, h - 4);
      a.fillStyle = 'rgba(0,0,0,0.4)';
      a.fillRect(x, y + h - 3, w, 3);
      a.fillRect(x + w - 3, y, 3, h);
      const m = 9;
      if (w > 40 && h > 40) {
        p.rivets(x + m, y + m, x + w - m, y + m, 18, 2.1);
        p.rivets(x + m, y + h - m, x + w - m, y + h - m, 18, 2.1);
      }
      const roll = rnd();
      if (roll < 0.17 && w > 50 && h > 40) {
        const n = Math.floor((h - 24) / 9);
        for (let i = 0; i < n; i++) {
          a.fillStyle = 'rgba(0,0,0,0.58)';
          a.fillRect(x + 16, y + 14 + i * 9, w - 32, 5);
          bg.fillStyle = '#202020';
          bg.fillRect(x + 16, y + 14 + i * 9, w - 32, 5);
        }
      } else if (roll < 0.27 && w > 34 && h > 34) {
        const r = Math.min(w, h) * 0.3;
        for (const [q, c, b] of [[r, 'rgba(0,0,0,0.5)', '#303030'], [r * 0.72, `rgb(${base.map((k) => (k * 0.6) | 0)})`, '#b0b0b0']]) {
          a.fillStyle = c;
          bg.fillStyle = b;
          a.beginPath();
          a.arc(x + w / 2, y + h / 2, q, 0, 7);
          a.fill();
          bg.beginPath();
          bg.arc(x + w / 2, y + h / 2, q, 0, 7);
          bg.fill();
        }
      } else if (hazard && roll < 0.33 && w > 60) {
        a.save();
        a.beginPath();
        a.rect(x + 6, y + h - 26, w - 12, 18);
        a.clip();
        a.fillStyle = '#b98512';
        a.fillRect(x, y + h - 26, w, 18);
        a.fillStyle = '#15130f';
        for (let i = -2; i < w / 18 + 2; i++) {
          a.beginPath();
          a.moveTo(x + i * 24, y + h - 8);
          a.lineTo(x + i * 24 + 12, y + h - 8);
          a.lineTo(x + i * 24 + 24, y + h - 26);
          a.lineTo(x + i * 24 + 12, y + h - 26);
          a.fill();
        }
        a.restore();
      } else if (lights && roll < 0.44 && w > 30) {
        const n = Math.min(7, Math.floor((w - 16) / 13));
        const ly = y + h * (0.3 + rnd() * 0.4);
        for (let i = 0; i < n; i++) {
          if (rnd() < 0.3) continue;
          eg.fillStyle = lights[(rnd() * lights.length) | 0];
          eg.fillRect(x + 9 + i * 13, ly, 7, 10);
          a.fillStyle = '#ffdca0';
          a.fillRect(x + 9 + i * 13, ly, 7, 10);
        }
      }
    };
    cell(0, 0, S, S, 6);
    p.blotch(60, ['0,0,0'], 40, 170, 0.16);
    if (rust) p.blotch(70, ['112,58,26', '74,40,24'], 12, 80, rust);
    a.save();
    a.translate(S, 0);
    a.rotate(Math.PI / 2);
    for (let i = 0; i < 120; i++) p.streak(rnd() * S, rnd() * S, 40 + rnd() * 200, 1 + rnd() * 5, rnd() < 0.7 ? '8,8,10' : '120,70,40', 0.1 + rnd() * 0.16);
    a.restore();
    p.chips(420, 0, 0, S, S);
    const extra = lights ? { emissive: new THREE.Color(0xffffff), emissiveMap: tex(em, { srgb: true, repeat: true }), emissiveIntensity: 2.6 } : {};
    return p.material({ repeat: true, bump, env: 0.9, extra });
  });
}

// ---------------------------------------------------------------- Sprites and discs

export function propDisc(color = '#d9d3c4', blades = 3, tip = '#e8b52c') {
  return memo(`prop:${color}:${blades}:${tip}`, () => {
    const S = 512;
    const c = canvas(S);
    const g = c.getContext('2d');
    g.translate(S / 2, S / 2);
    const steps = 96;
    for (let b = 0; b < blades; b++) {
      for (let i = 0; i < steps; i++) {
        const a0 = (b / blades) * Math.PI * 2 + (i / steps) * ((Math.PI * 2) / blades) * 0.92;
        const k = Math.pow(1 - i / steps, 2.2);
        g.beginPath();
        g.moveTo(0, 0);
        g.arc(0, 0, S * 0.485, a0, a0 + 0.035);
        const gr = g.createRadialGradient(0, 0, S * 0.05, 0, 0, S * 0.485);
        const cc = rgb(color);
        gr.addColorStop(0, `rgba(${cc},0)`);
        gr.addColorStop(0.2, `rgba(${cc},${0.32 * k})`);
        gr.addColorStop(0.88, `rgba(${cc},${0.22 * k})`);
        gr.addColorStop(0.9, `rgba(${rgb(tip)},${0.62 * k})`);
        gr.addColorStop(0.985, `rgba(${rgb(tip)},${0.55 * k})`);
        gr.addColorStop(1, `rgba(${rgb(tip)},0)`);
        g.fillStyle = gr;
        g.fill();
      }
    }
    return new THREE.MeshBasicMaterial({ map: tex(c, { srgb: true }), transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.6 });
  });
}

export function glowSprite() {
  return memo('glow', () => {
    const c = canvas(128);
    const g = c.getContext('2d');
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.12, 'rgba(255,255,255,0.75)');
    r.addColorStop(0.35, 'rgba(255,255,255,0.2)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    return tex(c);
  });
}

export function label(text, { color = '#e8edf2', w = 512, h = 128, font = '700 96px "Barlow Condensed", sans-serif' } = {}) {
  return memo(`label:${text}:${color}`, () => {
    const c = canvas(w, h);
    const g = c.getContext('2d');
    g.fillStyle = color;
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2);
    return tex(c, { srgb: true, flipY: true });
  });
}
