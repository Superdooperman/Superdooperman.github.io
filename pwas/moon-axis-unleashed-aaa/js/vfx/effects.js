// Pooled combat effects. Billows, streaks and chunks are each a single instanced draw call.
import * as THREE from 'three';
import { puffs } from '../engine/textures.js';

const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const rand = (a, b) => a + Math.random() * (b - a);
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

function quad() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

const GLOW = 0;
const FIRE = 1;
const RING = 2;
const STAR = 3;
const SMOKE = 4;

/** Camera-facing billows. */
class Billows {
  constructor(cap, additive, sunDir) {
    this.cap = cap;
    this.n = 0;
    this.p = [];
    const g = quad();
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aDat = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aPos);
    g.setAttribute('iDat', this.aDat);
    g.setAttribute('iCol', this.aCol);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      // Fire is premultiplied: billows cover what is behind them, so stacks stay orange instead of summing to white.
      ...(additive ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } : { blending: THREE.NormalBlending }),
      uniforms: { map: { value: puffs() }, sun: { value: sunDir } },
      vertexShader: `attribute vec3 iPos; attribute vec4 iDat, iCol; varying vec2 vUv; varying vec4 vC; varying vec4 vD; varying float vFade;
        void main(){ vUv = position.xy; vC = iCol; vD = iDat; float c = cos(iDat.y), s = sin(iDat.y);
          vec4 mv = viewMatrix*vec4(iPos,1.); mv.xy += mat2(c,s,-s,c)*position.xy*iDat.x; vFade = smoothstep(3. + iDat.x*.35, 12. + iDat.x*1.5, -mv.z); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: additive ? `varying vec2 vUv; varying vec4 vC, vD; varying float vFade; uniform sampler2D map;
        void main(){ float r = length(vUv), k = vD.z, a = 0.; vec3 c = vC.rgb; float ty = vD.w;
          if (ty < .5) { a = pow(max(1.-r,0.), 2.4); }
          else if (ty < 1.5) {
            vec2 id = vec2(mod(floor(vC.a*4.),2.), floor(vC.a*2.)); vec4 t = texture2D(map, (vUv*.5+.5+id)*.5);
            float e = t.r*(.55+t.g*.8); a = smoothstep(k*.95-.05, k*.95+.30, e)*t.r; float h = clamp(e*1.5 - k*1.25 + .25, 0., 1.);
            c = mix(vec3(.30,.022,.004), vec3(1.25,.26,.03), smoothstep(.0,.45,h)); c = mix(c, vec3(2.7,1.25,.34), smoothstep(.45,1.,h)); c *= vC.rgb*(1.15 - k*.6);
          } else if (ty < 2.5) { float w = mix(.20,.03,k); a = exp(-pow((r-.86)/w, 2.)) + .16*smoothstep(.86,.2,r)*(1.-k); a *= smoothstep(1.,.94,r)*pow(1.-k,1.6); }
          else { vec2 q = abs(vUv); a = pow(max(1.-r,0.),4.)*2. + pow(max(1.-q.x,0.),5.)*exp(-q.y*42.) + pow(max(1.-q.y,0.),7.)*exp(-q.x*55.)*.6; a *= 1.-k; }
          if (ty < .5) a *= 1.-k*k;
          a *= vFade; if (a < .003) discard; float cov = ty > .5 && ty < 1.5 ? min(a*1.1, 1.) : 0.; if (cov == 0.) a *= min(a, 1.); gl_FragColor = vec4(c*a, cov);${TAIL}}`
        : `varying vec2 vUv; varying vec4 vC, vD; varying float vFade; uniform sampler2D map; uniform vec3 sun;
        void main(){ float k = vD.z; vec2 id = vec2(mod(floor(fract(vD.w)*4.),2.), floor(fract(vD.w)*2.)); vec4 t = texture2D(map, (vUv*.5+.5+id)*.5);
          float a = smoothstep(k*.7-.1, k*.7+.45, t.r*(.6+t.g*.6))*t.r; a *= vC.a*smoothstep(0.,.08,k)*(1.-k*k); if (a < .004) discard;
          vec2 n2 = t.ba*2.-1.; float cs = cos(vD.y), sn = sin(vD.y); n2 = mat2(cs,sn,-sn,cs)*n2; vec3 n = normalize(vec3(n2, .55));
          vec3 l = normalize((viewMatrix*vec4(sun,0.)).xyz); float d = max(dot(n,l)*.6+.4, 0.);
          vec3 c = vC.rgb*(.22 + d*1.25) + vec3(1.4,.36,.07)*pow(1.-k,7.)*t.g*1.2;
          gl_FragColor = vec4(c, a*vFade);${TAIL}}`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 12 : 10;
    this.geo = g;
  }

  add(o) {
    if (this.p.length >= this.cap) this.p.shift();
    this.p.push(o);
  }

  update(dt) {
    const { p } = this;
    const P = this.aPos.array;
    const D = this.aDat.array;
    const C = this.aCol.array;
    let w = 0;
    for (let i = 0; i < p.length; i++) {
      const o = p[i];
      if (o.wait > 0) {
        o.wait -= dt;
        p[w++] = o;
        continue;
      }
      o.t += dt;
      if (o.t >= o.life) continue;
      p[w++] = o;
    }
    p.length = w;
    let n = 0;
    for (const o of p) {
      if (o.wait > 0) continue;
      const k = o.t / o.life;
      const dr = Math.exp(-(o.drag || 0) * dt);
      o.vx *= dr;
      o.vy *= dr;
      o.vz *= dr;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.z += o.vz * dt;
      o.rot += (o.spin || 0) * dt;
      const e = 1 - (1 - k) * (1 - k);
      P[n * 3] = o.x;
      P[n * 3 + 1] = o.y;
      P[n * 3 + 2] = o.z;
      D[n * 4] = o.s0 + (o.s1 - o.s0) * e;
      D[n * 4 + 1] = o.rot;
      D[n * 4 + 2] = k;
      D[n * 4 + 3] = o.type === SMOKE ? o.seed : o.type;
      C[n * 4] = o.r;
      C[n * 4 + 1] = o.g;
      C[n * 4 + 2] = o.b;
      C[n * 4 + 3] = o.type === SMOKE ? o.a : o.seed;
      n++;
    }
    this.geo.instanceCount = n;
    this.aPos.needsUpdate = this.aDat.needsUpdate = this.aCol.needsUpdate = true;
  }
}

/** Slim axial streaks: tracers, sparks, speed dust. Rebuilt every frame. */
class Streaks {
  constructor(cap) {
    this.cap = cap;
    this.n = 0;
    const g = quad();
    const mk = (k) => new THREE.InstancedBufferAttribute(new Float32Array(cap * k), k).setUsage(THREE.DynamicDrawUsage);
    this.a = mk(3);
    this.b = mk(3);
    this.c = mk(4);
    g.setAttribute('iA', this.a);
    g.setAttribute('iB', this.b);
    g.setAttribute('iC', this.c);
    this.geo = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 iA, iB; attribute vec4 iC; varying vec2 vUv; varying vec3 vC; varying float vA;
        void main(){ vUv = position.xy; vC = iC.rgb; vec3 p = mix(iA, iB, position.y*.5+.5); vec3 d = normalize(iB-iA + vec3(0.,0.,1e-5)); vec3 e = p - cameraPosition; float L = length(e);
          float w = max(iC.a, L*.00085); vA = iC.a/w; vA = mix(1., vA, .55); vec3 s = normalize(cross(d, e/L) + vec3(1e-6)); vA *= smoothstep(1.5, 9., L);
          gl_Position = projectionMatrix*viewMatrix*vec4(p + s*position.x*w + d*position.y*w, 1.); }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vC; varying float vA;
        void main(){ float x = abs(vUv.x); float core = smoothstep(.42,.05,x), halo = pow(1.-x,2.2); float tail = smoothstep(-1.,.55,vUv.y)*smoothstep(1.,.93,vUv.y);
          vec3 c = vC*halo*.8 + (vC*.35+vec3(length(vC)*.42))*core; float a = tail*vA; gl_FragColor = vec4(c*a, a);${TAIL}}`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 13;
  }

  begin() { this.n = 0; }

  push(ax, ay, az, bx, by, bz, w, r, g, b) {
    if (this.n >= this.cap) return;
    const i = this.n++;
    this.a.setXYZ(i, ax, ay, az);
    this.b.setXYZ(i, bx, by, bz);
    this.c.setXYZW(i, r, g, b, w);
  }

  end() {
    this.geo.instanceCount = this.n;
    this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
  }
}

/** Hot metal chunks that cool as they tumble. */
class Chunks {
  constructor(cap, sunDir) {
    this.cap = cap;
    this.p = [];
    const g = new THREE.IcosahedronGeometry(1, 0);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const k = 0.65 + 0.6 * Math.abs(Math.sin(pos.getX(i) * 7.3 + pos.getY(i) * 3.1));
      pos.setXYZ(i, pos.getX(i) * k * 1.5, pos.getY(i) * 0.42, pos.getZ(i) * k);
    }
    g.computeVertexNormals();
    this.heat = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('heat', this.heat);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      uniforms: { sun: { value: sunDir } },
      vertexShader: 'attribute float heat; varying float vH; varying vec3 vN; void main(){ vH = heat; vN = normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal); gl_Position = projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: `varying float vH; varying vec3 vN; uniform vec3 sun; void main(){ vec3 c = vec3(.10,.105,.12)*(.35+max(dot(normalize(vN),sun),0.)*3.2);
        c += mix(vec3(.9,.06,.01), vec3(3.4,1.5,.4), vH)*vH*1.9; gl_FragColor = vec4(c,1.);${TAIL}}`,
    }), cap);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.q = new THREE.Quaternion();
    this.m = new THREE.Matrix4();
    this.e = new THREE.Euler();
    this.s = new THREE.Vector3();
  }

  add(o) {
    if (this.p.length >= this.cap) this.p.shift();
    this.p.push(o);
  }

  update(dt, fx) {
    let w = 0;
    for (const o of this.p) {
      o.t += dt;
      if (o.t >= o.life) continue;
      this.p[w++] = o;
    }
    this.p.length = w;
    w = 0;
    for (const o of this.p) {
      const k = o.t / o.life;
      o.vy -= (o.g || 0) * dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.z += o.vz * dt;
      this.e.set(o.t * o.rx + o.rz, o.t * o.ry, o.rz);
      this.m.compose(_v.set(o.x, o.y, o.z), this.q.setFromEuler(this.e), this.s.setScalar(o.s * (k > 0.8 ? (1 - k) * 5 : 1)));
      this.mesh.setMatrixAt(w, this.m);
      this.heat.setX(w, Math.max(0, 1 - k * 1.5));
      w++;
      o.puff -= dt;
      if (o.trail && k < 0.65 && o.puff <= 0) {
        o.puff = 0.045;
        fx.puff(o.x, o.y, o.z, o.s * 0.9, o.s * 2.6, 0.55, 0.13, 0.35);
        if (k < 0.4) fx.fire.add({ x: o.x, y: o.y, z: o.z, vx: 0, vy: 0, vz: 0, t: 0, life: 0.28, s0: o.s * 1.5, s1: o.s * 0.8, rot: Math.random() * 6, r: 1, g: 0.8, b: 0.6, seed: Math.random(), type: FIRE });
      }
    }
    this.mesh.count = w;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.heat.needsUpdate = true;
  }
}

/** Camera-facing trail that remembers where an emitter has been. */
export class Ribbon {
  constructor(scene, { n = 36, width = 0.2, color = 0xbfe9ff, power = 1.2, life = 0.55 } = {}) {
    this.n = n;
    this.life = life;
    this.width = width;
    this.pts = [];
    this.col = new THREE.Color(color).multiplyScalar(power);
    this.gain = 1;
    this.scene = scene;
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.uv = new THREE.BufferAttribute(new Float32Array(n * 4), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('uv', this.uv);
    const idx = [];
    for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { c: { value: this.col } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position,1.); vUv.y *= smoothstep(4., 20., -mv.z); gl_Position = projectionMatrix*mv; }',
      fragmentShader: `varying vec2 vUv; uniform vec3 c; void main(){ float x = abs(vUv.x*2.-1.); float a = pow(1.-x,1.5)*vUv.y; gl_FragColor = vec4(c*a, a);${TAIL}}`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    scene.add(this.mesh);
  }

  update(dt, p, camera, gain = 1) {
    for (const q of this.pts) q.t += dt;
    while (this.pts.length && this.pts[this.pts.length - 1].t > this.life) this.pts.pop();
    if (p) {
      const head = this.pts[0];
      if (!head || head.t > this.life / this.n) this.pts.unshift({ x: p.x, y: p.y, z: p.z, t: 0, g: gain });
      else Object.assign(head, { x: p.x, y: p.y, z: p.z, g: gain });
      if (this.pts.length > this.n) this.pts.length = this.n;
    }
    const m = this.pts.length;
    this.mesh.visible = m > 1;
    if (m < 2) return;
    for (let i = 0; i < m; i++) {
      const a = this.pts[Math.max(0, i - 1)];
      const b = this.pts[Math.min(m - 1, i + 1)];
      const q = this.pts[i];
      _v.set(a.x - b.x, a.y - b.y, a.z - b.z);
      _w.set(q.x - camera.position.x, q.y - camera.position.y, q.z - camera.position.z);
      const L = _w.length();
      _v.cross(_w).normalize().multiplyScalar(Math.max(this.width, L * 0.0009) * (1 + (q.t / this.life) * 1.3));
      this.pos.setXYZ(i * 2, q.x + _v.x, q.y + _v.y, q.z + _v.z);
      this.pos.setXYZ(i * 2 + 1, q.x - _v.x, q.y - _v.y, q.z - _v.z);
      const f = Math.max(0, 1 - q.t / this.life) * q.g * Math.min(1, i / 2);
      this.uv.setXY(i * 2, 0, f);
      this.uv.setXY(i * 2 + 1, 1, f);
    }
    this.mesh.geometry.setDrawRange(0, (m - 1) * 6);
    this.pos.needsUpdate = this.uv.needsUpdate = true;
  }

  clear() { this.pts.length = 0; this.mesh.visible = false; }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Luminous helices that wrap the Voidcat during a dodge roll. */
class Swirl {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.u = { p: { value: 0 }, fade: { value: 0 } };
    const helix = (phase, turns, r0, r1) => {
      const C = new THREE.Curve();
      C.getPoint = (t, out = new THREE.Vector3()) => {
        const a = phase + t * turns * Math.PI * 2;
        const r = r0 + (r1 - r0) * Math.pow(t, 0.8);
        return out.set(Math.cos(a) * r, Math.sin(a) * r, -6.5 + t * 11.5);
      };
      return C;
    };
    const mat = (color, k) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { ...this.u, c: { value: new THREE.Color(color).multiplyScalar(k) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vUv; uniform float p, fade; uniform vec3 c; void main(){ float h = p*1.75; float t = vUv.x; float a = smoothstep(h, h-.05, t)*smoothstep(h-.62, h-.12, t);
        a *= smoothstep(0.,.06,t)*smoothstep(1.,.7,t)*fade; float tip = exp(-pow((t-h+.05)*26.,2.)); gl_FragColor = vec4(c*(a + tip*fade*1.4), a);${TAIL}}`,
    });
    const specs = [[0, 0xaef0ff, 4.2], [Math.PI, 0xaef0ff, 4.2], [Math.PI / 2, 0x39b8ff, 3.0], [-Math.PI / 2, 0xffffff, 2.4]];
    for (const [ph, c, k] of specs) {
      const curve = helix(ph, 1.8, 2.0, 6.6);
      this.group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 170, 0.045, 6), mat(c, k * 0.5)));
      this.group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 170, 0.17, 6), mat(c, k * 0.05)));
    }
    for (const m of this.group.children) {
      m.frustumCulled = false;
      m.renderOrder = 14;
    }
    scene.add(this.group);
  }

  /** p: roll progress 0..1 (it lingers a little past 1), dir: +1 right, -1 left. */
  update(p, dir, pos, quat) {
    const on = p >= 0 && p < 1.45;
    this.group.visible = on;
    if (!on) return;
    this.u.p.value = p;
    this.u.fade.value = p < 1 ? Math.min(1, p * 9) : Math.max(0, 1 - (p - 1) / 0.45);
    this.group.position.copy(pos);
    this.group.quaternion.copy(quat);
    this.group.scale.set(dir, 1, 1);
    this.group.rotateZ(p * Math.PI * 1.5);
  }
}

export function createEffects(R) {
  const { scene } = R;
  const root = new THREE.Group();
  scene.add(root);
  const fire = new Billows(900, true, R.lightDir);
  const smoke = new Billows(700, false, R.lightDir);
  const streaks = new Streaks(1500);
  const chunks = new Chunks(260, R.lightDir);
  root.add(smoke.mesh, fire.mesh, streaks.mesh, chunks.mesh);
  const swirl = new Swirl(scene);
  const sparks = [];
  const dust = [];
  for (let i = 0; i < 150; i++) dust.push(new THREE.Vector3(rand(-160, 160), rand(-160, 160), rand(-160, 160)));

  const fx = {
    fire, smoke, streaks, chunks, swirl,

    glow(p, size, life, r, g, b) {
      fire.add({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, t: 0, life, s0: size, s1: size * 0.7, rot: 0, r, g, b, seed: 0, type: GLOW });
    },

    puff(x, y, z, s0, s1, life, shade = 0.12, a = 0.5, v = null) {
      smoke.add({ x, y, z, vx: (v?.x || 0) + rand(-1, 1) * s0, vy: (v?.y || 0) + rand(-1, 1) * s0, vz: (v?.z || 0) + rand(-1, 1) * s0, drag: 1.4, t: 0, life, s0, s1, rot: rand(0, 6), spin: rand(-0.6, 0.6), r: shade, g: shade * 0.95, b: shade * 0.92, a, seed: Math.random() * 0.999, type: SMOKE });
    },

    flame(x, y, z, size, life, v = null, tint = [1, 0.85, 0.7]) {
      fire.add({ x, y, z, vx: v?.x || 0, vy: v?.y || 0, vz: v?.z || 0, drag: 1.2, t: 0, life, s0: size * 0.6, s1: size * 1.3, rot: rand(0, 6), spin: rand(-1, 1), r: tint[0], g: tint[1], b: tint[2], seed: Math.random(), type: FIRE });
    },

    ring(p, size, life, r, g, b) {
      fire.add({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, t: 0, life, s0: size * 0.12, s1: size, rot: 0, r, g, b, seed: 0, type: RING });
    },

    spark(p, v, life, r, g, b, w = 0.09) {
      if (sparks.length > 520) sparks.shift();
      sparks.push({ x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, t: 0, life, r, g, b, w });
    },

    /** Layered fireball: star flash, bloom core, shock ring, billowing fire, embers, chunks, smoke. */
    explode(p, S = 10, { vel = null, tint = [1, 0.85, 0.7], ring = true, light = true, smokeAmt = 1, chunkAmt = 1 } = {}) {
      const vx = vel ? vel.x * 0.35 : 0;
      const vy = vel ? vel.y * 0.35 : 0;
      const vz = vel ? vel.z * 0.35 : 0;
      fire.add({ x: p.x, y: p.y, z: p.z, vx, vy, vz, t: 0, life: 0.2, s0: S * 4.4, s1: S * 2.4, rot: rand(-0.3, 0.3), r: 5.5, g: 4.1, b: 2.6, seed: 0, type: STAR });
      fire.add({ x: p.x, y: p.y, z: p.z, vx, vy, vz, t: 0, life: 0.5, s0: S * 2.2, s1: S * 3.0, rot: 0, r: 1.3 * tint[0], g: 0.48 * tint[1], b: 0.12 * tint[2], seed: 0, type: GLOW });
      if (ring) fx.ring(p, S * 4.6, 0.55, 2.3, 1.45, 0.8);
      const n = Math.round(11 + Math.min(16, S * 0.6));
      for (let i = 0; i < n; i++) {
        _v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(S * rand(0.4, 2.7));
        fire.add({ x: p.x + _v.x * 0.12, y: p.y + _v.y * 0.12, z: p.z + _v.z * 0.12, vx: _v.x + vx, vy: _v.y + vy, vz: _v.z + vz, drag: 2.7, t: 0, wait: i < 5 ? 0 : rand(0, 0.09), life: rand(0.5, 1.15), s0: S * rand(0.4, 0.65), s1: S * rand(0.95, 1.7), rot: rand(0, 6), spin: rand(-1.3, 1.3), r: tint[0], g: tint[1], b: tint[2], seed: Math.random(), type: FIRE });
      }
      for (let i = 0; i < 9 * smokeAmt; i++) {
        _v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(S * 1.5);
        const g = rand(0.05, 0.14);
        smoke.add({ x: p.x + _v.x * 0.3, y: p.y + _v.y * 0.3, z: p.z + _v.z * 0.3, vx: _v.x + vx, vy: _v.y + vy, vz: _v.z + vz, drag: 2, t: 0, wait: rand(0.08, 0.3), life: rand(1.3, 2.7), s0: S * 0.6, s1: S * rand(1.5, 2.4), rot: rand(0, 6), spin: rand(-0.5, 0.5), r: g, g: g * 0.94, b: g * 0.9, a: 0.72, seed: Math.random() * 0.999, type: SMOKE });
      }
      for (let i = 0; i < 16 + S * 0.8; i++) {
        _v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(S * rand(4, 12));
        _v.x += vx;
        _v.y += vy;
        _v.z += vz;
        fx.spark(p, _v, rand(0.35, 1.1), 3.4, 1.6, 0.45, 0.1 + S * 0.006);
      }
      for (let i = 0; i < (6 + S * 0.35) * chunkAmt; i++) {
        _v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(S * rand(1.6, 5));
        chunks.add({ x: p.x, y: p.y, z: p.z, vx: _v.x + vx * 2, vy: _v.y + vy * 2, vz: _v.z + vz * 2, g: 4, t: 0, life: rand(1, 2.4), s: S * rand(0.045, 0.13), rx: rand(-7, 7), ry: rand(-7, 7), rz: rand(0, 6), puff: 0, trail: i < 5 });
      }
      if (light) R.flash(p, 0xff9a48, 170 * S * S, 0.5);
    },

    /** Flak: orange-white pop, shock ring, hot shards and a lingering black cloud. */
    flak(p, S = 9) {
      fire.add({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, t: 0, life: 0.17, s0: S * 3.6, s1: S * 2, rot: rand(-0.4, 0.4), r: 6, g: 4.6, b: 3, seed: 0, type: STAR });
      fire.add({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, t: 0, life: 0.32, s0: S * 2, s1: S * 2.6, rot: 0, r: 2.6, g: 1.1, b: 0.3, seed: 0, type: GLOW });
      fx.ring(p, S * 3.2, 0.4, 2.2, 1.5, 0.9);
      for (let i = 0; i < 6; i++) {
        _v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(S * 1.5);
        fire.add({ x: p.x, y: p.y, z: p.z, vx: _v.x, vy: _v.y, vz: _v.z, drag: 3, t: 0, life: rand(0.3, 0.55), s0: S * 0.4, s1: S * 0.95, rot: rand(0, 6), r: 1, g: 0.85, b: 0.7, seed: Math.random(), type: FIRE });
      }
      for (let i = 0; i < 7; i++) {
        _v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(S * 0.9);
        const g = rand(0.13, 0.27);
        smoke.add({ x: p.x + _v.x * 0.4, y: p.y + _v.y * 0.4, z: p.z + _v.z * 0.4, vx: _v.x, vy: _v.y, vz: _v.z, drag: 1.7, t: 0, wait: rand(0, 0.08), life: rand(2.2, 4.4), s0: S * 0.5, s1: S * rand(1.1, 1.9), rot: rand(0, 6), spin: rand(-0.3, 0.3), r: g * 1.06, g, b: g * 0.95, a: 0.88, seed: Math.random() * 0.999, type: SMOKE });
      }
      for (let i = 0; i < 14; i++) {
        _v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(S * rand(6, 15));
        fx.spark(p, _v, rand(0.2, 0.5), 3.6, 2, 0.7, 0.13);
      }
    },

    hit(p, dir, metal = true) {
      fire.add({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, t: 0, life: 0.09, s0: 2.4, s1: 1.4, rot: rand(0, 3), r: 3.2, g: 2.4, b: 1.4, seed: 0, type: STAR });
      for (let i = 0; i < (metal ? 6 : 3); i++) {
        _v.copy(dir).multiplyScalar(-rand(8, 34)).add(_w.set(rand(-24, 24), rand(-24, 24), rand(-24, 24)));
        fx.spark(p, _v, rand(0.14, 0.42), 3.2, 1.9, 0.7, 0.07);
      }
    },

    muzzle(p, vel) {
      fire.add({ x: p.x, y: p.y, z: p.z, vx: vel.x, vy: vel.y, vz: vel.z, t: 0, life: 0.05, s0: 1.7, s1: 1.1, rot: rand(0, 6), r: 2.8, g: 1.9, b: 0.8, seed: 0, type: STAR });
    },

    /** Motion cue: faint motes that stretch with airspeed, wrapped in a box around the camera. */
    motes(cam, vel, strength = 1) {
      const k = 0.02;
      for (const d of dust) {
        for (const a of ['x', 'y', 'z']) {
          const r = d[a] - cam[a];
          if (r > 160) d[a] -= 320;
          else if (r < -160) d[a] += 320;
        }
        const s = 0.20 * strength;
        streaks.push(d.x, d.y, d.z, d.x + vel.x * k, d.y + vel.y * k, d.z + vel.z * k, 0.028, 0.75 * s, 0.9 * s, 1.15 * s);
      }
    },

    beginFrame() { streaks.begin(); },

    update(dt) {
      let w = 0;
      for (const s of sparks) {
        s.t += dt;
        if (s.t >= s.life) continue;
        const d = Math.exp(-1.6 * dt);
        s.vx *= d;
        s.vy *= d;
        s.vz *= d;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        const k = 1 - s.t / s.life;
        streaks.push(s.x - s.vx * 0.035, s.y - s.vy * 0.035, s.z - s.vz * 0.035, s.x, s.y, s.z, s.w * (0.4 + k * 0.6), s.r * k, s.g * k * k, s.b * k * k);
        sparks[w++] = s;
      }
      sparks.length = w;
      chunks.update(dt, fx);
      fire.update(dt);
      smoke.update(dt);
      streaks.end();
    },

    clear() {
      fire.p.length = smoke.p.length = chunks.p.length = sparks.length = 0;
      swirl.group.visible = false;
      streaks.begin();
      streaks.end();
      fire.update(0);
      smoke.update(0);
      chunks.update(0, fx);
    },
  };
  return fx;
}
