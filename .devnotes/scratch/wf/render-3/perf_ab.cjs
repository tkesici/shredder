// perf_ab.cjs <out.json> [frames per chunk] [chunks] [cams, e.g. 1,0] — baseline, the trunk's minimal tier and this tree's minimal tier in ONE browser, interleaved, hand-stepped frames.
const { chromium } = require('playwright');
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/rv.cjs');
const fs = require('fs');
const outFile = process.argv[2]; const CHUNK = +(process.argv[3] || 4); const CHUNKS = +(process.argv[4] || 15); const CAM_LIST = (process.argv[5] || '1,0').split(',').map(Number);
const PAGES = [['base', 'http://localhost:5173/'], ['trunkmin', 'http://localhost:5294/?quality=minimal'], ['minimal', 'http://localhost:5194/?quality=minimal']];
const CAMS = ['TPS', 'POV', 'Front', 'Arena'];
const stat = (a) => { const s = [...a].sort((x, y) => x - y); const mean = a.reduce((p, c) => p + c, 0) / a.length; const q = s.slice(0, Math.max(1, s.length >> 2)); return { mean: +mean.toFixed(1), med: +s[s.length >> 1].toFixed(1), min: +s[0].toFixed(1), max: +s[s.length - 1].toFixed(1), q1mean: +(q.reduce((p, c) => p + c, 0) / q.length).toFixed(1) }; };
(async () => {
  const browser = await chromium.launch({ args: R.L.GL_ARGS });
  const pages = [];
  const t0 = Date.now();
  for (const [label, url] of PAGES) {
    const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url);
    pages.push({ label, page, errors });
  }
  for (const p of pages) {
    await p.page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 420000 });
    p.bootMs = Date.now() - t0;
  }
  for (const p of pages) {
    await R.L.enterStage(p.page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 200 });
    await R.freeze(p.page);
    p.tier = await p.page.evaluate(() => { const s = window.__shredder.stageScene; s.elapsed = 40; return s.engine.qualityTier || 'n/a'; });
    await p.page.evaluate(() => {
      window.__measure = (n) => {
        const s = window.__shredder.stageScene; const r = s.engine.renderer; const gl = r.getContext(); const px = new Uint8Array(4); const out = [];
        for (let i = 0; i < n; i++) {
          const a = performance.now(); s.hype = 0.3; s.beatPulse = 0; s.update(1 / 60);
          const b = performance.now(); s.cullCrowd(); s.engine.render(s.camera, a);
          const c = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          const d = performance.now(); out.push([b - a, c - b, d - c, r.info.render.calls, r.info.render.triangles]);
        }
        return out;
      };
    });
  }
  const res = {};
  for (const cam of CAM_LIST) {
    for (const p of pages) { await R.clickCam(p.page, cam); await R.stepRender(p.page, null, { steps: 100 }); await p.page.evaluate(() => window.__measure(4)); }
    const acc = Object.fromEntries(pages.map((p) => [p.label, []]));
    for (let k = 0; k < CHUNKS; k++) for (const p of [0, 1, 2].map((i) => pages[(i + k) % pages.length])) acc[p.label].push(...await p.page.evaluate((n) => window.__measure(n), CHUNK));
    res[CAMS[cam]] = {};
    for (const p of pages) {
      const f = acc[p.label];
      res[CAMS[cam]][p.label] = { total: stat(f.map((x) => x[0] + x[1] + x[2])), update: stat(f.map((x) => x[0])), renderJs: stat(f.map((x) => x[1])), calls: stat(f.map((x) => x[3])), tris: stat(f.map((x) => x[4])), frames: f.length, seq: f.map((x) => Math.round(x[0] + x[1] + x[2])) };
    }
    const b = res[CAMS[cam]].base.total;
    console.log(CAMS[cam], pages.map((p) => { const t = res[CAMS[cam]][p.label]; return `${p.label}: mean ${t.total.mean} med ${t.total.med} max ${t.total.max} (x${(t.total.mean / b.mean).toFixed(3)} mean, x${(t.total.med / b.med).toFixed(3)} med, x${(t.total.min / b.min).toFixed(3)} min, x${(t.total.q1mean / b.q1mean).toFixed(3)} fastest quarter) upd ${t.update.mean} js ${t.renderJs.mean} calls ${t.calls.mean} tris ${Math.round(t.tris.mean / 1000)}k`; }).join(' | '));
  }
  const meta = pages.map((p) => ({ label: p.label, tier: p.tier, bootMs: p.bootMs, errors: p.errors }));
  fs.writeFileSync(outFile, JSON.stringify({ meta, res }, null, 1));
  console.log(JSON.stringify(meta));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
