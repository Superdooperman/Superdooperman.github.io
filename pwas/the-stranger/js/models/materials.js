// Shared PBR materials. Vertex colours carry the tint, so one material serves many garments and props.
import * as THREE from 'three';
import { tex, texAt } from '../engine/assets.js';

const cache = new Map();
const memo = (k, f) => {
  if (!cache.has(k)) cache.set(k, f());
  return cache.get(k);
};

function std(name, o = {}, rep = 1) {
  const orm = texAt(`${name}_o`, rep);
  return new THREE.MeshStandardMaterial({
    map: texAt(`${name}_c`, rep), normalMap: texAt(`${name}_n`, rep), roughnessMap: orm, aoMap: orm, roughness: 1, metalness: 0, vertexColors: true, ...o,
  });
}

export const M = {
  cloth: () => memo('cloth', () => std('cloth', { side: THREE.DoubleSide, normalScale: new THREE.Vector2(0.9, 0.9), envMapIntensity: 0.8 })),
  leather: () => memo('leather', () => std('leather', { side: THREE.DoubleSide, envMapIntensity: 1 })),
  fleece: () => memo('fleece', () => std('fleece', { side: THREE.DoubleSide, normalScale: new THREE.Vector2(1.4, 1.4) })),
  felt: () => memo('felt', () => std('felt', { side: THREE.DoubleSide })),
  metal: () => memo('metal', () => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.36, roughnessMap: tex('leather_o'), envMapIntensity: 1.5 })),
  gun: () => memo('gun', () => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.92, roughness: 0.42, roughnessMap: tex('felt_o'), envMapIntensity: 1.6 })),
  grip: () => memo('grip', () => std('bark', { roughness: 0.55, normalScale: new THREE.Vector2(0.35, 0.35) })),
  skin: () => memo('skin', () => new THREE.MeshStandardMaterial({ vertexColors: true, map: tex('skin_c'), normalMap: tex('skin_n'), normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.62, envMapIntensity: 0.8 })),
  planks: () => memo('planks', () => std('planks')),
  adobe: () => memo('adobe', () => std('adobe')),
  stone: () => memo('stone', () => std('stone', { normalScale: new THREE.Vector2(1.3, 1.3) })),
  flag: () => memo('flag', () => std('flag', { normalScale: new THREE.Vector2(1.2, 1.2) })),
  rock: () => memo('rock', () => std('rock')),
  roof: () => memo('roof', () => std('roof', { normalScale: new THREE.Vector2(1.2, 1.2), side: THREE.DoubleSide })),
  bark: () => memo('bark', () => std('bark')),
  plain: () => memo('plain', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })),
  glass: () => memo('glass', () => new THREE.MeshStandardMaterial({ color: 0x2a3436, roughness: 0.12, metalness: 0.1, envMapIntensity: 2.2 })),
  dark: () => memo('dark', () => new THREE.MeshBasicMaterial({ color: 0x0b0705 })),
};
