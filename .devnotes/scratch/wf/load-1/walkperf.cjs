// s2_walkperf.cjs <out.json> [frames per chunk] [chunks] — baseline vs trunk minimal (and full), standing vs walking, one browser, interleaved.
const { chromium } = require('playwright');
const R = require('../render-review/rv.cjs');   // load-1 copy: reference = the tree before this stage (5297), candidate = 5196, same tier
const fs = require('fs');
const outFile = process.argv[2]; const CHUNK = +(process.argv[3] || 10); const CHUNKS = +(process.argv[4] || 4);
const TIER = process.env.TIER || 'minimal';
const ALL = [['base', `http://localhost:5297/?quality=${TIER}`], ['cand', `http://localhost:5196/?quality=${TIER}`]];
const PAGES = ALL.filter((p) => !process.env.ONLY || process.env.ONLY.split(',').includes(p[0]));
const CAM_LIST = (process.env.CAMS || '0,1').split(',').map(Number);
const stat = (a) => { const s = [...a].sort((x, y) => x - y); const mean = a.reduce((p, c) => p + c, 0) / a.length; const q = s.slice(0, Math.max(1, s.length >> 2)); return { mean: +mean.toFixed(1), med: +s[s.length >> 1].toFixed(1), min: +s[0].toFixed(1), fastQ: +(q.reduce((p, c) => p + c, 0) / q.length).toFixed(1) }; };
(async () => {
  const browser = await chromium.launch({ args: R.L.GL_ARGS });
  const pages = [];
  for (const [label, url] of PAGES) {
    const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(`(() => { const P = WebGL2RenderingContext.prototype; window.__draws = 0; for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[n]; P[n] = function (...a) { window.__draws++; return o.apply(this, a); }; } })();`);
    await page.goto(url);
    pages.push({ label, page, errors });
  }
  for (const p of pages) await p.page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 420000 });
  for (const p of pages) {
    await p.page.waitForFunction(() => performance.getEntriesByName('shredder:background-idle').length > 0 || performance.getEntriesByName('shredder:reveal').length === 0, null, { timeout: 420000, polling: 500 });
    await R.L.enterStage(p.page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 200 });
    await p.page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 120000 });
    await R.freeze(p.page);
    await p.page.evaluate(() => {
      const s = window.__shredder.stageScene; s.elapsed = 40;
      let dir = 1;
      // Which way a positive input moves the lead
      s.playerX = 0; s.setMoveInput(1, 0, false); for (let i = 0; i < 6; i++) s.update(1 / 30); const sign = Math.sign(s.playerX) || 1; s.setMoveInput(0, 0, false); s.playerX = 0;
      window.__measure = (n, walk) => {
        const r = s.engine.renderer; const gl = r.getContext(); const px = new Uint8Array(4); const out = [];
        for (let i = 0; i < n; i++) {
          // Walk left-right across the middle of the deck; turn round near the wings
          if (walk) { if (Math.abs(s.playerX) > 6) s.playerX = 0; if (s.playerX > 3) dir = -sign; else if (s.playerX < -3) dir = sign; s.setMoveInput(dir, 0, false); } else s.setMoveInput(0, 0, false);
          const d0 = window.__draws; const a = performance.now(); s.hype = 0.3; s.beatPulse = 0; s.update(1 / 30);
          const b = performance.now(); s.cullCrowd(); s.engine.render(s.camera, a);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          const d = performance.now(); out.push([b - a, d - b, window.__draws - d0, s.playerX]);
        }
        s.setMoveInput(0, 0, false);
        return out;
      };
    });
  }
  const res = {};
  for (const cam of CAM_LIST) {
    const camName = ['TPS', 'POV'][cam];
    for (const p of pages) { await R.clickCam(p.page, cam); await R.stepRender(p.page, null, { steps: 60 }); await p.page.evaluate(() => { window.__measure(3, true); window.__measure(3, false); }); }
    for (const walk of [false, true]) {
      const acc = Object.fromEntries(pages.map((p) => [p.label, []]));
      for (let k = 0; k < CHUNKS; k++) for (const p of (k % 2 ? [...pages].reverse() : pages)) acc[p.label].push(...await p.page.evaluate(([n, w]) => window.__measure(n, w), [CHUNK, walk]));
      const key = `${camName}_${walk ? 'walk' : 'stand'}`;
      res[key] = {};
      for (const p of pages) { const f = acc[p.label]; res[key][p.label] = { total: stat(f.map((x) => x[0] + x[1])), update: stat(f.map((x) => x[0])), render: stat(f.map((x) => x[1])), draws: stat(f.map((x) => x[2])), drawsMax: Math.max(...f.map((x) => x[2])), frames: f.length, x: [f[0][3].toFixed(2), f[f.length - 1][3].toFixed(2)] }; }
      const b = res[key].base;
      console.log(key.padEnd(10), pages.map((p) => { const t = res[key][p.label]; return `${p.label}: total mean ${t.total.mean} med ${t.total.med} fastQ ${t.total.fastQ} (x${(t.total.mean / b.total.mean).toFixed(2)} mean x${(t.total.med / b.total.med).toFixed(2)} med x${(t.total.fastQ / b.total.fastQ).toFixed(2)} fastQ) render med ${t.render.med} (x${(t.render.med / b.render.med).toFixed(2)}) upd ${t.update.med} draws med ${t.draws.med} mean ${t.draws.mean} max ${t.drawsMax} x ${t.x}`; }).join(' | '));
    }
  }
  fs.writeFileSync(outFile, JSON.stringify({ res, errors: pages.map((p) => p.errors) }, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
