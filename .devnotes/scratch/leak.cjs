const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:640,height:360}});const e=[];p.on('pageerror',x=>e.push(x.message));
await p.goto('http://localhost:5173/');await p.waitForFunction(()=>window.__shredder&&!document.getElementById('launchScreen').classList.contains('hidden'),null,{timeout:120000});
await p.waitForFunction(()=>[...document.querySelectorAll('[data-char]')].every(x=>!x.disabled),null,{timeout:120000});
for(let r=0;r<3;r++)for(const c of ['devon','chloe','maya','alex']){await p.click(`[data-char="${c}"]`);await p.waitForTimeout(1200);console.log(r,c,await p.evaluate(()=>{const i=window.__shredder.stageScene.engine.renderer.info;return JSON.stringify([i.memory,i.programs.length])}));}
console.log('err',e);await b.close()})()
