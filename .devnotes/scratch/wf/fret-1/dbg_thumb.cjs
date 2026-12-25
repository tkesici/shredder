const { openHarness } = require('./h.cjs');
(async () => {
  const [, , port, charId, guitarId, chord] = process.argv;
  const { browser, page } = await openHarness(+port || 5181, { echo: true, chars: [charId] });
  for (const f of ['geo_page.js', 'fh_lib.js', 'measure_page.js']) await page.addScriptTag({ path: __dirname + '/' + f });
  const out = await page.evaluate(({ charId, guitarId, chord }) => {
    const H = window.H, M = window.M, Q = window.Q, FG = H.FG; const ctx = M.make(charId, guitarId); const s = ctx.spec; const lines = [];
    const ch = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power].find((c) => c.name === chord); M.play(ctx, ch.frets, 16); M.skin(ctx);
    const fh = M.fh(ctx); lines.push('thumbGoal ' + JSON.stringify(fh.thumbGoal.toArray().map(M.mm)) + ' press ' + JSON.stringify(fh.thumbPress.toArray().map((v) => +v.toFixed(2))) + ' thumb angles ' + JSON.stringify(Array.from(fh.target.angles.slice(16)).map(M.deg)) + ' rest ' + JSON.stringify(ctx.handModel.thumb.restAngles.map(M.deg)));
    const caster = Q.casterFor(ctx); const pts = [];
    for (const sk of ctx.skin) for (let i = 0; i < sk.verts.length; i++) { const sl = sk.slots[i]; if (sl < 12 || sl > 14) continue; const x = sk.pos[i * 3], y = sk.pos[i * 3 + 1], z = sk.pos[i * 3 + 2]; const d = Q.depthInside(ctx, x, y, z); if (d > 0.001) { const hits = caster.cast(x, y); pts.push([sl, M.mm(x), M.mm(y - s.neckCenterY), M.mm(z), 'depth', M.mm(d), 'meshBottom', hits.length ? M.mm(hits[0]) : null, 'modelBack', M.mm(FG.neckBackZ(s, x, y)), 'hw', M.mm(FG.neckHalfWidth(s, x)), 'fret', +(12 * Math.log2(s.scaleLength / (s.scaleLength - (s.nutX - x)))).toFixed(1)]); } }
    pts.sort((a, b) => b[5] - a[5]); lines.push('inside verts: ' + pts.length); for (const p of pts.slice(0, 8)) lines.push('  ' + JSON.stringify(p));
    const dg = M.digits(ctx); lines.push('thumb joints ' + JSON.stringify(dg[4].pts.map((p) => p.toArray().map(M.mm))));
    return lines.join('\n');
  }, { charId, guitarId, chord });
  console.log(out); await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
