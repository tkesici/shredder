// Cost of GuitaristCharacter.update per frame (harness, no rendering): standing and walking, a chord every 30 frames,
// third person and (where the build has it) first person. usage: node perf6.cjs PORT label
const { openHarness } = require('./h.cjs');
(async () => {
  const port = +process.argv[2]; const label = process.argv[3] || String(port);
  const { browser, page, errors } = await openHarness(port, { chars: ['alex'] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(() => {
    const H = window.H, M = window.M; const ctx = M.make('alex', 'strat'); const gc = ctx.gc; const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const res = {};
    const warm = () => { for (const c of chords) { gc.triggerStrum('down', c.frets); M.step(ctx, 12); } };
    const run = (name, speed) => { const t = []; for (let f = 0; f < 600; f++) { if (f % 30 === 0) gc.triggerStrum(f % 60 ? 'up' : 'down', chords[(f / 30) % chords.length].frets); const a = performance.now(); gc.update(1 / 60, speed, false, 0, 0.3); t.push(performance.now() - a); } t.sort((x, y) => x - y); res[name] = { median: +t[300].toFixed(3), p95: +t[570].toFixed(3), max: +t[599].toFixed(3) }; };
    warm(); warm(); run('tp stand', 0); run('tp walk', 0.5);
    if (gc.setFirstPerson) { gc.setFirstPerson(true); { const wg = gc.watchingGaze || (gc.watchingView && gc.watchingView(1.6, { fov: 76, lowestEdge: -103 * Math.PI / 180 })); if (wg) gc.setGaze(wg.pitch, wg.turn); } M.step(ctx, 40); warm(); run('fp stand', 0); run('fp walk', 0.5); }
    return res;
  });
  console.log(label, JSON.stringify(out)); console.log(errors.filter((e) => !/404/.test(e)).slice(0, 3));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
