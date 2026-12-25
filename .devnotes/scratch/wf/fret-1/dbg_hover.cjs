const { openHarness } = require('./h.cjs');
(async () => {
  const charId = process.argv[3], guitarId = process.argv[4], name = process.argv[5], f = +process.argv[6];
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181, { chars: [charId] });
  for (const s of ['geo_page.js', 'fh_lib.js', 'measure_page.js']) await page.addScriptTag({ path: __dirname + '/' + s });
  const out = await page.evaluate(({ name, charId, guitarId, f }) => {
    const H = window.H, M = window.M; const ctx = M.make(charId, guitarId); const s = ctx.spec; const fh = M.fh(ctx); const log = [];
    const ch = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power].find((c) => c.name === name);
    const oK = fh.knuckleForHeight.bind(fh); fh.knuckleForHeight = (spec, ff, h, onSkin) => { const r = oK(spec, ff, h, onSkin); if (ff === f && onSkin) { fh.angles[f * 4 + 1] = r; fh.computeDigit(fh.hand.fingers[f], f * 4); log.push({ final: true, height: M.mm(h), knuckle: M.deg(r), clearanceThere: M.mm(fh.skinClearance(spec, f)), scan: [-15, -10, -5, 0, 5, 10, 20, 30, 45, 60, 75, 90].map((k) => { fh.angles[f * 4 + 1] = k * Math.PI / 180; fh.computeDigit(fh.hand.fingers[f], f * 4); return [k, M.mm(fh.skinClearance(spec, f))]; }) }); fh.angles[f * 4 + 1] = r; } return r; };
    const oH = fh.hoverFinger.bind(fh); fh.hoverFinger = (spec, ff) => { oH(spec, ff); if (ff === f) log.push({ after: Array.from(fh.angles.slice(f * 4, f * 4 + 4)).map(M.deg), clear: M.mm(fh.skinClearance(spec, f)), overlapPrev: f > 0 ? M.mm(fh.fingerOverlap(f, f - 1)) : null, overlapNext: M.mm(fh.fingerOverlap(f, f + 1)), depth: M.mm(fh.skinDepthInNeck(spec, f)) }); };
    ctx.gc.triggerStrum('down', ch.frets); M.step(ctx, 1);
    return log;
  }, { name, charId, guitarId, f });
  for (const l of out) console.log(JSON.stringify(l));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
