const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181, { echo: true, chars: ['alex'] });
  await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const names = (process.argv[3] || 'A').split(',');
  const out = await page.evaluate((names) => {
    const H = window.H, M = window.M, T = H.THREE; const ctx = M.make('alex', 'strat'); const s = ctx.spec; const fh = M.fh(ctx); const lines = [];
    for (const name of names) {
      const ch = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power].find((c) => c.name === name);
      ctx.gc.triggerStrum('down', ch.frets); M.step(ctx, 1);
      const solverJoints = fh.joints.map((j) => j.toArray().map(M.mm)); const solverAngles = Array.from(fh.angles).map(M.deg); const solverWrist = fh.wrist.toArray().map(M.mm);
      const goals = fh.tasks.slice(0, 4).map((t) => [t.kind, ...t.goal.toArray().map(M.mm), '|', ...t.contact.toArray().map(M.mm)]);
      M.step(ctx, 16); M.skin(ctx); const dg = M.digits(ctx);
      const wristActual = fh.arm.hand.getWorldPosition(new T.Vector3()).applyMatrix4(ctx.inv).toArray().map(M.mm);
      lines.push(`== ${name} solver wrist ${JSON.stringify(solverWrist)} actual ${JSON.stringify(wristActual)} placement wrist ${JSON.stringify(fh.target.wrist.toArray().map(M.mm))}`);
      lines.push(' solver angles ' + JSON.stringify(solverAngles)); lines.push(' placement angles ' + JSON.stringify(Array.from(fh.target.angles).map(M.deg))); lines.push(' bone angles   ' + JSON.stringify(dg.map((d) => d.angles.map(M.deg)).flat()));
      for (let f = 0; f < 4; f++) lines.push(`  f${f} solver joints ${JSON.stringify(solverJoints.slice(f * 4, f * 4 + 4))}\n     actual        ${JSON.stringify(dg[f].pts.map((p) => p.toArray().map(M.mm)))}\n     goal|contact ${JSON.stringify(goals[f])} pad ${JSON.stringify(M.padContact(ctx, f).map(M.mm))}`);
    }
    return lines.join('\n');
  }, names);
  console.log(out);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
