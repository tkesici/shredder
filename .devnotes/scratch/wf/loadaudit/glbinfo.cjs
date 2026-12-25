// Offline GLB inventory: node glbinfo.cjs <modelsDir> > out/glb.json ; prints a table to stderr
const fs = require('fs'), path = require('path');
function imgSize(buf, mime) {
  try {
    if (mime === 'image/png') return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
    if (mime === 'image/jpeg') { let o = 2; while (o < buf.length) { if (buf[o] !== 0xff) { o++; continue; } const m = buf[o + 1]; const len = buf.readUInt16BE(o + 2); if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [buf.readUInt16BE(o + 7), buf.readUInt16BE(o + 5)]; o += 2 + len; } }
    if (mime === 'image/webp') { const f = buf.toString('ascii', 12, 16); if (f === 'VP8 ') return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff]; if (f === 'VP8L') { const b = buf.readUInt32LE(21); return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1]; } if (f === 'VP8X') return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3)]; }
    if (mime === 'image/ktx2') return [buf.readUInt32LE(20), buf.readUInt32LE(24)];
  } catch (e) {}
  return [0, 0];
}
const dir = process.argv[2]; const out = {};
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.glb')).sort()) {
  const b = fs.readFileSync(path.join(dir, f));
  const jsonLen = b.readUInt32LE(12); const json = JSON.parse(b.toString('utf8', 20, 20 + jsonLen));
  const binStart = 20 + jsonLen + 8; const bin = b.subarray(binStart);
  const bv = json.bufferViews || []; const acc = json.accessors || [];
  const images = (json.images || []).map((im, i) => { const v = bv[im.bufferView]; const data = bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength); const [w, h] = imgSize(data, im.mimeType); return { i, name: im.name, mime: im.mimeType, bytes: v.byteLength, w, h }; });
  const imgBytes = images.reduce((a, x) => a + x.bytes, 0);
  let verts = 0, tris = 0, prims = 0; const attrSets = new Set();
  for (const m of json.meshes || []) for (const p of m.primitives) { prims++; verts += acc[p.attributes.POSITION].count; tris += (p.indices !== undefined ? acc[p.indices].count : acc[p.attributes.POSITION].count) / 3; attrSets.add(Object.keys(p.attributes).sort().join('+') + (p.targets ? '+morph' + p.targets.length : '')); }
  const texOf = (t) => t === undefined ? null : (() => { const tex = json.textures[t.index]; const src = tex.source !== undefined ? tex.source : (tex.extensions && Object.values(tex.extensions)[0].source); const im = images[src]; return `${im.w}x${im.h}`; })();
  const mats = (json.materials || []).map(m => { const p = m.pbrMetallicRoughness || {}; return { name: m.name, base: texOf(p.baseColorTexture), mr: texOf(p.metallicRoughnessTexture), normal: texOf(m.normalTexture), occ: texOf(m.occlusionTexture), emissive: texOf(m.emissiveTexture), alphaMode: m.alphaMode || 'OPAQUE', doubleSided: !!m.doubleSided, metallic: p.metallicFactor, rough: p.roughnessFactor, ext: Object.keys(m.extensions || {}) }; });
  let animBytes = 0; const animAcc = new Set(); for (const a of json.animations || []) for (const s of a.samplers) { animAcc.add(s.input); animAcc.add(s.output); }
  const viewBytes = (i) => { const a = acc[i]; if (a.bufferView === undefined) return 0; const comp = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[a.componentType]; const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type]; return a.count * comp * n; };
  for (const i of animAcc) animBytes += viewBytes(i);
  out[f] = { bytes: b.length, jsonBytes: jsonLen, binBytes: bin.length, imgBytes, otherBin: bin.length - imgBytes, extUsed: json.extensionsUsed || [], extReq: json.extensionsRequired || [], nodes: (json.nodes || []).length, skins: (json.skins || []).map(s => s.joints.length), meshes: (json.meshes || []).length, prims, verts, tris: Math.round(tris), attrSets: [...attrSets], materials: mats, images, animations: (json.animations || []).map(a => ({ name: a.name, channels: a.channels.length })), animRawBytes: animBytes, generator: json.asset && json.asset.generator };
}
fs.writeFileSync(process.argv[3] || 'out/glb.json', JSON.stringify(out, null, 1));
for (const [f, o] of Object.entries(out)) {
  console.log(`${f.padEnd(22)} ${String(o.bytes).padStart(7)} B  img=${String(o.imgBytes).padStart(6)} (${Math.round(100 * o.imgBytes / o.bytes)}%) geo+anim=${String(o.otherBin).padStart(6)} json=${String(o.jsonBytes).padStart(6)}  prims=${o.prims} verts=${o.verts} tris=${o.tris} skins=${JSON.stringify(o.skins)} mats=${o.materials.length} anims=${o.animations.length} ext=${o.extUsed.join(',')}`);
  for (const im of o.images) console.log(`    img${im.i} ${im.mime} ${im.w}x${im.h} ${im.bytes} B ${im.name || ''}`);
  for (const m of o.materials) console.log(`    mat "${m.name}" base=${m.base} mr=${m.mr} normal=${m.normal} occ=${m.occ} em=${m.emissive} alpha=${m.alphaMode} ds=${m.doubleSided} metal=${m.metallic} rough=${m.rough} ext=${m.ext.join(',')}`);
  if (o.animations.length) console.log(`    anims: ${o.animations.map(a => a.name + ':' + a.channels).join(' ')} rawBytes=${o.animRawBytes}`);
  console.log(`    attrs: ${o.attrSets.join(' | ')}`);
}
