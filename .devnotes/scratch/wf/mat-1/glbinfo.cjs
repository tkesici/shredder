const fs=require('fs');
for(const f of process.argv.slice(2)){
  const b=fs.readFileSync(f); const len=b.readUInt32LE(12); const j=JSON.parse(b.slice(20,20+len).toString());
  console.log('==',f.split('/').pop(), 'meshes',j.meshes?.length,'mats',j.materials?.length,'tex',j.textures?.length,'img',j.images?.length, 'ext', (j.extensionsUsed||[]).join(','));
  (j.images||[]).forEach((im,i)=>{const bv=j.bufferViews[im.bufferView]; console.log('  img',i,im.mimeType,im.name||'',bv?bv.byteLength:'')});
  (j.materials||[]).forEach((m,i)=>{const p=m.pbrMetallicRoughness||{}; console.log('  mat',i,m.name,'base',p.baseColorFactor?.map(x=>+x.toFixed(2)).join(','),'bct',p.baseColorTexture?.index,'mr',p.metallicFactor,p.roughnessFactor,'mrt',p.metallicRoughnessTexture?.index,'nt',m.normalTexture?.index,'ot',m.occlusionTexture?.index,'em',m.emissiveTexture?.index, m.alphaMode||'', m.doubleSided?'DS':'', JSON.stringify(m.extensions||{}))});
  (j.meshes||[]).forEach((m,i)=>{console.log('  mesh',i,m.name,m.primitives.map(p=>`mat${p.material} v${j.accessors[p.attributes.POSITION].count} ${Object.keys(p.attributes).join('/')}`).join(' | '))});
}
