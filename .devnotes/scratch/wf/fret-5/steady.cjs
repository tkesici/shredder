// How steady the first-person eye is against the body while walking, running and jumping (harness, 60 fps).
const { openHarness } = require('./h.cjs');
(async () => {
  const port = +process.argv[2] || 5184; const chars = (process.argv[3] || 'alex,devon,chloe,maya').split(',');
  const { browser, page, errors } = await openHarness(port, { chars });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  for (const ch of chars) {
    const out = await page.evaluate(({ ch }) => {
      const H = window.H, M = window.M, T = H.THREE; const ctx = M.make(ch, 'strat'); const gc = ctx.gc; const head = gc.model.getObjectByName('Head');
      gc.setGaze(-46 * Math.PI / 180, 25 * Math.PI / 180); gc.setFirstPerson(true); M.step(ctx, 60); const res = {};
      const span = (label, speed, sprint, jump) => { M.step(ctx, 40, speed, sprint); const e = [[], [], []], h = [[], [], []]; let lagMax = 0; const eye0 = new T.Vector3(); if (jump) gc.triggerRockJump([0, 0, 1, 2, 2, 0]);
        for (let i = 0; i < 120; i++) { M.step(ctx, 1, speed, sprint); gc.root.updateMatrixWorld(true); const el = gc.root.worldToLocal(gc.eye.clone()); const hl = gc.root.worldToLocal(head.getWorldPosition(new T.Vector3())); for (let k = 0; k < 3; k++) { e[k].push(el.getComponent(k)); h[k].push(hl.getComponent(k)); }
          const ideal = hl.clone().add(gc.eyeOffset.clone().applyEuler(new T.Euler(46 * Math.PI / 180, 25 * Math.PI / 180, 0, 'YXZ'))); lagMax = Math.max(lagMax, ideal.distanceTo(el)); }
        const pp = (a) => +((Math.max(...a) - Math.min(...a)) * 1000).toFixed(1);
        res[label] = { eyeSpanMm: e.map(pp), headSpanMm: h.map(pp), eyeFromHeadMaxMm: +(lagMax * 1000).toFixed(1) }; M.step(ctx, 40); };
      span('idle', 0, false); span('walk', 0.5, false); span('run', 1, true); span('jump', 0, false, true);
      return res;
    }, { ch });
    console.log(ch, JSON.stringify(out));
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
