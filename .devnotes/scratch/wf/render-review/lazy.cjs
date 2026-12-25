// lazy.cjs <port> <out.json> — real game loop: logs every shader compile/link by phase from boot through play.
const R = require('./rv.cjs');
const fs = require('fs');
const [port, outFile] = [+process.argv[2], process.argv[3]];
const sleep = (page, ms) => page.waitForTimeout(ms);
const click = (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); if (el) el.click(); return !!el; }, sel);
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port);
  const log = { port, bootMs, phases: {}, drawsPerFrame: {} };
  const snap = async (name) => { const g = await R.glState(page); log.phases[name] = { programs: g.programs, mem: g.mem, live: g.live }; return g; };
  const boot = await snap('boot');
  log.longTasksBoot = await page.evaluate(() => { const l = window.__longTasks; return { count: l.length, total: l.reduce((a, b) => a + b[1], 0), max: Math.max(0, ...l.map((x) => x[1])), top: l.map((x) => x[1]).sort((a, b) => b - a).slice(0, 8) }; });
  await R.setPhase(page, 'stream');
  await page.waitForFunction(() => [...document.querySelectorAll('[data-venue],[data-char],[data-guitar]')].every((x) => !x.disabled), null, { timeout: 180000 });
  await sleep(page, 1500);
  log.streamMs = Date.now();
  await snap('stream');
  // Launch screen: everything a player can click before entering
  await R.setPhase(page, 'launch');
  for (const c of ['devon', 'chloe', 'maya', 'alex']) { await click(page, `[data-char="${c}"]`); await sleep(page, 900); }
  for (const h of ['swept', 'beanie', 'cap', 'none']) { await click(page, `[data-headwear="${h}"]`); await sleep(page, 500); }
  await click(page, '#btnToggleShades'); await sleep(page, 500); await click(page, '#btnToggleShades');
  await click(page, '#btnPreviewGuitar'); await sleep(page, 900);
  const guitars = await page.evaluate(() => [...document.querySelectorAll('[data-guitar]')].map((x) => x.dataset.guitar));
  for (const g of guitars) { await click(page, `[data-guitar="${g}"]`); await sleep(page, 700); }
  await click(page, '#btnPreviewLook'); await sleep(page, 600);
  for (const v of ['club', 'festival', 'hall']) { await click(page, `[data-venue="${v}"]`); await sleep(page, 1100); }
  await click(page, `[data-guitar="strat"]`);
  await snap('launch');
  await R.setPhase(page, 'enter');
  await click(page, '#btnEnterStage'); await sleep(page, 2500);
  await page.evaluate(() => { const e = window.__shredder.stageScene.engine; window.__frames = 0; const o = e.render.bind(e); e.render = (c, n) => { window.__frames++; return o(c, n); }; });
  const draws = () => page.evaluate(() => { const c = window.__gl.counts; let d = 0; for (const k in c) if (/^draw/.test(k)) d += c[k]; return [d, window.__frames]; });
  for (const cam of [0, 1, 2, 3]) {
    await R.setPhase(page, 'cam' + cam);
    await click(page, `[data-cam="${cam}"]`); await sleep(page, 1200);
    const a = await draws(); await sleep(page, 2600); const b = await draws();
    log.drawsPerFrame['cam' + cam] = { frames: b[1] - a[1], perFrame: +((b[0] - a[0]) / Math.max(1, b[1] - a[1])).toFixed(1), info: await page.evaluate(() => { const i = window.__shredder.stageScene.engine.renderer.info.render; return [i.calls, i.triangles]; }) };
  }
  await click(page, '[data-cam="0"]');
  await R.setPhase(page, 'venues');
  for (const v of ['club', 'festival', 'hall']) { await click(page, `[data-stage-venue="${v}"]`); await sleep(page, 2200); }
  await R.setPhase(page, 'guitars');
  for (const g of guitars.concat(['strat'])) { await click(page, `[data-stage-guitar="${g}"]`); await sleep(page, 1300); }
  await R.setPhase(page, 'povguitars');
  await click(page, '[data-cam="1"]'); await sleep(page, 1200);
  for (const g of ['acoustic', 'bass', 'ibanez', 'strat']) { await click(page, `[data-stage-guitar="${g}"]`); await sleep(page, 1300); }
  await R.setPhase(page, 'input');
  await click(page, '[data-cam="0"]');
  for (const k of ['KeyY', 'Space', 'KeyK', 'Space', 'Digit3', 'KeyV', 'KeyV', 'KeyV', 'KeyV']) { await page.keyboard.press(k); await sleep(page, 500); }
  await page.keyboard.down('KeyD'); await sleep(page, 1500); await page.keyboard.up('KeyD');
  await snap('play');
  const hasTiers = await page.evaluate(() => typeof window.__shredder.stageScene.engine.setQualityTier === 'function');
  if (hasTiers) {
    await R.setPhase(page, 'tiers');
    for (const t of ['reduced', 'minimal', 'full', 'minimal', 'reduced', 'full']) { await page.evaluate((t) => window.__shredder.stageScene.engine.setQualityTier(t), t); await sleep(page, 1400); }
    for (const cam of [1, 2, 3, 0]) { await page.evaluate(() => window.__shredder.stageScene.engine.setQualityTier('minimal')); await click(page, `[data-cam="${cam}"]`); await sleep(page, 1300); }
    await page.evaluate(() => window.__shredder.stageScene.engine.setQualityTier('full'));
    await sleep(page, 1200);
    await snap('tiers');
  }
  const g = await R.glState(page);
  log.events = g.events; log.counts = g.counts; log.errors = errors;
  log.longTasksAll = await page.evaluate(() => { const l = window.__longTasks; return { count: l.length, total: l.reduce((a, b) => a + b[1], 0), max: Math.max(0, ...l.map((x) => x[1])) }; });
  fs.writeFileSync(outFile, JSON.stringify(log, null, 1));
  const byPhase = {}; for (const [k, v] of Object.entries(g.counts)) { const [fn, ph] = k.split('@'); if (/Program|compileShader/.test(fn)) (byPhase[ph] = byPhase[ph] || {})[fn] = v; }
  console.log(JSON.stringify({ port, bootMs, programs: Object.fromEntries(Object.entries(log.phases).map(([k, v]) => [k, v.programs])), shaderWorkByPhase: byPhase, linkEventsAfterStream: g.events.filter((e) => e.phase !== 'stream').map((e) => e.phase + ':' + e.sig), drawsPerFrame: log.drawsPerFrame, longTasksBoot: log.longTasksBoot, errors }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
