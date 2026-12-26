// perf6 (GuitaristCharacter.update per frame, harness, chord every 30 frames) with frames paced at 60 fps in real time,
// so that sliced grip searches get the time they would get in the game; plus which frames search. usage: node perf7.cjs PORT label
const { openHarness } = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/t/h.cjs');
const T = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/t';
(async () => {
  const port = +process.argv[2]; const label = process.argv[3] || String(port);
  const { browser, page, errors } = await openHarness(port, { chars: ['alex'] });
  await page.addScriptTag({ path: T + '/geo_page.js' }); await page.addScriptTag({ path: T + '/fh_lib.js' });
  const out = await page.evaluate(async () => {
    const H = window.H, M = window.M; const ctx = M.make('alex', 'strat'); const gc = ctx.gc; const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const res = {};
    const fh = gc.hold.frettingHand; let searchMs = 0; const sname = fh.searchFor ? 'searchFor' : 'solve'; const so = fh[sname].bind(fh); let depth = 0; fh[sname] = (...a) => { const t = performance.now(); depth++; try { return so(...a); } finally { if (--depth === 0) searchMs += performance.now() - t; } };
    const sleepTo = (t) => new Promise((r) => setTimeout(r, Math.max(0, t - performance.now())));
    const paced = async (n, fn) => { let next = performance.now(); for (let i = 0; i < n; i++) { fn(i); next += 1000 / 60; await sleepTo(next); } };
    const warm = async () => { for (const c of chords) { gc.triggerStrum('down', c.frets); await paced(12, () => gc.update(1 / 60, 0, false, 0, 0.3)); } };
    const run = async (name, speed) => { const t = []; let searching = 0; let searchMax = 0; let starts = 0; await paced(600, (f) => { if (f % 30 === 0) gc.triggerStrum(f % 60 ? 'up' : 'down', chords[(f / 30) % chords.length].frets); const p0 = fh.changeProgress; searchMs = 0; const a = performance.now(); gc.update(1 / 60, speed, false, 0, 0.3); t.push(performance.now() - a); if (searchMs > 0.05) { searching++; searchMax = Math.max(searchMax, searchMs); } if (fh.changeProgress < p0 || (p0 >= 1 && fh.changeProgress < 1)) starts++; });
      t.sort((x, y) => x - y); res[name] = { median: +t[300].toFixed(3), p95: +t[570].toFixed(3), p99: +t[594].toFixed(3), max: +t[599].toFixed(3), searchFrames: searching, searchMax: +searchMax.toFixed(2), changeStarts: starts }; };
    await warm(); await warm(); await run('tp stand', 0); await run('tp walk', 0.5);
    if (gc.setFirstPerson) { gc.setFirstPerson(true); const g = gc.watchingView ? gc.watchingView(1.6, { fov: 76, lowestEdge: -0.6 }) : gc.watchingGaze; if (g) gc.setGaze(g.pitch, g.turn); await paced(40, () => gc.update(1 / 60, 0, false, 0, 0.3)); await warm(); await run('fp stand', 0); await run('fp walk', 0.5); }
    return res;
  });
  for (const [k, v] of Object.entries(out)) console.log(label, k, JSON.stringify(v));
  console.log(errors.filter((e) => !/404/.test(e)).slice(0, 3));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
