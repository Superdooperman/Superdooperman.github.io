// Loads the baked meshes written by scripts/meshio.py into BufferGeometry.
import * as THREE from 'three';

const TYPES = { i16: Int16Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array, f32: Float32Array, u32: Uint32Array };

export function parseMesh(buf) {
  const len = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  const base = 4 + len;
  const g = new THREE.BufferGeometry();
  const extra = {};
  for (const [name, a] of Object.entries(head.attrs)) {
    const src = new TYPES[a.type](buf, base + a.offset, a.count * a.size);
    if (name === 'index') {
      g.setIndex(new THREE.BufferAttribute(src, 1));
      continue;
    }
    let out;
    if (name === 'skinIndex') out = new THREE.BufferAttribute(src, a.size);
    else {
      const f = new Float32Array(src.length);
      const bias = a.bias || [];
      for (let i = 0; i < f.length; i++) f[i] = src[i] * a.scale + (bias[i % a.size] || 0);
      if (name === 'color') for (let i = 0; i < f.length; i++) f[i] **= 2.2; // baked in sRGB, shaded in linear
      out = new THREE.BufferAttribute(f, a.size);
    }
    if (name.startsWith('morph')) extra[name] = out;
    else g.setAttribute(name, out);
  }
  g.userData.meta = head.meta;
  g.userData.extra = extra;
  return g;
}

export async function loadMesh(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return parseMesh(await r.arrayBuffer());
}
