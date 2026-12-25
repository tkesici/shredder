// Where does a solve spend its time? node prof_solve.cjs PORT char guitar
const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181, { chars: [process.argv[3] || 'alex'] });
  await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(({ charId, guitarId }) => {
    const H = window.H, M = window.M; const ctx = M.make(charId, guitarId); const fh = M.fh(ctx); const t = {}; const n = {};
    for (const name of ['findGrip', 'search', 'evaluate', 'hoverFinger', 'placeThumb', 'settlePad', 'solveBarre', 'planTasks', 'poseSkin', 'refineGoals', 'placeSeed', 'aimThumb', 'clearanceOverStrings', 'fingerOverlap', 'reachFor', 'computeDigit', 'findPadContact', 'settleThumb']) { const orig = fh[name].bind(fh); fh[name] = (...a) => { const t0 = performance.now(); const r = orig(...a); t[name] = (t[name] || 0) + performance.now() - t0; n[name] = (n[name] || 0) + 1; return r; }; }
    const all = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const t0 = performance.now();
    for (let rep = 0; rep < 3; rep++) { fh.placements.clear(); for (const ch of all) { ctx.gc.triggerStrum('down', ch.frets); M.step(ctx, 1); } }
    const total = performance.now() - t0;
    return { total, perSolve: total / 60, t: Object.fromEntries(Object.entries(t).map(([k, v]) => [k, +(v / 60).toFixed(3)])), n: Object.fromEntries(Object.entries(n).map(([k, v]) => [k, +(v / 60).toFixed(1)])) };
  }, { charId: process.argv[3] || 'alex', guitarId: process.argv[4] || 'strat' });
  console.log(JSON.stringify(out, null, 1));
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
