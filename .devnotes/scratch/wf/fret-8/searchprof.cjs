// Where the time of one grip search goes (harness). usage: node searchprof.cjs PORT label
const { openHarness } = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/t/h.cjs');
const T = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/t';
(async () => {
  const port = +process.argv[2]; const label = process.argv[3] || String(port);
  const { browser, page, errors } = await openHarness(port, { chars: ['alex'] });
  await page.addScriptTag({ path: T + '/geo_page.js' }); await page.addScriptTag({ path: T + '/fh_lib.js' });
  const out = await page.evaluate(async () => {
    const H = window.H, M = window.M; const ctx = M.make('alex', 'strat'); const gc = ctx.gc; const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power];
    const FH = await import('/src/game/FrettingHand.ts');
    for (const c of chords.slice(0, 3)) { gc.triggerStrum('down', c.frets); M.step(ctx, 30); }
    const fh = gc.hold.frettingHand; const stance = M.stance(ctx); const acc = {};
    const proto = Object.getPrototypeOf(fh);
    const wrapGen = (name) => { const o = proto[name]; proto[name] = function* (...a) { const g = o.apply(this, a); for (;;) { const t = performance.now(); const r = g.next(); acc[name] = (acc[name] || 0) + performance.now() - t; if (r.done) return r.value; yield; } }; };
    const wrapFn = (name) => { const o = proto[name]; proto[name] = function (...a) { const t = performance.now(); try { return o.apply(this, a); } finally { acc[name] = (acc[name] || 0) + performance.now() - t; } }; };
    for (const n of ['findGrip', 'refine', 'hoverFinger', 'placeSeed', 'placeThumb', 'solveBarre', 'settlePad', 'planTasks', 'evaluate']) { if (!proto[n]) continue; if (proto[n].constructor.name === 'GeneratorFunction') wrapGen(n); else wrapFn(n); }
    const rows = [];
    for (const c of chords) { const fing = FH.fingeringOn(ctx.spec, c.frets); if (!fing.placements.length) continue;
      for (let rep = 0; rep < 2; rep++) { for (const k in acc) acc[k] = 0; fh.searching = null; fh.ahead = false; const t = performance.now(); if (fh.searchFor) fh.searchFor(stance, fing, 3, false); else fh.solve(stance, fing, 3); const total = performance.now() - t;
        if (rep === 1) rows.push({ c: c.name, total: +total.toFixed(1), acc: Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, +v.toFixed(1)])) }); } }
    return rows;
  });
  for (const r of out) console.log(label, JSON.stringify(r));
  const avg = {}; for (const r of out) { avg.total = (avg.total || 0) + r.total / out.length; for (const [k, v] of Object.entries(r.acc)) avg[k] = (avg[k] || 0) + v / out.length; }
  console.log(label, 'AVG', JSON.stringify(Object.fromEntries(Object.entries(avg).map(([k, v]) => [k, +v.toFixed(1)]))));
  console.log(errors.filter((e) => !/404/.test(e)).slice(0, 3));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
