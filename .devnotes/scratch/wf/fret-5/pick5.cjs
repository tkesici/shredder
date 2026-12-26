// Pick reach matrix in the harness: chars x guitars x (first person, third person). usage: node pick5.cjs PORT [chars] [guitars] [views] [speed]
const { openHarness } = require('../fret-3/h.cjs');
(async () => {
  const port = +process.argv[2] || 5187; const chars = (process.argv[3] || 'alex,devon,chloe,maya').split(','); const guitars = (process.argv[4] || 'strat,sunburst,ibanez,acoustic,12string,classical,bass').split(','); const views = (process.argv[5] || 'fp,tp').split(','); const speed = +(process.argv[6] || 0); const hz = +(process.argv[7] || 240);
  const { browser, page, errors } = await openHarness(port, { chars });
  await page.addScriptTag({ path: __dirname + '/../fret-3/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/../fret-3/fh_lib.js' }); await page.addScriptTag({ path: __dirname + '/pk_page.js' });
  let bad = 0, n = 0;
  for (const ch of chars) {
    const rows = await page.evaluate(({ ch, guitars, views, speed, hz }) => {
      const M = window.M, PK = window.PK; const ctx = M.make(ch, guitars[0]); M.step(ctx, 10); const out = [];
      for (const gid of guitars) { if (gid !== ctx.guitarId) M.setGuitar(ctx, gid);
        for (const v of views) { const r = PK.run(ctx, v === "fp", speed, speed > 0.9, hz); const ok = r.maxErr < 1 && !r.missed.length && !r.wrong.length && r.maxUnder < 1;
          out.push({ ok, line: `${ch.slice(0, 2)} ${gid.padEnd(9)} ${v} | tip off ${r.maxErr.toFixed(1)} mm | under plane ${r.maxUnder.toFixed(1)} mm | reach ${r.reachMin.toFixed(3)}..${r.reachMax.toFixed(3)} | late ${r.late.toFixed(0)} ms | ${JSON.stringify(r.first)} | ${r.missed.join('; ') || 'strums ok'} | ${r.wrong.join('; ') || 'plucks ok'}` }); } }
      return out;
    }, { ch, guitars, views, speed, hz });
    for (const r of rows) { n++; if (!r.ok) bad++; console.log((r.ok ? 'OK   ' : 'FAIL ') + r.line); }
  }
  console.log(`pairs/views failing: ${bad}/${n}`); console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
