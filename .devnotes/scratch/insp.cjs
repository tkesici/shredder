const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:320,height:240}});await p.goto('http://localhost:5173/');
await p.waitForFunction(()=>window.__shredder&&!document.getElementById('launchScreen').classList.contains('hidden'),null,{timeout:120000});
await p.waitForFunction(()=>!document.querySelector('[data-char="maya"]').disabled&&!document.querySelector('[data-char="devon"]').disabled,null,{timeout:120000});
console.log(await p.evaluate(()=>{const {assets,THREE}=window.__shredder;const out=[];
for(const c of ['devon','maya']){const t=assets.getCharacterSync(c).template;t.updateMatrixWorld(true);t.traverse(o=>{if(!o.isMesh)return;const g=o.geometry;const bb=new THREE.Box3().setFromObject(o);
out.push([c,o.name,o.visible,o.material.name,o.material.color.getHexString(),!!o.material.map,Object.keys(g.attributes).join(),g.attributes.position.count,bb.min.toArray().map(x=>x.toFixed(2)),bb.max.toArray().map(x=>x.toFixed(2))].join(' '));
if(/casualsuit/.test(o.name)){const v=new THREE.Vector3(),n=o.skeleton.bones.map(b=>b.name),si=g.attributes.skinIndex,sw=g.attributes.skinWeight;const rows=[];
for(let i=0;i<g.attributes.position.count;i++){o.getVertexPosition(i,v).applyMatrix4(o.matrixWorld);if(v.x>0.2&&v.y>1){const w={};for(let k=0;k<4;k++){const ww=sw.getComponent(i,k);if(ww>.01)w[n[si.getComponent(i,k)]]=(w[n[si.getComponent(i,k)]]||0)+ +ww.toFixed(2);}rows.push([v.x,v.y,v.z,JSON.stringify(w)]);}}
rows.sort((a,b)=>b[0]-a[0]);out.push(rows.length+'');rows.filter((_,i)=>i<30||i%25==0).slice(0,60).forEach(r=>out.push(r.map(x=>typeof x=='number'?x.toFixed(3):x).join(' ')));}});
for(const b of ['LeftArm','LeftForeArm','LeftHand','Head','HeadTop_End']){const x=t.getObjectByName(b);if(x)out.push(b+' '+x.getWorldPosition(new THREE.Vector3()).toArray().map(x=>x.toFixed(3)))}}
return out.join('\n')}));await b.close()})()
