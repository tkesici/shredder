// Production build: (1) how long the post-reveal streaming takes when only every Nth launch-screen frame reaches the GPU
// (probe ablation launchFrameSkip), (2) whether picking headwear / shades on the launch screen compiles new programs.
//   node e2.cjs [skip=4] [out=out/e2]
const fs = require('fs'); const path = require('path'); const os = require('os');
const { chromium } = require('playwright');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const skip = +(process.argv[2] || 4); const out = process.argv[3] || 'out/e2';
(async () => {
  const res = { skip, loadAvgStart: os.loadavg(), steps: [], errors: [] };
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => res.errors.push('PAGEERROR ' + e.message));
  await page.addInitScript(`window.__probeOpts = ${JSON.stringify({ launchFrameSkip: skip })};`);
  await page.addInitScript(fs.readFileSync(path.join(__dirname, 'probe.js'), 'utf8'));
  await page.goto('http://127.0.0.1:5190/');
  await page.waitForFunction(() => window.__probe && window.__probe.marks.some((m) => m[1] === 'buttons-enabled'), null, { timeout: 480000, polling: 100 });
  const state = (label) => page.evaluate((label) => { const P = window.__probe; const linked = P.programs.filter((p) => p.tLink !== undefined); return { label, t: Math.round(performance.now()), programs: linked.length, last: linked.slice(-3).map((p) => `${p.id}:${p.type}:${p.defines.filter((d) => /SKINNING|INSTANCING|DOUBLE_SIDED|FLIP_SIDED|CLEARCOAT|USE_MAP|ALPHATEST|OPAQUE/.test(d)).join('+')}`) }; }, label);
  const frames = (n) => page.evaluate((k) => new Promise((resolve) => { const f = () => (k-- <= 0 ? resolve() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  res.marks = await page.evaluate(() => window.__probe.marks);
  res.steps.push(await state('settled')); console.log(JSON.stringify(res.marks), JSON.stringify(res.steps[0]));
  await page.evaluate(() => { window.__probe.frameSkipOff = true; });
  for (const sel of ['[data-headwear="beanie"]', '[data-headwear="cap"]', '[data-headwear="swept"]', '#btnToggleShades']) {
    const ok = await page.evaluate((s) => { const el = document.querySelector(s); if (!el) return false; el.click(); return true; }, sel);
    await frames(3);
    const st = await state(sel + (ok ? '' : ' (NOT FOUND)')); res.steps.push(st); console.log(JSON.stringify(st));
  }
  res.headwearValues = await page.evaluate(() => [...document.querySelectorAll('[data-headwear]')].map((b) => b.dataset.headwear));
  Object.assign(res, await page.evaluate(() => { const P = window.__probe; return { skipped: P.skipped, gaps: P.gaps.length, programs: P.programs.filter((p) => p.tLink !== undefined).map((p) => ({ id: p.id, t: Math.round(p.tLink), type: p.type, name: p.name, defines: p.defines, lights: p.lights })) }; }));
  res.loadAvgEnd = os.loadavg();
  fs.writeFileSync(path.resolve(__dirname, out + '.json'), JSON.stringify(res));
  await browser.close();
  console.log('headwear values', JSON.stringify(res.headwearValues), 'skipped', JSON.stringify(res.skipped), 'errors', JSON.stringify(res.errors), 'load', JSON.stringify(res.loadAvgStart.map((x) => +x.toFixed(2))), JSON.stringify(res.loadAvgEnd.map((x) => +x.toFixed(2))));
})().catch((e) => { console.error(e); process.exit(1); });
