// Order in which a hand works out what was announced (harness; searches forced to finish in their frame).
const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2], { chars: ['alex'] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(() => {
    const H = window.H, M = window.M; const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const lines = [];
    const nameOf = (sp, f) => { const c = chords.find((c) => H.FH.fingeringOn(sp, c.frets) === f); return c ? c.name : (f.placements.length ? 'simpler(' + f.placements.map((p) => `s${p.string}f${p.fret}`).join(' ') + ')' : 'open'); };
    for (const first of ['B5', 'G']) { const ctx = M.make('alex', 'sunburst'); const sp = ctx.spec; const fh = M.fh(ctx); const c = chords.find((x) => x.name === first); ctx.gc.triggerStrum('down', c.frets); for (let i = 0; i < 80; i++) { M.step(ctx, 1); }
      const mem = M.memory(ctx); lines.push(`first asked ${first}: ` + [...mem.held.keys()].map((f) => nameOf(sp, f)).join(', ') + ` | idle ${[...mem.idle.keys()]}`); }
    return lines;
  });
  console.log(out.join('\n')); console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
