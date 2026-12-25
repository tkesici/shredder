const { openHarness } = require('./h.cjs');
(async () => {
  const [, , port, charId, guitarId] = process.argv;
  const { browser, page } = await openHarness(+port || 5181, { echo: true, chars: [charId] });
  for (const f of ['geo_page.js', 'fh_lib.js', 'measure_page.js']) await page.addScriptTag({ path: __dirname + '/' + f });
  const out = await page.evaluate(({ charId, guitarId }) => {
    const H = window.H, M = window.M, FG = H.FG, T = H.THREE; const ctx = M.make(charId, guitarId); const s = ctx.spec; const lines = [];
    const ch = H.chords.CHORD_BANKS.open.find((c) => c.name === 'F'); M.play(ctx, ch.frets, 16); M.skin(ctx); const fh = M.fh(ctx);
    const dm = ctx.handModel.fingers[0]; lines.push('index angles ' + JSON.stringify(Array.from(fh.target.angles.slice(0, 4)).map(M.deg)) + ' padProfile(mm) ' + JSON.stringify(Array.from(dm.padProfile).map(M.mm)) + ' L ' + JSON.stringify(dm.chain.lengths.map(M.mm)) + ' tipLen ' + M.mm(dm.tipLength) + ' radii ' + JSON.stringify(dm.radii.map(M.mm)) + ' flesh ' + JSON.stringify(dm.fleshOffsets.map(M.mm)));
    const dg = M.digits(ctx); lines.push('index joints ' + JSON.stringify(dg[0].pts.map((p) => p.toArray().map(M.mm))));
    const wireN = FG.fretWireX(s, 1), wireP = FG.fretWireX(s, 0); const tx = fh.tasks[0].contact.x;
    for (let k = 0; k < 6; k++) { const row = []; for (const x of [tx - 0.006, tx - 0.003, tx, tx + 0.003, tx + 0.006, tx + 0.012]) { const y = FG.courseY(s, k, x); const z = M.skinBottom(ctx, x, y, 7, FG.fretboardZ(s, x, y) - 0.004); row.push(z === Infinity ? null : M.mm(z - FG.frettedStringTopZ(s, k, x))); } lines.push(`course ${k} y ${M.mm(FG.courseY(s, k, tx))} measured gap at x=contact-6,-3,0,+3,+6,+12: ${JSON.stringify(row)}`); }
    lines.push('contact x ' + M.mm(tx) + ' wires ' + M.mm(wireN) + '..' + M.mm(wireP));
    return lines.join('\n');
  }, { charId, guitarId });
  console.log(out); await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
