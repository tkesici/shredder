// Every character x guitar: a chord sequence at 60 fps; per change the deepest skin inside the neck (prism) and which part.
const { openHarness } = require('./h.cjs');
(async () => {
  const chars = (process.argv[3] || 'alex,devon,chloe,maya').split(','); const guitars = (process.argv[4] || 'strat,sunburst,ibanez,acoustic,12string,classical,bass').split(',');
  const { browser, page } = await openHarness(+process.argv[2] || 5181, { chars });
  for (const s of ['geo_page.js', 'fh_lib.js', 'measure_page.js']) await page.addScriptTag({ path: __dirname + '/' + s });
  const rows = [];
  for (const ch of chars) rows.push(...await page.evaluate(({ ch, guitars }) => {
    const H = window.H, M = window.M, Q = window.Q; const ctx = M.make(ch, guitars[0]); const fh = M.fh(ctx); const gc = ctx.gc; const all = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const C = (n) => all.find((c) => c.name === n).frets;
    const names = ['I0', 'I1', 'I2', 'M0', 'M1', 'M2', 'R0', 'R1', 'R2', 'L0', 'L1', 'L2', 'T0', 'T1', 'T2', 'palm']; const out = [];
    const seq = ['E', 'A', 'D', 'G', 'C', 'F', 'B7', 'Am', 'Dm', 'Em', 'E5', 'F5', 'G5', 'A5', 'C5', 'E5 (High)', 'G5 (High)', 'D5', 'B5', 'E'];
    for (const g of guitars) { if (g !== ctx.guitarId) M.setGuitar(ctx, g); const s = ctx.spec; for (const n of seq) { gc.triggerStrum('down', C(n)); M.step(ctx, 2); } M.step(ctx, 12);
      for (let k = 0; k < seq.length; k++) { gc.triggerStrum('down', C(seq[k])); let deep = 0, part = -1, liftMin = 1e9; for (let i = 0; i < 14; i++) { gc.update(1 / 60, 0, false, 0, 0.3); if (fh.changeProgress >= 1 && i > 0) { /* settled */ }
          M.skin(ctx); for (const sk of ctx.skin) for (let q = 0; q < sk.verts.length; q++) { const d = -Q.prismDistance(s, sk.pos[q * 3], sk.pos[q * 3 + 1], sk.pos[q * 3 + 2]); if (d > deep) { deep = d; part = sk.slots[q]; } } }
        out.push({ ch, g, change: (k ? seq[k - 1] : seq[seq.length - 1]) + '>' + seq[k], deep: +(deep * 1000).toFixed(1), part: names[part] || '' }); } }
    return out; }, { ch, guitars }));
  await browser.close();
  const n = rows.length; const over = (t) => rows.filter((r) => r.deep > t).length; console.log(`changes: ${n}; deepest skin in the neck during the change (incl. end pose) >1mm: ${over(1)}  >2mm: ${over(2)}  >3mm: ${over(3)}  >5mm: ${over(5)}  >10mm: ${over(10)}`);
  const by = (key, t) => { const m = {}; for (const r of rows) if (r.deep > t) m[r[key]] = (m[r[key]] || 0) + 1; return JSON.stringify(m); };
  console.log('>3mm by guitar', by('g', 3), 'by char', by('ch', 3), 'by part', by('part', 3));
  console.log(rows.sort((a, b) => b.deep - a.deep).slice(0, 14).map((r) => `${r.ch}/${r.g} ${r.change} ${r.part} ${r.deep}`).join(' | '));
  require('fs').writeFileSync(__dirname + '/change_sweep.json', JSON.stringify(rows));
})().catch((e) => { console.error(e); process.exit(1); });
