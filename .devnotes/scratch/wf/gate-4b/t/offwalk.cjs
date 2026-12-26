// offwalk.cjs PORT chars guitars — gate-4b: third person, how far the fretting hand's wrist is from where its grip has it on the neck
// (mm) and how straight the arms get, standing, walking, running. Harness.
const { openHarness } = require('./h.cjs');
(async () => {
  const port = +process.argv[2]; const chars = (process.argv[3] || 'alex,devon,chloe,maya').split(','); const guitars = (process.argv[4] || 'strat,classical,bass').split(',');
  const { browser, page, errors } = await openHarness(port, { chars });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  for (const ch of chars) {
    const rows = await page.evaluate(({ ch, guitars }) => {
      const H = window.H, M = window.M, T = H.THREE; const ctx = M.make(ch, guitars[0]); const gc = ctx.gc; M.step(ctx, 10); const out = [];
      const hold = gc.hold; const fh = hold.frettingHand; const mount = gc.guitarMount;
      const reach = (a) => { const s = a.upper.getWorldPosition(new T.Vector3()), e = a.fore.getWorldPosition(new T.Vector3()), h = a.hand.getWorldPosition(new T.Vector3()); return s.distanceTo(h) / (s.distanceTo(e) + e.distanceTo(h)); };
      const off = () => { gc.root.updateMatrixWorld(true); return new T.Vector3().copy(fh.current.wrist).applyMatrix4(mount.matrixWorld).distanceTo(fh.arm.hand.getWorldPosition(new T.Vector3())) * 1000; };
      const CH = { E: [0, 0, 1, 2, 2, 0], C: [0, 1, 0, 2, 3, -1], F: [1, 1, 2, 3, 3, 1], G: [3, 0, 0, 0, 2, 3], D: [2, 3, 2, 0, -1, -1], Am: [0, 1, 2, 2, 0, -1] };
      for (const g of guitars) { if (g !== ctx.guitarId) M.setGuitar(ctx, g); M.step(ctx, 20);
        const rec = { guitar: g, stand: 0, walk: 0, run: 0, jump: 0, reachL: 0, reachR: 0, worst: '' };
        for (const [name, frets] of Object.entries(CH)) { gc.triggerStrum('down', frets); M.step(ctx, 24); rec.stand = Math.max(rec.stand, off());
          for (let i = 0; i < 60; i++) { M.step(ctx, 1, 0.5, false); if (i > 14) { const o = off(); if (o > rec.walk) rec.walk = o; rec.reachL = Math.max(rec.reachL, reach(hold.leftArm)); rec.reachR = Math.max(rec.reachR, reach(hold.rightArm)); } }
          for (let i = 0; i < 60; i++) { M.step(ctx, 1, 1, true); if (i > 14) { const o = off(); if (o > rec.run) { rec.run = o; rec.worst = name; } rec.reachL = Math.max(rec.reachL, reach(hold.leftArm)); rec.reachR = Math.max(rec.reachR, reach(hold.rightArm)); } }
          M.step(ctx, 24); if (gc.triggerRockJump) { gc.triggerRockJump(frets); for (let i = 0; i < 60; i++) { M.step(ctx, 1); if (i > 12) rec.jump = Math.max(rec.jump, off()); } } }
        for (const k of ['stand', 'walk', 'run', 'jump']) rec[k] = +rec[k].toFixed(1); rec.reachL = +rec.reachL.toFixed(3); rec.reachR = +rec.reachR.toFixed(3); out.push(rec); }
      return out;
    }, { ch, guitars });
    for (const r of rows) console.log(ch, JSON.stringify(r));
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
