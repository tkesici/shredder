// What the worst GuitaristCharacter.update frames spend their time on (perf6 scenario, tp stand). usage: node perfwhy.cjs PORT label
const { openHarness } = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/t/h.cjs');
const T = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/t';
(async () => {
  const port = +process.argv[2]; const label = process.argv[3] || String(port);
  const { browser, page, errors } = await openHarness(port, { chars: ['alex'] });
  await page.addScriptTag({ path: T + '/geo_page.js' }); await page.addScriptTag({ path: T + '/fh_lib.js' });
  const out = await page.evaluate(() => {
    const H = window.H, M = window.M; const ctx = M.make('alex', 'strat'); const gc = ctx.gc; const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power];
    const fh = gc.hold.frettingHand; const acc = {}; const wrap = (obj, name) => { const o = obj[name]; if (!o) return; obj[name] = function (...a) { const t = performance.now(); try { return o.apply(this, a); } finally { acc[name] = (acc[name] || 0) + performance.now() - t; } }; };
    for (const n of ['update', 'detourFor', 'handDropFor', 'searchFor', 'prepareNext', 'placementFor']) wrap(fh, n);
    const warm = () => { for (const c of chords) { gc.triggerStrum('down', c.frets); M.step(ctx, 12); } };
    const res = {};
    const run = (name, speed) => { const rows = []; for (let f = 0; f < 600; f++) { for (const k in acc) acc[k] = 0; let ev = ''; if (f % 30 === 0) { gc.triggerStrum(f % 60 ? 'up' : 'down', chords[(f / 30) % chords.length].frets); ev = 'hit'; } const p0 = fh.changeProgress; const a = performance.now(); gc.update(1 / 60, speed, false, 0, 0.3); const ms = performance.now() - a; rows.push({ f, ms: +ms.toFixed(2), ev, start: fh.changeProgress < p0 || (p0 >= 1 && fh.changeProgress < 1), acc: Object.fromEntries(Object.entries(acc).filter(([, v]) => v > 0.05).map(([k, v]) => [k, +v.toFixed(2)])) }); }
      const sorted = rows.slice().sort((x, y) => y.ms - x.ms); const ts = rows.map((r) => r.ms).sort((x, y) => x - y);
      const starts = rows.filter((r) => r.start).map((r) => r.ms).sort((x, y) => x - y);
      res[name] = { median: ts[300], p95: ts[570], max: ts[599], startMed: starts[Math.floor(starts.length / 2)], startMax: starts[starts.length - 1], nStarts: starts.length, worst: sorted.slice(0, 6) }; };
    warm(); warm(); run('tp stand', 0); run('tp stand2', 0);
    return res;
  });
  for (const [k, v] of Object.entries(out)) { console.log(label, k, JSON.stringify({ median: v.median, p95: v.p95, max: v.max, startMed: v.startMed, startMax: v.startMax, nStarts: v.nStarts })); for (const w of v.worst) console.log('   ', JSON.stringify(w)); }
  console.log(errors.filter((e) => !/404/.test(e)).slice(0, 3));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
