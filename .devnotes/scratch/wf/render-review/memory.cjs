// memory.cjs <port> <outdir> — GL object counts over venue switches, resizes, tier switches, governor-driven resolution steps, teardown.
const R = require('./rv.cjs');
const fs = require('fs');
const [port, out] = [+process.argv[2], process.argv[3]];
const save = (file, data) => { fs.mkdirSync(require('path').dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64')); };
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port);
  const log = { port, bootMs, snaps: {} };
  const snap = async (name) => { const g = await R.glState(page); const extra = await page.evaluate(() => { const r = window.__shredder.stageScene.engine.renderer; const gl = r.getContext(); return { canvas: [r.domElement.width, r.domElement.height], glError: gl.getError(), js: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null }; }); log.snaps[name] = { live: g.live, mem: g.mem, programs: g.programs, ...extra }; };
  const frame = (n = 1) => R.stepRender(page, null, { steps: 2, dt: 1 / 60, renders: n });
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  await frame(2); await snap('start');
  for (let i = 0; i < 12; i++) { await R.setVenue(page, ['club', 'festival', 'hall'][i % 3]); await frame(1); if (i === 2) await snap('venues_3'); }
  await snap('venues_12');
  const sizes = [[800, 500], [480, 800], [1280, 720], [960, 600], [640, 360], [1100, 700], [480, 800], [960, 600], [801, 501], [960, 600]];
  for (const [i, [w, h]] of sizes.entries()) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(150); await frame(1); if (i === 3) await snap('resizes_4'); }
  await snap('resizes_10');
  const hasTiers = await page.evaluate(() => typeof window.__shredder.stageScene.engine.setQualityTier === 'function');
  if (hasTiers) {
    for (let i = 0; i < 10; i++) { await page.evaluate((t) => window.__shredder.stageScene.engine.setQualityTier(t), ['minimal', 'full', 'reduced', 'full'][i % 4]); await frame(1); }
    await page.evaluate(() => window.__shredder.stageScene.engine.setQualityTier('full')); await frame(1);
    await snap('tiers_10');
  }
  // Governor: synthetic frame times through engine.render with the real frame stubbed out except when quality changes
  const gov = await page.evaluate((hasTiers) => {
    const s = window.__shredder.stageScene; const e = s.engine; const r = e.renderer; const gl = r.getContext();
    const trace = []; let t = 1000; let realFrames = 0;
    if (hasTiers) e.setQualityTier(null);
    e.adaptiveQuality = true;
    const realRenderFrame = hasTiers ? e.renderFrame.bind(e) : null; const realRender = r.render.bind(r);
    let stub = true;
    if (hasTiers) e.renderFrame = (cam, fx) => { if (!stub) realRenderFrame(cam, fx); }; else r.render = (sc, cam) => { if (!stub) realRender(sc, cam); };
    const state = () => `${r.getPixelRatio().toFixed(3)}/${hasTiers ? e.qualityTier : '-'}`;
    const feed = (frames, costOf) => {
      for (let i = 0; i < frames; i++) {
        const before = state();
        const scale = e.qualityScale; const tier = hasTiers ? ['full', 'reduced', 'minimal'].indexOf(e.qualityTier) : 0;
        t += costOf(scale, tier);
        stub = true; e.render(s.camera, t);
        if (state() !== before) { stub = false; s.update(0); e.render(s.camera, t); stub = true; realFrames++; trace.push(`${(t / 1000).toFixed(1)}s:${state()}:${r.domElement.width}x${r.domElement.height}:err${gl.getError()}`); }
      }
    };
    const TF = [1, 0.86, 0.72];
    feed(900, (sc, tier) => 4 + 110 * (0.8 * sc * sc + 0.2) * TF[tier]);   // heavy GPU-bound: down to min scale and tiers
    const low = state(); stub = false; s.update(0); s.cullCrowd(); e.render(s.camera, t += 30); stub = true;
    const lowPic = r.domElement.toDataURL('image/jpeg', 0.9); const lowSize = [r.domElement.width, r.domElement.height];
    feed(4000, () => 8);                                                     // fast again: probes back up
    const high = state();
    e.adaptiveQuality = false; if (hasTiers) e.setQualityTier('full');
    stub = false; if (hasTiers) e.renderFrame = realRenderFrame; else r.render = realRender;
    return { trace, low, lowPic, lowSize, high, realFrames, changes: trace.length };
  }, hasTiers);
  save(`${out}/gov_low_${port}.jpg`, gov.lowPic); delete gov.lowPic; log.gov = gov;
  await frame(2);
  await R.stepRender(page, `${out}/after_gov_${port}.jpg`, { steps: 30 });
  await snap('governor');
  // Teardown with the context kept alive, so what is left on the GPU can be counted
  log.dispose = await page.evaluate(() => {
    const s = window.__shredder.stageScene; const r = s.engine.renderer; let error = null;
    r.forceContextLoss = () => {}; const realDispose = r.dispose.bind(r); r.dispose = () => {};
    try { s.dispose(); } catch (e) { error = String(e && e.stack || e).slice(0, 400); }
    const res = { error, mem: { ...r.info.memory }, programs: r.info.programs.length, live: { ...window.__gl.live } };
    realDispose();
    res.liveAfterRendererDispose = { ...window.__gl.live };
    return res;
  });
  log.errors = errors;
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(`${out}/memory_${port}.json`, JSON.stringify(log, null, 1));
  for (const [k, v] of Object.entries(log.snaps)) console.log(port, k.padEnd(12), JSON.stringify(v));
  console.log(port, 'gov', JSON.stringify(log.gov));
  console.log(port, 'dispose', JSON.stringify(log.dispose), 'errors', JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
