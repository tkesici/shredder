// Steady-state cost of a frame with a chord held: whole StageScene.update and the arm posing inside it. usage: node runCost.cjs PORT
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const port = +process.argv[2];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 2, settleMs: 6000 });
  const res = await page.evaluate(async () => {
    const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false; const out = {};
    const isNew = s.triggerGuitarHit.length !== 4 && typeof s.triggerBassNote === 'function';
    const hit = () => (isNew ? s.triggerGuitarHit('down', [0, 1, 2, 2, 0, -1]) : s.triggerGuitarHit('down', undefined, 0.2, 3));
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    // let whatever is worked out ahead of need finish (trunk): real time
    for (let i = 0; i < 400; i++) { s.update(1 / 60); if (i % 8 === 0) await sleep(130); }
    const q = (a, p) => { const b = [...a].sort((x, y) => x - y); return +b[Math.floor(p * (b.length - 1))].toFixed(3); };
    for (const cam of [2, 1]) {
      document.querySelector(`[data-cam="${cam}"]`).click(); for (let i = 0; i < 30; i++) s.update(1 / 60); if (isNew) for (let i = 0; i < 200; i++) { s.update(1 / 60); if (i % 8 === 0) await sleep(130); }
      hit(); for (let i = 0; i < 60; i++) s.update(1 / 60);
      let arms = 0; const g = s.guitarist, p = s.povViewmodel;
      const hold = g.hold; const pa = hold.poseArms.bind(hold); hold.poseArms = (...a) => { const t = performance.now(); pa(...a); arms += performance.now() - t; };
      const pu = p.update.bind(p); p.update = (...a) => { const t = performance.now(); pu(...a); arms += performance.now() - t; };
      const ms = []; const armMs = [];
      for (let rep = 0; rep < 3; rep++) for (let i = 0; i < 300; i++) { arms = 0; const t = performance.now(); s.update(1 / 60); ms.push(performance.now() - t); armMs.push(arms); }
      hold.poseArms = pa; p.update = pu;
      out['cam' + cam] = { updateMedian: q(ms, 0.5), updateP95: q(ms, 0.95), updateMax: q(ms, 1), armsMedian: q(armMs, 0.5), armsP95: q(armMs, 0.95), armsMean: +(armMs.reduce((a, b) => a + b, 0) / armMs.length).toFixed(3) };
    }
    return { isNew, out };
  });
  console.log(port, JSON.stringify(res));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
