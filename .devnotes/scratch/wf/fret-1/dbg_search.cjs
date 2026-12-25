const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181, { echo: true, chars: ['alex'] });
  await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const name = process.argv[3] || 'A';
  const out = await page.evaluate((name) => {
    const H = window.H, M = window.M; const ctx = M.make('alex', 'strat'); const s = ctx.spec; const fh = M.fh(ctx); const lines = [];
    const ch = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power].find((c) => c.name === name);
    // wrap evaluate to log accepted costs inside search
    const orig = fh.evaluate.bind(fh); let n = 0; const costs = [];
    fh.evaluate = (spec) => { const c = orig(spec); n++; costs.push(+c.toFixed(1)); return c; };
    ctx.gc.triggerStrum('down', ch.frets); M.step(ctx, 1);
    lines.push('evaluations ' + n);
    // costs: every 7th+ is a trial; print all compactly
    lines.push(JSON.stringify(costs));
    const res = Array.from(fh.residuals.slice(0, fh.residualCount)).map((v) => +v.toFixed(2)); lines.push('final res ' + JSON.stringify(res));
    lines.push('wrist ' + JSON.stringify(fh.wrist.toArray().map(M.mm)) + ' tasks ' + JSON.stringify(fh.tasks.slice(0, 4).map((t) => [t.kind, ...t.contact.toArray().map(M.mm)])));
    lines.push('joints ' + JSON.stringify(fh.joints.slice(0, 16).map((j) => j.toArray().map(M.mm))));
    lines.push('angles ' + JSON.stringify(Array.from(fh.angles).map(M.deg)));
    return lines.join('\n');
  }, name);
  console.log(out);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
