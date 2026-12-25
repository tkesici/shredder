// usage: node run_measure.cjs PORT char guitars(csv) kinds(csv: lead,pov) out.json [chords csv]
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs');
(async () => {
  const port = +process.argv[2] || 5182; const char = process.argv[3] || 'alex'; const guitars = (process.argv[4] || 'strat').split(',');
  const kinds = (process.argv[5] || 'lead').split(','); const outFile = process.argv[6] || `${__dirname}/m_${char}.json`; const only = process.argv[7] ? process.argv[7].split(',') : null;
  const t00 = Date.now();
  const { browser, page, errors, bootMs } = await L.open(port);
  await L.enterStage(page, { char, guitar: 'strat', cam: 2, settleMs: 1200 });
  await page.addScriptTag({ path: '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review/rv_page.js' });
  await page.addScriptTag({ path: __dirname + '/rv2_page.js' });
  await page.evaluate(() => window.RV.init());
  // record how far each solved fingering is from meeting the solver's own requirements (its `unmet`), per hand
  await page.evaluate(() => { const RV = window.RV; RV.unmetOf = (fh) => { if (!fh.__unmet) { fh.__unmet = new Map(); const solve = fh.solve.bind(fh); fh.solve = (m, spec, fingering, ...rest) => { const r = solve(m, spec, fingering, ...rest); fh.__unmet.set(fingering || 'rest', +fh.unmet.toFixed(1)); return r; }; } return fh.__unmet; }; for (const k of ['lead', 'pov', 'bassist']) RV.unmetOf(RV.ctx(k).fh); });
  const rows = []; const meta = [];
  for (const kind of kinds) {
    await page.evaluate((kind) => { window.RV.setCam(kind === 'pov' ? 1 : 2); window.RV.step(3); }, kind);
    for (const g of guitars) {
      const t0 = Date.now();
      const part = await page.evaluate(async ({ g, kind, only }) => {
        const RV = window.RV; const res = []; RV.TM = {};
        RV.setGuitar(g); const tSolve0 = performance.now(); RV.step(1); const firstUpdateMs = performance.now() - tSolve0;
        const drain = await RV.drain(kind, 6000);
        const chords = RV.chordList().filter((c) => !only || only.includes(c.name));
        let measureMs = 0;
        for (const c of chords) {
          RV.s.triggerGuitarHit('down', c.frets);
          RV.step(24);
          const t = performance.now(); const r = RV.measure(RV.ctx(kind)); measureMs += performance.now() - t;
          r.chord = c.name; r.bank = c.bank; r.guitar = g; { const cx = RV.ctx(kind); const f = cx.fingering(); const pl = f && f.placements.length ? cx.fh.placements.get(f) : null; r.unmet = RV.unmetOf(cx.fh).get(f) ?? null; r.idleOnStrings = RV.idleOnStrings(cx, 0); r.idleFallback = !!pl && pl === cx.fh.restPlacements.get(3); } res.push(r);
        }
        const H = RV.hand(RV.ctx(kind).model);
        return { res, drain, firstUpdateMs, measureMs, hand: { count: H.count, samples: H.samples.n, meshes: H.meshNames, digitTris: H.digitTris.map((t) => t.length / 3) }, field: { tri: RV.field(RV.ctx(kind)).triCount }, tm: Object.fromEntries(Object.entries(RV.TM).map(([k, v]) => [k, Math.round(v)])) };
      }, { g, kind, only });
      for (const r of part.res) { r.char = char; r.ctx = kind; rows.push(r); }
      meta.push({ char, g, kind, drain: part.drain, firstUpdateMs: part.firstUpdateMs, hand: part.hand });
      console.error(`${char}/${g}/${kind}: ${part.res.length} poses, wall ${((Date.now() - t0) / 1000).toFixed(1)} s, measure ${(part.measureMs / 1000).toFixed(1)} s, firstUpdate ${part.firstUpdateMs.toFixed(1)} ms, drain ${JSON.stringify(part.drain)}, hand ${JSON.stringify(part.hand)}, tm ${JSON.stringify(part.tm)}`);
    }
  }
  fs.writeFileSync(outFile, JSON.stringify(rows)); fs.writeFileSync(outFile.replace(/\.json$/, '.meta.json'), JSON.stringify(meta));
  console.error(`boot ${bootMs} ms, total ${((Date.now() - t00) / 1000).toFixed(1)} s, errors: ${errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ')}`);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
