// node fence.cjs <url> [noSpinner]  — how much of the boot is spent waiting for GPU fences
const { chromium } = require('playwright');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const [url, noSpinner] = process.argv.slice(2);
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.addInitScript(`window.__probeOpts = ${JSON.stringify({ noSpinner: !!noSpinner })};`);
  await page.addInitScript({ path: __dirname + '/probe.js' });
  await page.addInitScript(() => {
    const G = WebGL2RenderingContext.prototype; const F = (window.__F = { fences: [], open: new Map() });
    const fs = G.fenceSync; G.fenceSync = function (...a) { const f = fs.apply(this, a); if (f) F.open.set(f, [performance.now(), 0]); return f; };
    const cw = G.clientWaitSync; G.clientWaitSync = function (f, ...a) { const r = cw.call(this, f, ...a); const o = F.open.get(f); if (o) { o[1]++; if (r !== this.TIMEOUT_EXPIRED) { F.fences.push([Math.round(o[0]), +(performance.now() - o[0]).toFixed(1), o[1]]); F.open.delete(f); } } return r; };
  });
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__P && window.__P.reveal !== null, null, { timeout: 400000, polling: 100 });
  const r = await page.evaluate(() => ({ reveal: Math.round(window.__P.reveal), fences: window.__F.fences, marks: performance.getEntriesByType('mark').map((m) => [m.name, Math.round(m.startTime)]), long: window.__P.long }));
  const w = r.fences.map((f) => f[1]).sort((a, b) => a - b); const sum = w.reduce((s, v) => s + v, 0);
  console.log(JSON.stringify({ reveal: r.reveal, n: w.length, sumMs: Math.round(sum), min: w[0], p10: w[Math.floor(w.length * 0.1)], median: w[w.length >> 1], p90: w[Math.floor(w.length * 0.9)], max: w[w.length - 1], polls: r.fences.reduce((s, f) => s + f[2], 0), under6: w.filter((x) => x < 6).length, under10: w.filter((x) => x < 10).length, marks: r.marks, longMax: Math.max(0, ...r.long.map((l) => l[1])) }));
  require('fs').writeFileSync(__dirname + '/out/fence_' + (noSpinner ? 'ns' : 'sp') + '.json', JSON.stringify(r));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
