// One chord change, frame by frame: deepest skin in the neck per part, detours chosen.
const { openHarness } = require('./h.cjs');
(async () => {
  const [charId, guitarId, a, b] = process.argv.slice(3);
  const { browser, page } = await openHarness(+process.argv[2] || 5181, { chars: [charId] });
  for (const s of ['geo_page.js', 'fh_lib.js', 'measure_page.js']) await page.addScriptTag({ path: __dirname + '/' + s });
  const out = await page.evaluate(({ charId, guitarId, a, b }) => {
    const H = window.H, M = window.M, Q = window.Q; const ctx = M.make(charId, guitarId); const s = ctx.spec; const fh = M.fh(ctx); const gc = ctx.gc; const all = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const C = (n) => all.find((c) => c.name === n).frets;
    const names = ['I0', 'I1', 'I2', 'M0', 'M1', 'M2', 'R0', 'R1', 'R2', 'L0', 'L1', 'L2', 'T0', 'T1', 'T2', 'palm']; const lines = [];
    gc.triggerStrum('down', C(b)); M.step(ctx, 20); gc.triggerStrum('down', C(a)); M.step(ctx, 20); gc.triggerStrum('down', C(b));
    for (let i = 0; i < 12; i++) { gc.update(1 / 60, 0, false, 0, 0.3); M.skin(ctx); const deep = new Array(16).fill(0); for (const sk of ctx.skin) for (let q = 0; q < sk.verts.length; q++) { const d = -Q.prismDistance(s, sk.pos[q * 3], sk.pos[q * 3 + 1], sk.pos[q * 3 + 2]); if (d > deep[sk.slots[q]]) deep[sk.slots[q]] = d; }
      lines.push(`frame ${i} progress ${fh.changeProgress.toFixed(2)} handDrop ${M.mm(fh.handDrop)} detours [${Array.from(fh.detours)}] inside: ` + deep.map((d, k) => (d > 0.0003 ? `${names[k]}:${M.mm(d)}` : '')).filter(Boolean).join(' ')); }
    return lines.join('\n');
  }, { charId, guitarId, a, b });
  console.log(out); await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
