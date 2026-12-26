// meshdump.mjs <glb> <id> <outprefix>: decodes a (meshopt, quantised) GLB and writes vertex data in NORMALISED guitar space
// (same transform as AssetLoader.normalizeGuitar): <out>.pos.f32 (N*3) .nrm.f32 (N*3) .uv.f32 (N*2) .idx.u32 (T*3) .mat.u8 (T) + .json
import fs from 'fs';
import * as THREE from '/home/user/shredder/node_modules/three/build/three.module.js';
import { MeshoptDecoder } from '/home/user/shredder/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
const [file, id, out] = process.argv.slice(2);
const b = fs.readFileSync(file); const jl = b.readUInt32LE(12); const j = JSON.parse(b.slice(20, 20 + jl).toString());
const bin = b.slice(20 + jl + 8);
await MeshoptDecoder.ready;
const views = j.bufferViews.map((bv) => {
  const e = bv.extensions && bv.extensions.EXT_meshopt_compression;
  if (!e) return new Uint8Array(bin.buffer, bin.byteOffset + (bv.byteOffset || 0), bv.byteLength);
  const src = new Uint8Array(bin.buffer, bin.byteOffset + (e.byteOffset || 0), e.byteLength);
  const dst = new Uint8Array(e.count * e.byteStride);
  MeshoptDecoder.decodeGltfBuffer(dst, e.count, e.byteStride, src, e.mode, e.filter);
  return dst;
});
const CT = { 5120: [Int8Array, 1, 127], 5121: [Uint8Array, 1, 255], 5122: [Int16Array, 2, 32767], 5123: [Uint16Array, 2, 65535], 5125: [Uint32Array, 4, 1], 5126: [Float32Array, 4, 1] };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function acc(i) {
  const a = j.accessors[i]; const bv = j.bufferViews[a.bufferView]; const v = views[a.bufferView];
  const [T, sz, max] = CT[a.componentType]; const n = NC[a.type]; const stride = bv.byteStride || (bv.extensions?.EXT_meshopt_compression?.byteStride) || sz * n;
  const dv = new DataView(v.buffer, v.byteOffset + (a.byteOffset || 0));
  const outA = new Float64Array(a.count * n);
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) {
    const o = k * stride + c * sz; let x;
    switch (a.componentType) { case 5120: x = dv.getInt8(o); break; case 5121: x = dv.getUint8(o); break; case 5122: x = dv.getInt16(o, true); break; case 5123: x = dv.getUint16(o, true); break; case 5125: x = dv.getUint32(o, true); break; default: x = dv.getFloat32(o, true); }
    outA[k * n + c] = a.normalized ? Math.max(x / max, -1) : x;
  }
  return { data: outA, count: a.count, n };
}
// scene graph -> world matrices
const world = new Map();
function walk(ni, parent) {
  const nd = j.nodes[ni]; const m = new THREE.Matrix4();
  if (nd.matrix) m.fromArray(nd.matrix); else m.compose(new THREE.Vector3(...(nd.translation || [0, 0, 0])), new THREE.Quaternion(...(nd.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(nd.scale || [1, 1, 1])));
  const w = parent.clone().multiply(m); world.set(ni, w);
  for (const c of nd.children || []) walk(c, w);
}
for (const r of j.scenes[j.scene || 0].nodes) walk(r, new THREE.Matrix4());
const P = [], N = [], U = [], I = [], M = []; let base = 0;
j.nodes.forEach((nd, ni) => {
  if (nd.mesh == null) return; const w = world.get(ni); const nm = new THREE.Matrix3().getNormalMatrix(w);
  const inst = nd.extensions && nd.extensions.EXT_mesh_gpu_instancing;
  const mats = [];
  if (inst) { const t = acc(inst.attributes.TRANSLATION), r = inst.attributes.ROTATION != null ? acc(inst.attributes.ROTATION) : null, s = inst.attributes.SCALE != null ? acc(inst.attributes.SCALE) : null; for (let k = 0; k < t.count; k++) { const m = new THREE.Matrix4().compose(new THREE.Vector3(t.data[k * 3], t.data[k * 3 + 1], t.data[k * 3 + 2]), r ? new THREE.Quaternion(r.data[k * 4], r.data[k * 4 + 1], r.data[k * 4 + 2], r.data[k * 4 + 3]).normalize() : new THREE.Quaternion(), s ? new THREE.Vector3(s.data[k * 3], s.data[k * 3 + 1], s.data[k * 3 + 2]) : new THREE.Vector3(1, 1, 1)); mats.push(w.clone().multiply(m)); } } else mats.push(w);
  for (const wm of mats) for (const pr of j.meshes[nd.mesh].primitives) {
    const p = acc(pr.attributes.POSITION), n = pr.attributes.NORMAL != null ? acc(pr.attributes.NORMAL) : null, u = pr.attributes.TEXCOORD_0 != null ? acc(pr.attributes.TEXCOORD_0) : null;
    const nmat = new THREE.Matrix3().getNormalMatrix(wm); const v = new THREE.Vector3();
    for (let k = 0; k < p.count; k++) { v.set(p.data[k * 3], p.data[k * 3 + 1], p.data[k * 3 + 2]).applyMatrix4(wm); P.push(v.x, v.y, v.z); if (n) { v.set(n.data[k * 3], n.data[k * 3 + 1], n.data[k * 3 + 2]).applyMatrix3(nmat).normalize(); N.push(v.x, v.y, v.z); } else N.push(0, 0, 1); if (u) U.push(u.data[k * 2], u.data[k * 2 + 1]); else U.push(0, 0); }
    const ix = pr.indices != null ? acc(pr.indices).data : Float64Array.from({ length: p.count }, (_, k) => k);
    for (let k = 0; k < ix.length; k += 3) { I.push(base + ix[k], base + ix[k + 1], base + ix[k + 2]); M.push(pr.material ?? 0); }
    base += p.count;
  }
});
// normalise like AssetLoader.normalizeGuitar
const pos = new Float32Array(P), nrm = new Float32Array(N);
const box = new THREE.Box3(); const v = new THREE.Vector3();
for (let k = 0; k < pos.length; k += 3) box.expandByPoint(v.set(pos[k], pos[k + 1], pos[k + 2]));
const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
const target = id === 'bass' ? 1.12 : 1.0;
const e = new THREE.Euler(); if (id === 'ibanez') e.set(Math.PI / 2, 0, Math.PI, 'ZYX'); else e.set(0, 0, -Math.PI / 2, 'ZYX');
const rot = new THREE.Matrix4().makeRotationFromEuler(e); const sc = target / Math.max(size.x, size.y, size.z, 0.001);
const box2 = new THREE.Box3();
for (let k = 0; k < pos.length; k += 3) { v.set(pos[k] - c.x, pos[k + 1] - c.y, pos[k + 2] - c.z).applyMatrix4(rot).multiplyScalar(sc); pos[k] = v.x; pos[k + 1] = v.y; pos[k + 2] = v.z; box2.expandByPoint(v); v.set(nrm[k], nrm[k + 1], nrm[k + 2]).applyMatrix4(rot); nrm[k] = v.x; nrm[k + 1] = v.y; nrm[k + 2] = v.z; }
const c2 = box2.getCenter(new THREE.Vector3());
for (let k = 0; k < pos.length; k += 3) { pos[k] -= c2.x; pos[k + 1] -= c2.y; pos[k + 2] -= c2.z; }
fs.writeFileSync(out + '.pos.f32', Buffer.from(pos.buffer)); fs.writeFileSync(out + '.nrm.f32', Buffer.from(nrm.buffer)); fs.writeFileSync(out + '.uv.f32', Buffer.from(new Float32Array(U).buffer)); fs.writeFileSync(out + '.idx.u32', Buffer.from(new Uint32Array(I).buffer)); fs.writeFileSync(out + '.mat.u8', Buffer.from(new Uint8Array(M)));
fs.writeFileSync(out + '.json', JSON.stringify({ verts: pos.length / 3, tris: I.length / 3, size: box2.getSize(new THREE.Vector3()).toArray(), materials: j.materials.map((m) => m.name) }));
console.log(id, 'verts', pos.length / 3, 'tris', I.length / 3, 'size', box2.getSize(new THREE.Vector3()).toArray().map((x) => +x.toFixed(4)));
