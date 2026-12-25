// Cost of the frame right after a guitar switch (third person and first person), any port.  node switch_frame.cjs PORT
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const port = +process.argv[2];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 1500 });
  const out = await page.evaluate(async () => {
    const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const hands = () => [s.guitarist.hold && s.guitarist.hold.frettingHand, s.povViewmodel.frettingHand].filter(Boolean);
    let solveMs = 0; for (const h of hands()) { if (!h.solve) continue; const o = h.solve.bind(h); h.solve = (...a) => { const t = performance.now(); const r = o(...a); solveMs += performance.now() - t; return r; }; }
    const res = [];
    for (const cam of [0, 1]) { document.querySelector(`[data-cam="${cam}"]`).click(); for (let i = 0; i < 30; i++) { s.update(1 / 60); await sleep(20); }
      for (const g of ['sunburst', 'ibanez', 'acoustic', 'bass', 'strat']) {
        document.querySelector(`[data-stage-guitar="${g}"]`).click(); solveMs = 0;
        const t = performance.now(); s.update(1 / 60); const first = performance.now() - t; const firstSolve = solveMs;
        let worstLater = 0; for (let i = 0; i < 180; i++) { await sleep(16); const t2 = performance.now(); s.update(1 / 60); worstLater = Math.max(worstLater, performance.now() - t2); }
        res.push({ cam, g, switchFrameMs: +first.toFixed(1), ofWhichSolveMs: +firstSolve.toFixed(1), worstOfNext180Ms: +worstLater.toFixed(1) });
      } }
    return res;
  });
  for (const r of out) console.log(port, JSON.stringify(r));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
