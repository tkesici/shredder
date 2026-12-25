const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page } = await openHarness(+process.argv[2] || 5181, { chars: ['alex'] });
  const out = await page.evaluate(() => { const H = window.H; const o = {}; for (const [id, g] of H.assets.allGuitars) { const s = g.spec; const r = {}; for (const k of Object.keys(s)) { const v = s[k]; r[k] = typeof v === 'number' ? +(v * 1000).toFixed(1) : (Array.isArray(v) || ArrayBuffer.isView(v)) ? Array.from(v).map((x) => +(+x).toFixed(4)) : (v && v.isVector3 ? v.toArray().map((x) => +(x * 1000).toFixed(1)) : v); } o[id] = r; } return o; });
  for (const [id, s] of Object.entries(out)) console.log(id, JSON.stringify(s));
  await browser.close();
})();
