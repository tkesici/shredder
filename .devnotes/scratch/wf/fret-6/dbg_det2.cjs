// Is a fretting stance the same whenever it is first measured? (harness)
const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2], { chars: ['devon'] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(() => {
    const H = window.H, M = window.M; const lines = []; const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power];
    const desc = (ctx) => { const st = M.stance(ctx); const v = (p) => p.toArray().map((x) => (x * 1000).toFixed(2)).join(','); return `shoulder ${v(st.shoulder)} | sway ${st.sway.length}: ${st.sway.slice(0, 3).map(v).join(' ; ')} ... ${v(st.sway[st.sway.length - 1])} | pole ${v(st.pole)} | arm ${(st.upperArmLength * 1000).toFixed(2)}+${(st.forearmLength * 1000).toFixed(2)} unit ${st.handUnit.toFixed(5)}`; };
    const a = M.make('devon', 'acoustic'); a.gc.triggerStrum('down', chords[0].frets); M.step(a, 2); lines.push('A direct:        ' + desc(a));
    const b = M.make('devon', 'strat'); for (const c of chords.slice(0, 6)) { b.gc.triggerStrum('down', c.frets); M.step(b, 14); } M.setGuitar(b, 'acoustic'); b.gc.triggerStrum('down', chords[0].frets); M.step(b, 1); lines.push('B after strat:   ' + desc(b));
    const c = M.make('devon', 'strat'); for (let i = 0; i < 3; i++) { c.gc.triggerStrum('down', chords[i].frets); M.step(c, 40, 0.5, false); } M.setGuitar(c, 'acoustic'); c.gc.triggerStrum('down', chords[0].frets); M.step(c, 1); lines.push('C after walking: ' + desc(c));
    const d = M.make('devon', 'strat'); d.gc.triggerRockJump(chords[0].frets); M.step(d, 12); M.setGuitar(d, 'acoustic'); d.gc.triggerStrum('down', chords[0].frets); M.step(d, 1); lines.push('D mid-jump:      ' + desc(d));
    return lines;
  });
  console.log(out.join('\n')); console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
