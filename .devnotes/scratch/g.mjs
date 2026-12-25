import fs from 'fs';
for(const f of process.argv.slice(2)){const b=fs.readFileSync(f);const n=b.readUInt32LE(12);const j=JSON.parse(b.slice(20,20+n));
console.log(f);const names=j.nodes.map(x=>x.name);
for(const s of ['Hips','Spine2','LeftArm','LeftHand','LeftHandThumb3','LeftHandPinky3','LeftHandThumb4','Head','LeftEye'])process.stdout.write(s+':'+names.filter(x=>x===s||x?.endsWith(':'+s)).length+' ');
console.log('\nroots',j.scenes[0].nodes.map(i=>JSON.stringify({n:j.nodes[i].name,s:j.nodes[i].scale,r:j.nodes[i].rotation,t:j.nodes[i].translation})).join());
console.log(j.nodes.filter(x=>x.scale&&x.scale.some(v=>Math.abs(v-1)>.01)).map(x=>x.name+x.scale).slice(0,8), j.meshes.map(m=>m.name+':'+m.primitives.map(p=>j.accessors[p.attributes.POSITION].count+(p.indices===undefined?'noidx':'')+(p.targets?'T':''))+' '+j.materials[m.primitives[0].material]?.name).join(' | '))}
