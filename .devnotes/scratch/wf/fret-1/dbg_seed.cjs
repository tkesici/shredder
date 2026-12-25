const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181, { echo: true, chars: ['alex'] });
  await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const name = process.argv[3] || 'A';
  const out = await page.evaluate((name) => {
    const H = window.H, M = window.M, T = H.THREE; const ctx = M.make('alex', 'strat'); const s = ctx.spec; const fh = M.fh(ctx); const lines = [];
    const ch = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power].find((c) => c.name === name);
    const origSearch = fh.search.bind(fh);
    const dump = (tag) => { const c = fh.evaluate(s); const R = fh.rotation; const ax = (v) => v.clone().applyQuaternion(R).toArray().map((x) => +x.toFixed(2));
      lines.push(`${tag}: cost ${c.toFixed(1)} wrist ${JSON.stringify(fh.wrist.toArray().map(M.mm))} F ${JSON.stringify(ax(fh.arm.handFingerAxis))} P ${JSON.stringify(ax(fh.arm.handPalmAxis))} T ${JSON.stringify(ax(fh.arm.handThumbSideAxis))}`);
      lines.push('   shoulder ' + JSON.stringify(fh.shoulder.toArray().map(M.mm)) + ' pole ' + JSON.stringify(fh.pole.toArray().map((x) => +x.toFixed(2))) + ' upper/fore ' + M.mm(fh.upperLength) + '/' + M.mm(fh.foreLength));
      const el = new T.Vector3(), en = new T.Vector3(); H.IK.computeTwoBoneJoints(fh.shoulder, fh.upperLength, fh.foreLength, fh.wrist, fh.pole, fh.pole, el, en); lines.push('   elbow ' + JSON.stringify(el.toArray().map(M.mm)) + ' forearm dir ' + JSON.stringify(fh.wrist.clone().sub(el).normalize().toArray().map((x) => +x.toFixed(2))));
      lines.push('   res ' + JSON.stringify(Array.from(fh.residuals.slice(0, fh.residualCount)).map((v) => +v.toFixed(1))));
      lines.push('   angles ' + JSON.stringify(Array.from(fh.angles).map(M.deg)) + ' knuckles ' + JSON.stringify([0, 4, 8, 12].map((i) => fh.joints[i].toArray().map(M.mm)))); };
    fh.search = (spec) => { dump('seed'); origSearch(spec); dump('found'); };
    ctx.gc.triggerStrum('down', ch.frets); M.step(ctx, 1);
    lines.push('thumbGoal ' + JSON.stringify(fh.thumbGoal.toArray().map(M.mm)) + ' homeX ' + M.mm(fh.homeX) + ' neck hw ' + M.mm(H.FG.neckHalfWidth(s, 0.27)) + ' c ' + M.mm(s.neckCenterY) + ' boardZ ' + M.mm(H.FG.fretboardZ(s, 0.27, 0)) + ' backZ ' + M.mm(H.FG.neckBackZ(s, 0.27, 0)));
    return lines.join('\n');
  }, name);
  console.log(out);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
