const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page } = await openHarness(+process.argv[2] || 5181, { echo: true, chars: ['alex'] });
  await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(() => {
    const H = window.H, M = window.M, T = H.THREE; const ctx = M.make('alex', 'strat'); const fh = M.fh(ctx); const lines = [];
    const ch = H.chords.CHORD_BANKS.open.find((c) => c.name === 'F'); M.play(ctx, ch.frets, 16);
    const gq = new T.Quaternion(); ctx.gc.guitarMount.getWorldQuaternion(gq); const rootQ = ctx.gc.root.getWorldQuaternion(new T.Quaternion());
    lines.push('shoulder(g) ' + JSON.stringify(fh.shoulder.toArray().map(M.mm)) + ' wrist(g) ' + JSON.stringify(fh.wrist.toArray().map(M.mm)));
    for (const p of [[0.5, -0.8, -0.35], [0.3, -0.9, -0.1], [0.15, -1, 0.1], [0.3, -0.8, 0.4], [0.0, -0.8, 0.6], [-0.2, -1, 0.2], [0.8, -0.5, -0.2]]) {
      const pole = new T.Vector3(...p).applyQuaternion(rootQ).applyQuaternion(gq.clone().invert()).normalize(); const el = new T.Vector3(), en = new T.Vector3();
      H.IK.computeTwoBoneJoints(fh.shoulder, fh.upperLength, fh.foreLength, fh.wrist, pole, pole, el, en); const dir = fh.wrist.clone().sub(el).normalize();
      const u = dir.clone().applyQuaternion(fh.rotation.clone().invert()); const a = u.dot(fh.arm.handFingerAxis), pp = u.dot(fh.arm.handPalmAxis), t = u.dot(fh.arm.handThumbSideAxis);
      // elbow in character space for judging the look
      const elW = el.clone().applyMatrix4(ctx.gc.guitarMount.matrixWorld); const elC = ctx.gc.root.worldToLocal(elW.clone());
      lines.push(`pole ${JSON.stringify(p)} forearm(g) ${JSON.stringify(dir.toArray().map((v) => +v.toFixed(2)))} flex ${M.deg(Math.atan2(-pp, a))} dev ${M.deg(Math.atan2(-t, Math.hypot(a, pp)))} elbow(char) ${JSON.stringify(elC.toArray().map(M.mm))}`);
    }
    const sh = ctx.gc.root.worldToLocal(fh.arm.upper.getWorldPosition(new T.Vector3())); lines.push('shoulder(char) ' + JSON.stringify(sh.toArray().map(M.mm)));
    return lines.join('\n');
  });
  console.log(out); await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
