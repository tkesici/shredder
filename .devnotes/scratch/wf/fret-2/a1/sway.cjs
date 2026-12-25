// How much the fretting shoulder moves in guitar space while idle / walking / running, per character.
const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page } = await openHarness(+process.argv[2] || 5181, {});
  await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(() => { const H = window.H, M = window.M, T = H.THREE; const res = [];
    for (const ch of ['alex', 'devon', 'chloe', 'maya']) { const ctx = M.make(ch, 'strat'); const fh = M.fh(ctx); const gc = ctx.gc; const E = H.chords.CHORD_BANKS.open[0].frets; gc.triggerStrum('down', E); M.step(ctx, 20);
      for (const [mode, speed, sprint] of [['idle', 0, false], ['walk', 0.5, false], ['walkfast', 1, false], ['run', 1, true]]) { const lo = new T.Vector3(1e9, 1e9, 1e9), hi = new T.Vector3(-1e9, -1e9, -1e9); let rmin = 9, rmax = 0, errMax = 0; const armLen = fh.upperLength + fh.foreLength;
        for (let i = 0; i < 240; i++) { gc.update(1 / 60, speed, sprint, 0, 0.3); if (i < 40) continue; gc.root.updateMatrixWorld(true); const inv = new T.Matrix4().copy(gc.guitarMount.matrixWorld).invert(); const sh = fh.arm.upper.getWorldPosition(new T.Vector3()).applyMatrix4(inv); lo.min(sh); hi.max(sh); const reach = sh.distanceTo(fh.current.wrist) / armLen; rmin = Math.min(rmin, reach); rmax = Math.max(rmax, reach);
          errMax = Math.max(errMax, new T.Vector3().copy(fh.current.wrist).applyMatrix4(gc.guitarMount.matrixWorld).distanceTo(fh.arm.hand.getWorldPosition(new T.Vector3()))); }
        res.push(`${ch} ${mode}: shoulder range mm x ${M.mm(hi.x - lo.x)} y ${M.mm(hi.y - lo.y)} z ${M.mm(hi.z - lo.z)}  reach of E chord ${rmin.toFixed(3)}..${rmax.toFixed(3)}  hand off by up to ${M.mm(errMax)} mm  arm ${M.mm(armLen)}`); } }
    return res; });
  console.log(out.join('\n')); await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
