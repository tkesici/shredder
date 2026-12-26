// perf3.cjs <out.json> <tiers csv> [chunk] [chunks] — candidate (5179) and trunk (5279) in ONE browser, chunks alternated,
// hand-stepped frames: third and first person, standing and walking, per quality tier. Frame = update + render + a pixel read (flush).
const { chromium } = require('playwright');
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/rv.cjs');
const fs = require('fs');
const outFile = process.argv[2]; const TIERS = (process.argv[3] || 'full').split(','); const CHUNK = +(process.argv[4] || 6); const CHUNKS = +(process.argv[5] || 4);
const PAGES0 = [['cand', 'http://localhost:5179/'], ['trunk', 'http://localhost:5279/']]; const PAGES = process.env.ORDER === 'rev' ? [...PAGES0].reverse() : PAGES0;
const stat = (a) => { const s = [...a].sort((x, y) => x - y); const mean = a.reduce((p, c) => p + c, 0) / a.length; const q = s.slice(0, Math.max(1, s.length >> 2)); return { mean: +mean.toFixed(1), med: +s[s.length >> 1].toFixed(1), min: +s[0].toFixed(1), fastQ: +(q.reduce((p, c) => p + c, 0) / q.length).toFixed(1) }; };
(async () => {
  const browser = await chromium.launch({ args: R.L.GL_ARGS });
  const pages = [];
  for (const [label, url] of PAGES) {
    const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
    const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
    await page.addInitScript(`(() => { const P = WebGL2RenderingContext.prototype; window.__draws = 0; window.__links = 0; for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[n]; P[n] = function (...a) { window.__draws++; return o.apply(this, a); }; } const l = P.linkProgram; P.linkProgram = function (...a) { window.__links++; return l.apply(this, a); }; })();`);
    await page.goto(url);
    pages.push({ label, page, errors });
  }
  for (const p of pages) await p.page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 420000 });
  for (const p of pages) {
    await p.page.click('#btnEnterStage'); await p.page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder.stageScene.previewMode === 'off', null, { timeout: 300000 }); await p.page.waitForTimeout(1500);
    await R.freeze(p.page);
    await p.page.evaluate(() => {
      const s = window.__shredder.stageScene; s.elapsed = 40;
      let dir = 1;
      window.__measure = (n, walk) => {
        const r = s.engine.renderer; const gl = r.getContext(); const px = new Uint8Array(4); const out = [];
        for (let i = 0; i < n; i++) {
          if (walk) { if (s.playerX > 3) dir = -1; else if (s.playerX < -3) dir = 1; s.setMoveInput(dir, 0, false); } else s.setMoveInput(0, 0, false);
          const d0 = window.__draws; const l0 = window.__links; const a = performance.now(); s.hype = 0.3; s.beatPulse = 0; s.update(1 / 30);
          const b = performance.now(); s.cullCrowd(); s.engine.render(s.camera, a);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          const d = performance.now(); out.push([b - a, d - b, window.__draws - d0, window.__links - l0, r.info.render.triangles, r.info.render.calls]);
        }
        s.setMoveInput(0, 0, false);
        return out;
      };
    });
  }
  const res = {}; const links = {};
  for (const tier of TIERS) {
    for (const p of pages) p.tier = await p.page.evaluate((t) => { const s = window.__shredder.stageScene; s.engine.setQualityTier(t); s.update(0.03); return s.engine.qualityTier; }, tier);
    for (const cam of (process.env.CAMS || '0,1').split(',').map(Number)) {
      for (const p of pages) { await R.clickCam(p.page, cam); await p.page.evaluate(() => { const s = window.__shredder.stageScene; s.playerX = 0; s.playerZ = 1.85; s.lookYaw = 0; s.lookPitch = 0; s.elapsed = 40; for (let i = 0; i < 40; i++) s.update(1 / 30); window.__measure(3, true); window.__measure(3, false); }); }
      for (const walk of (process.env.WALKS || '0,1').split(',').map((x) => x === '1')) {
        const acc = Object.fromEntries(pages.map((p) => [p.label, []]));
        for (let k = 0; k < CHUNKS; k++) for (const p of (k % 2 ? [...pages].reverse() : pages)) acc[p.label].push(...await p.page.evaluate(([n, w]) => window.__measure(n, w), [CHUNK, walk]));
        const key = `${tier}_${['TPS', 'POV'][cam]}_${walk ? 'walk' : 'stand'}`;
        res[key] = {};
        for (const p of pages) { const f = acc[p.label]; res[key][p.label] = { total: stat(f.map((x) => x[0] + x[1])), update: stat(f.map((x) => x[0])), render: stat(f.map((x) => x[1])), draws: stat(f.map((x) => x[2])), links: f.reduce((s, x) => s + x[3], 0), tris: stat(f.map((x) => x[4])), calls: stat(f.map((x) => x[5])), frames: f.length }; }
        const c = res[key].cand, t = res[key].trunk;
        console.log(key.padEnd(20), `cand total mean ${c.total.mean} med ${c.total.med} fastQ ${c.total.fastQ} | trunk mean ${t.total.mean} med ${t.total.med} fastQ ${t.total.fastQ} | ratio mean ${(c.total.mean / t.total.mean).toFixed(3)} med ${(c.total.med / t.total.med).toFixed(3)} fastQ ${(c.total.fastQ / t.total.fastQ).toFixed(3)} | draws ${c.draws.mean}/${t.draws.mean} (med ${c.draws.med}/${t.draws.med}) links ${c.links}/${t.links} tris ${c.tris.med}/${t.tris.med} calls ${c.calls.med}/${t.calls.med} tier ${pages.map((p) => p.tier)}`);
      }
    }
  }
  const meta = [];
  for (const p of pages) meta.push({ label: p.label, programs: await p.page.evaluate(() => window.__shredder.stageScene.engine.renderer.info.programs.length), errors: p.errors });
  console.log(JSON.stringify(meta));
  fs.writeFileSync(outFile, JSON.stringify({ meta, res }, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
