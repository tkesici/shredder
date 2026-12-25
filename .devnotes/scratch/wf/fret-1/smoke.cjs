const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181, { echo: true });
  await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const charId = process.argv[3] || 'alex', guitarId = process.argv[4] || 'strat';
  const out = await page.evaluate(({ charId, guitarId }) => {
    const H = window.H, M = window.M, FG = H.FG; const ctx = M.make(charId, guitarId); const s = ctx.spec; const fh = M.fh(ctx); const lines = [];
    const all = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power];
    for (const ch of all) {
      const t0 = performance.now(); ctx.gc.triggerStrum('down', ch.frets); M.step(ctx, 1); const ms = performance.now() - t0; M.step(ctx, 14);
      const cost = fh.evaluate(s); const res = Array.from(fh.residuals.slice(0, fh.residualCount)).map((v) => +v.toFixed(2));
      M.skin(ctx); const dg = M.digits(ctx); const w = M.wrist(ctx); const fg = M.fingering(ctx);
      const tasks = fh.tasks.slice(0, 4).map((t) => ({ kind: t.kind, c: t.contact.toArray() }));
      const fingers = [];
      for (let f = 0; f < 4; f++) { const pc = M.padContact(ctx, f); const t = tasks[f]; const course = fh.tasks[f].course;
        fingers.push(`${'IMRL'[f]}${t.kind} a[${dg[f].angles.map(M.deg).join(',')}] ` + (t.kind ? `err xy(${M.mm(pc[0] - t.c[0])},${M.mm(pc[1] - t.c[1])}) gap ${M.mm(pc[2] - FG.frettedStringTopZ(s, course, pc[0]))}` : `hover ${M.mm(pc[2] - Math.max(...Array.from({ length: FG.courseCount(s) }, (_, k) => FG.openStringTopZ(s, k, pc[0]))))}`)); }
      lines.push(`${ch.name.padEnd(9)} solve ${ms.toFixed(1)}ms cost ${cost.toFixed(2)} wrist flex ${M.deg(w.flex)} dev ${M.deg(w.deviation)} reach ${w.reachShare.toFixed(2)} thumb a[${dg[4].angles.map(M.deg).join(',')}]\n      ${fingers.join('\n      ')}\n      res ${JSON.stringify(res)}`);
    }
    return lines.join('\n');
  }, { charId, guitarId });
  console.log(out);
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
