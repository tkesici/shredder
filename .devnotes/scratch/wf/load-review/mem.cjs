// node mem.cjs <port> — renderer.info.memory / programs / GL texture bytes over three rounds of character, venue and guitar switches
// on the launch screen and three more rounds of venue and guitar switches on the stage. Also draws per launch frame in both modes.
const { chromium } = require('playwright'); const fs = require('fs');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const [port] = process.argv.slice(2);
  const browser = await chromium.launch({ args: [...L.GL_ARGS, '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error ' + m.text().slice(0, 200)); });
  await page.addInitScript(`window.__probeOpts = {};`);
  await page.addInitScript({ path: __dirname + '/probe.js' });
  await page.goto(`http://localhost:${port}/`);
  await page.waitForFunction(() => window.__P && window.__P.reveal !== null && window.__shredder, null, { timeout: 400000, polling: 200 });
  await page.waitForFunction(() => performance.getEntriesByName('shredder:background-idle').length > 0, null, { timeout: 400000, polling: 500 });
  const click = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
  const settle = async () => { await page.waitForFunction(() => !document.querySelector('.is-loading'), null, { timeout: 180000, polling: 100 }); await page.evaluate(() => new Promise((res) => { let k = 0; const f = () => (++k >= 2 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); })); };
  const snap = (label) => page.evaluate((label) => { if (window.gc) window.gc(); const r = window.__shredder.stageScene.engine.renderer; return { label, geo: r.info.memory.geometries, tex: r.info.memory.textures, programs: r.info.programs.length, glTex: window.__P.tex.live, glTexMiB: +(window.__P.tex.bytes / 1048576).toFixed(1), heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1e6).toFixed(1) : 0, glErr: r.getContext().getError() }; }, label);
  const drawsPerFrame = () => page.evaluate(() => new Promise((res) => { const P = window.__P; const seen = []; let last = P.frames[P.frames.length - 1]; const t0 = performance.now(); const iv = setInterval(() => { const cur = P.frames[P.frames.length - 1]; if (cur !== last) { last = cur; if (cur[1] > 0) seen.push(cur[1]); } if (seen.length >= 10 || performance.now() - t0 > 40000) { clearInterval(iv); res(seen); } }, 5); }));
  const out = [];
  out.push(await snap('launch idle'));
  const look = await drawsPerFrame(); await click('#btnPreviewGuitar'); await settle(); const closeUp = await drawsPerFrame(); await click('#btnPreviewLook');
  for (let round = 1; round <= 3; round++) {
    for (const c of ['devon', 'chloe', 'maya', 'alex']) { await click(`[data-char="${c}"]`); await settle(); }
    await click('[data-headwear="cap"]'); await settle(); await click('#btnToggleShades'); await settle(); await click('[data-headwear="natural"]').catch(() => {}); await click('#btnToggleShades'); await settle();
    for (const v of ['club', 'festival', 'hall']) { await click(`[data-venue="${v}"]`); await settle(); }
    for (const g of ['sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass', 'strat']) { await click(`[data-guitar="${g}"]`); await settle(); }
    out.push(await snap('launch round ' + round));
  }
  await click('#btnEnterStage');
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 120000 });
  await settle(); out.push(await snap('stage entered'));
  for (let round = 1; round <= 3; round++) {
    for (const v of ['club', 'festival', 'hall']) { await click(`[data-stage-venue="${v}"]`); await settle(); }
    for (const g of ['sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass', 'strat']) { await click(`[data-stage-guitar="${g}"]`); await settle(); }
    for (const cam of [1, 2, 3, 0]) { await click(`[data-cam="${cam}"]`); await settle(); }
    out.push(await snap('stage round ' + round));
  }
  const glAfter = await page.evaluate(() => window.__P.gl.filter((g) => g[4]).length);
  fs.writeFileSync(__dirname + `/out/mem_${port}.json`, JSON.stringify({ out, look, closeUp, errors, glAfter }));
  for (const o of out) console.log(JSON.stringify(o));
  console.log(JSON.stringify({ look, closeUp, glAfter, errors: errors.slice(0, 4) }));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
