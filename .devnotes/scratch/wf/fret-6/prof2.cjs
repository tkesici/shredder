// Time of the phases of one solve (harness).
const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2], { chars: ['alex'] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(() => {
    const H = window.H, M = window.M; const lines = []; const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power];
    const ctx = M.make('alex', 'strat'); ctx.gc.triggerStrum('down', chords[0].frets); M.step(ctx, 30); const fh = M.fh(ctx); const st = M.stance(ctx); const sp = ctx.spec;
    const acc = {}; const cnt = {}; for (const name of ['planTasks', 'findGrip', 'search', 'evaluate', 'solveBarre', 'settlePad', 'hoverFinger', 'placeThumb']) { const orig = fh[name].bind(fh); acc[name] = 0; cnt[name] = 0; fh[name] = (...a) => { const t = performance.now(); const r = orig(...a); acc[name] += performance.now() - t; cnt[name]++; return r; }; }
    for (const n of ['E', 'A', 'C', 'F', 'G5 (High)', null]) { for (const k in acc) { acc[k] = 0; cnt[k] = 0; } const f = n ? H.FH.fingeringOn(sp, chords.find((c) => c.name === n).frets) : null; const t = performance.now(); for (let i = 0; i < 5; i++) fh.solve(st, f, 3); const total = (performance.now() - t) / 5;
      lines.push(`${n || 'idle'}: total ${total.toFixed(1)} ms | ` + Object.keys(acc).map((k) => `${k} ${(acc[k] / 5).toFixed(2)} (${cnt[k] / 5})`).join(' | ')); }
    return lines;
  });
  console.log(out.join('\n')); console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
