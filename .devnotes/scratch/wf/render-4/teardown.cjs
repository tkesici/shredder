// teardown.cjs <port> — what survives StageScene.dispose() (context kept alive): program names and counts.
const R = require('../render-review/rv.cjs');
const port = +process.argv[2];
(async () => {
  const { browser, page, errors } = await R.open(port);
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  await R.stepRender(page, null, { steps: 4, renders: 2 });
  for (const v of (process.env.VENUES || 'festival,club,hall').split(',')) { await R.setVenue(page, v); await R.stepRender(page, null, { steps: 2, renders: 2 }); }
  const res = await page.evaluate(() => {
    const s = window.__shredder.stageScene; const r = s.engine.renderer; let error = null;
    const before = r.info.programs.length;
    r.forceContextLoss = () => {}; r.dispose = () => {};
    try { s.dispose(); } catch (e) { error = String(e && e.stack || e).slice(0, 400); }
    const names = {}; for (const p of r.info.programs) { const k = `${p.name}|${p.cacheKey.length}`; names[k] = (names[k] || 0) + 1; }
    return { error, before, programs: r.info.programs.length, mem: { ...r.info.memory }, live: { ...window.__gl.live }, names };
  });
  console.log(port, JSON.stringify(res), 'errors', JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
