const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']});
const p=await b.newPage({viewport:{width:640,height:360}});const e=[];p.on('pageerror',x=>e.push(x.message));
await p.goto(process.argv[2]||'http://localhost:5173/');
await p.waitForFunction(()=>+(document.getElementById('bootLoaderPct').textContent.match(/\d+/)||[0])[0]>=82,null,{timeout:120000,polling:50});
await p.screenshot({path:'boot82.png'});console.log(await p.evaluate(()=>document.getElementById('bootLoaderPct').textContent));
await p.waitForFunction(()=>window.__shredder?.controller&&!document.getElementById('launchScreen').classList.contains('hidden'),null,{timeout:120000});
await p.click('#btnEnterStage');await p.waitForTimeout(500);
await p.evaluate(()=>{const s=window.__shredder.stageScene;cancelAnimationFrame(s.animFrameId);s.running=false;});
const el=()=>p.evaluate(()=>[window.__shredder.controller.songElapsed,window.__shredder.controller.missesCount]);
await p.evaluate(()=>window.__shredder.controller.startOrRestartSong());await p.waitForTimeout(1500);
await p.keyboard.press('o');await p.waitForTimeout(300);const a=await el();await p.waitForTimeout(2500);const c=await el();
await p.keyboard.press('o');await p.waitForTimeout(1500);const d=await el();console.log('open',a,'after 2.5s',c,'resumed',d);
await p.evaluate(()=>window.__shredder.controller.setMode('freeplay'));
const key=(k,c)=>p.evaluate(([key,code])=>{window.dispatchEvent(new KeyboardEvent('keydown',{key,code}));window.dispatchEvent(new KeyboardEvent('keyup',{key,code}));const g=window.__shredder.controller;return [g.lastReadout,g.chordBank]},[k,c]);
console.log('QWERTZ y',await key('y','KeyZ'),'TR ı',await key('ı','KeyI'),'QWERTY n',await key('n','KeyN'));
console.log('err',e);await b.close()})()
