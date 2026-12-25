const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:960,height:540}});const e=[];p.on('pageerror',x=>e.push(x.message));p.on('console',m=>m.type()=='error'&&e.push(m.text()));
await p.goto('http://localhost:5173/');await p.waitForFunction(()=>window.__shredder&&!document.getElementById('launchScreen').classList.contains('hidden'),null,{timeout:120000});
await p.waitForTimeout(1500);await p.screenshot({path:'v_launch.jpg',type:'jpeg'});
await p.waitForFunction(()=>[...document.querySelectorAll('[data-venue],[data-char]')].every(x=>!x.disabled),null,{timeout:120000});
await p.click('#btnEnterStage');
for(const v of ['hall','club','festival']){await p.evaluate(v=>document.querySelector(`[data-stage-venue="${v}"]`).click(),v);
for(const c of [0,2,3]){await p.evaluate(c=>document.querySelector(`[data-cam="${c}"]`).click(),c);await p.waitForTimeout(3500);await p.screenshot({path:`v_${v}_${c}.jpg`,type:'jpeg'});}}
console.log('errors',e);await b.close()})()
