import * as THREE from 'three';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
const cache = {};
let head, bin;
export async function loadModels() {
  await MeshoptDecoder.ready; const M = window.AE_MODELS; head = M.head;
  bin = new Uint8Array(await (await fetch('data:application/octet-stream;base64,' + M.data)).arrayBuffer()); M.data = null;
}
// 返回 {ext, bones, lods:[BufferGeometry]}，几何体共享交错缓冲
export function model(name) {
  if (cache[name]) return cache[name]; const m = head[name]; if (!m) throw new Error('缺少模型 ' + name);
  const lods = m.lods.map((L) => {
    const v = new Uint8Array(L.nv * 24), i = new Uint8Array(L.ni * 4);
    MeshoptDecoder.decodeVertexBuffer(v, L.nv, 24, bin.subarray(m.off + L.vo, m.off + L.vo + L.vl)); MeshoptDecoder.decodeIndexBuffer(i, L.ni, 4, bin.subarray(m.off + L.io, m.off + L.io + L.il));
    const s = new THREE.InterleavedBuffer(new Int16Array(v.buffer), 12), b = new THREE.InterleavedBuffer(v, 24), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(s, 3, 0, true)); g.setAttribute('aBone', new THREE.InterleavedBufferAttribute(s, 1, 3, false)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(s, 3, 4, true));
    g.setAttribute('aCol', new THREE.InterleavedBufferAttribute(b, 4, 16, true)); g.setAttribute('aPar', new THREE.InterleavedBufferAttribute(b, 4, 20, true));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(i.buffer), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return g;
  });
  return (cache[name] = { ext: m.ext, bones: m.bones, lods });
}
export const instanced = (g) => { const n = new THREE.InstancedBufferGeometry(); n.index = g.index; for (const k in g.attributes) n.setAttribute(k, g.attributes[k]); n.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return n; };
