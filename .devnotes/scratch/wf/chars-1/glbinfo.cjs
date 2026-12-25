// Prints the structure of a GLB: meshes, materials, textures, images, skins.
const fs = require('fs');
for (const f of process.argv.slice(2)) {
  const buf = fs.readFileSync(f);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
  console.log('=====', f.split('/').pop(), 'bytes', buf.length);
  console.log('extensionsUsed', json.extensionsUsed, 'required', json.extensionsRequired);
  console.log('generator', json.asset && json.asset.generator);
  const imgs = json.images || [];
  imgs.forEach((im, i) => {
    const bv = json.bufferViews[im.bufferView];
    console.log(`  image ${i} ${im.name || ''} ${im.mimeType} bytes=${bv ? bv.byteLength : '?'}`);
  });
  (json.textures || []).forEach((t, i) => console.log(`  texture ${i} source=${t.source} ext=${JSON.stringify(t.extensions || {})} sampler=${JSON.stringify((json.samplers||[])[t.sampler]||{})}`));
  (json.materials || []).forEach((m, i) => {
    const p = m.pbrMetallicRoughness || {};
    console.log(`  material ${i} "${m.name}" base=${JSON.stringify(p.baseColorFactor)} map=${p.baseColorTexture ? p.baseColorTexture.index : '-'} mr=${p.metallicRoughnessTexture ? p.metallicRoughnessTexture.index : '-'} metal=${p.metallicFactor} rough=${p.roughnessFactor} normal=${m.normalTexture ? m.normalTexture.index + ' s=' + m.normalTexture.scale : '-'} occ=${m.occlusionTexture ? m.occlusionTexture.index : '-'} emis=${m.emissiveTexture ? m.emissiveTexture.index : '-'} alpha=${m.alphaMode || 'OPAQUE'} cutoff=${m.alphaCutoff} ds=${m.doubleSided} ext=${JSON.stringify(m.extensions || {})}`);
  });
  (json.meshes || []).forEach((m, i) => {
    m.primitives.forEach((pr, j) => {
      const pos = json.accessors[pr.attributes.POSITION];
      const idx = pr.indices !== undefined ? json.accessors[pr.indices] : null;
      console.log(`  mesh ${i} "${m.name}" prim ${j} mat=${pr.material} verts=${pos.count} tris=${idx ? idx.count / 3 : pos.count / 3} attrs=${Object.keys(pr.attributes).join(',')} targets=${pr.targets ? pr.targets.length : 0}`);
    });
  });
  (json.skins || []).forEach((s, i) => console.log(`  skin ${i} joints=${s.joints.length}`));
  const nodeNames = (json.nodes || []).map((n) => n.name);
  console.log('  nodes', nodeNames.length, 'meshNodes:', (json.nodes || []).filter((n) => n.mesh !== undefined).map((n) => `${n.name}(mesh ${n.mesh}${n.skin !== undefined ? ',skin ' + n.skin : ''})`).join(' '));
}
