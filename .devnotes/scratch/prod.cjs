const {chromium}=require('playwright');(async()=>{const url=process.argv[2],out=process.argv[3];
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:960,height:540},ignoreHTTPSErrors:false});const e=[];
p.on('pageerror',x=>e.push('page '+x.message));p.on('console',m=>m.type()=='error'&&e.push('con '+m.text()));
p.on('response',r=>r.status()>=400&&e.push(r.status()+' '+r.url()));p.on('requestfailed',r=>e.push('fail '+r.url()+' '+r.failure()?.errorText));
const t=Date.now();await p.goto(url,{waitUntil:'domcontentloaded'});await p.waitForTimeout(+process.argv[4]||50000);
await p.screenshot({path:out,timeout:60000});console.log((await p.evaluate(()=>document.body.innerText)).slice(0,500));
console.log('scripts',await p.evaluate(()=>[...document.scripts].map(s=>s.src)));console.log('errors',e);await b.close()})()
