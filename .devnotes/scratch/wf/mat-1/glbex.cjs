const fs=require('fs');const out=process.argv[2];
for(const f of process.argv.slice(3)){
  const b=fs.readFileSync(f); const len=b.readUInt32LE(12); const j=JSON.parse(b.slice(20,20+len).toString());
  const binStart=20+len+8;
  (j.images||[]).forEach((im,i)=>{const bv=j.bufferViews[im.bufferView]; if(bv.extensions) {console.log('compressed bv',f);return;} fs.writeFileSync(`${out}/${f.split('/').pop().replace('.glb','')}_${i}.webp`, b.slice(binStart+(bv.byteOffset||0), binStart+(bv.byteOffset||0)+bv.byteLength));});
}
