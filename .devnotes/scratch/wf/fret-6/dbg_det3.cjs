// Does the placement held for a chord depend on what was played before? (harness)
const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2], { chars: ['devon'] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(() => {
    const H = window.H, M = window.M; const lines = []; const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const A5 = chords.find((c) => c.name === 'A5');
    const w = (p) => p ? p.wrist.toArray().map((x) => (x * 1000).toFixed(2)).join(',') : String(p);
    const rep = (ctx, label) => { const fh = M.fh(ctx); const st = M.stance(ctx); const mem = fh.memories.get(st); const f = H.FH.fingeringOn(ctx.spec, A5.frets); const held = mem.held.get(f); lines.push(`${label}: held ${held && held.wrist ? w(held) : (held === null ? 'null' : held === undefined ? 'undefined' : 'fingering(simpler) ' + JSON.stringify(held.placements))} | current ${w(fh.current)} | fresh solve ${w(fh.solve(st, f, 3))} | fingering ${JSON.stringify(f.placements)} | mem.held size ${mem.held.size}`); };
    const a = M.make('devon', 'acoustic'); a.gc.triggerStrum('down', A5.frets); M.step(a, 14); rep(a, 'a direct');
    const c = M.make('devon', 'acoustic'); for (const ch of chords) { c.gc.triggerStrum('down', ch.frets); M.step(c, 14); if (ch === A5) break; } rep(c, 'c bank order');
    const b = M.make('devon', 'strat'); for (const g of ['strat', 'sunburst', 'ibanez', 'acoustic']) { if (g !== 'strat') M.setGuitar(b, g); for (const ch of chords) { b.gc.triggerStrum('down', ch.frets); M.step(b, 14); if (g === 'acoustic' && ch === A5) break; } } rep(b, 'b after 3 guitars');
    return lines;
  });
  console.log(out.join('\n')); console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
