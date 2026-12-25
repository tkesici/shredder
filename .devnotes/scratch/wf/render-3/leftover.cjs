// leftover.cjs <port> — which shader programs are still referenced after the stage is torn down (context kept alive).
const { R, L } = require('./rl.cjs');
(async () => {
  const port = +process.argv[2];
  const { browser, page, errors, bootMs } = await R.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  await R.stepRender(page, null, { steps: 4, dt: 1 / 60, renders: 4 });
  const res = await page.evaluate(() => {
    const s = window.__shredder.stageScene; const r = s.engine.renderer;
    const hash = (str) => { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return (h >>> 0).toString(16); };
    const list = () => r.info.programs.map((p) => `${p.name || '?'}:${hash(p.cacheKey)}:${p.usedTimes}`);
    const before = list();
    r.forceContextLoss = () => {}; r.dispose = () => {};
    let error = null; try { s.dispose(); } catch (e) { error = String(e && e.stack || e).slice(0, 300); }
    return { error, before: before.length, after: list(), mem: { ...r.info.memory } };
  });
  console.log(JSON.stringify({ port, bootMs, ...res, errors }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
