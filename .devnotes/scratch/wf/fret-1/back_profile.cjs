// Back of the neck along its length: real mesh vs the spec's model, per fret.
const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page } = await openHarness(+process.argv[2] || 5181, { chars: ['alex'] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' });
  const out = await page.evaluate(() => { const H = window.H, G = window.G, FG = H.FG; const lines = [];
    for (const [id, g] of H.assets.allGuitars) { const s = g.spec; const caster = G.buildColumnCaster(g.root, { x0: s.fretboardEndX - 0.12, x1: s.nutX + 0.07, y0: s.neckCenterY - 0.06, y1: s.neckCenterY + 0.06, cell: 0.004 });
      const row = []; for (let f = 0; f <= 15; f++) { const x = FG.fretWireX(s, f) + 0.002; const cells = []; for (const a of [0, 0.6, -0.6, 0.95, -0.95]) { const y = s.neckCenterY + a * FG.neckHalfWidth(s, x); const hits = caster.cast(x, y); const mesh = hits.length ? hits[0] : NaN; cells.push(((mesh - FG.neckBackZ(s, x, y)) * 1000).toFixed(1)); } row.push(`f${f}:${cells.join('/')}`); }
      lines.push(id + ' (mesh back - model back, mm; at centre / +0.6 / -0.6 / +0.95 / -0.95 of half width)\n   ' + row.join('  ')); }
    return lines.join('\n'); });
  console.log(out); await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
