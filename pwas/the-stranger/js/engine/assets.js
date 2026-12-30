// One place that knows every baked file: loads, caches and reports progress.
import * as THREE from 'three';
import { loadMesh } from './meshio.js';

const texLoader = new THREE.TextureLoader();
const texCache = new Map();
const meshCache = new Map();
let aniso = 4;
let total = 0;
let done = 0;
export const progress = { on: null };

const track = (p) => {
  total++;
  return p.finally(() => {
    done++;
    progress.on?.(done, total);
  });
};

export function setAnisotropy(n) { aniso = n; }

/** name -> THREE.Texture. Colour maps end in _c (sRGB); everything else is data. */
export function tex(name, { repeat = true } = {}) {
  if (texCache.has(name)) return texCache.get(name);
  let ok;
  let bad;
  const t = texLoader.load(`./assets/tex/${name}.webp`, () => ok(), undefined, () => bad(new Error(`texture ${name}`)));
  track(new Promise((a, b) => { ok = a; bad = b; })).catch((e) => console.error(e));
  t.colorSpace = name.endsWith('_c') ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  texCache.set(name, t);
  return t;
}

/** Same image, separate tiling. */
export function texAt(name, rx, ry = rx) {
  const key = `${name}@${rx},${ry}`;
  if (!texCache.has(key)) {
    const c = tex(name).clone();
    c.repeat.set(rx, ry);
    texCache.set(key, c);
  }
  return texCache.get(key);
}

export async function loadMeshes(names) {
  await Promise.all(names.filter((n) => !meshCache.has(n)).map((n) => track(loadMesh(`./assets/mesh/${n}.bin`).then((g) => meshCache.set(n, g)))));
}
export const mesh = (n) => {
  const g = meshCache.get(n);
  if (!g) throw new Error(`mesh ${n} not loaded`);
  return g;
};
export const hasMesh = (n) => meshCache.has(n);

export async function texturesReady() {
  while (done < total) await new Promise((r) => setTimeout(r, 25));
}
