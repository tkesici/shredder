const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
  await page.addInitScript(() => {
    window.__long = [];
    new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] });
    window.__status = [];
    const t0 = performance.now();
    const iv = setInterval(() => { const el = document.getElementById('bootLoaderStatus'); if (el) { const s = el.textContent; const last = window.__status[window.__status.length-1]; if (!last || last[1] !== s) window.__status.push([Math.round(performance.now()-t0), s]); } }, 4);
  });
  await cdp.send('Profiler.start');
  await page.goto(process.argv[2] || 'http://localhost:5173/');
  await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 180000 });
  await page.waitForTimeout(500);
  const { profile } = await cdp.send('Profiler.stop');
  const self = new Map(); const dt = profile.timeDeltas; const byId = new Map(profile.nodes.map(n => [n.id, n]));
  profile.samples.forEach((id, i) => { const n = byId.get(id); const k = `${n.callFrame.functionName||'(anon)'} ${n.callFrame.url.split('/').slice(-1)[0].split('?')[0]}:${n.callFrame.lineNumber}`; self.set(k, (self.get(k)||0) + (dt[i]||0)); });
  // inclusive by top-level app function
  const parent = new Map(); for (const n of profile.nodes) for (const c of (n.children||[])) parent.set(c, n.id);
  const incl = new Map();
  profile.samples.forEach((id, i) => { const seen = new Set(); let cur = id; while (cur) { const n = byId.get(cur); const u = n.callFrame.url; if (u.includes('/src/')) { const k = `${n.callFrame.functionName||'(anon)'} ${u.split('/').slice(-1)[0].split('?')[0]}:${n.callFrame.lineNumber}`; if (!seen.has(k)) { seen.add(k); incl.set(k, (incl.get(k)||0) + (dt[i]||0)); } } cur = parent.get(cur); } });
  const topAll = (m, re) => [...m.entries()].filter(([k]) => re.test(k)).sort((a,b)=>b[1]-a[1]).map(([k,v]) => `${(v/1000).toFixed(1).padStart(7)}ms  ${k}`).join('\n');
  const top = (m, n) => [...m.entries()].sort((a,b)=>b[1]-a[1]).slice(0,n).map(([k,v]) => `${(v/1000).toFixed(0).padStart(7)}ms  ${k}`).join('\n');
  console.log('--- SELF\n'+top(self, 25)); console.log('--- INCLUSIVE (src)\n'+top(incl, 45));
  console.log('--- StageTextures inclusive\n' + topAll(incl, /StageTextures|GuitarDetail.ts:7[0-9][0-9]/));
  console.log('status', JSON.stringify(await page.evaluate(() => window.__status)));
  console.log('long', JSON.stringify(await page.evaluate(() => window.__long)));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
