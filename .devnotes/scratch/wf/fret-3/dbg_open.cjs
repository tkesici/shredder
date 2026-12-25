// Which digit touches which open string, for one pose. usage: node dbg_open.cjs PORT char guitar chord
const { openHarness } = require('./h.cjs');
(async () => {
  const [port, ch, g, chord] = [+process.argv[2], process.argv[3], process.argv[4], process.argv[5]];
  const { browser, page, errors } = await openHarness(port, { chars: [ch] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' }); await page.addScriptTag({ path: __dirname + '/measure_page.js' });
  const out = await page.evaluate(({ ch, g, chord }) => {
    const H = window.H, M = window.M, Q = window.Q, FG = H.FG; const ctx = M.make(ch, g); const c = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power].find((x) => x.name === chord);
    ctx.gc.triggerStrum('down', c.frets); M.step(ctx, 1); const fh = M.fh(ctx); const unmet = fh.unmet; M.step(ctx, 15); M.skin(ctx); const s = ctx.spec; const dg = M.digits(ctx);
    const res = { unmet, reach: fh.shoulder ? fh.shoulder.distanceTo(fh.wrist) / (fh.upperLength + fh.foreLength) : null, digits: [] };
    for (let d = 0; d < 5; d++) { const mask = 7 << (d * 3); const row = { d, angles: dg[d].angles.map((a) => Math.round(a * 180 / Math.PI)), strings: {} };
      for (let si = 0; si < 6; si++) { const k = FG.courseOfString(s, si + 1); let low = Infinity, at = 0; for (let x = s.nutX - 0.001; x > s.nutX - 0.2; x -= 0.001) { const y = FG.courseY(s, k, x); const z = M.skinBottom(ctx, x, y, mask, FG.fretboardZ(s, x, y) - 0.001); if (z !== Infinity && z - FG.openStringTopZ(s, k, x) < low) { low = z - FG.openStringTopZ(s, k, x); at = -12 * Math.log2(1 - (s.nutX - x) / s.scaleLength); } }
        if (low < 0.02) row.strings['s' + (si + 1) + (c.frets[si] === 0 ? 'open' : c.frets[si] < 0 ? 'x' : 'f' + c.frets[si])] = (low * 1000).toFixed(1) + '@' + at.toFixed(1); }
      res.digits.push(row); }
    const r = Q.measure(ctx, c.frets); res.openClear = r.openClear; res.overlap = r.overlap; res.pair = r.overlapPair; res.idle = r.idle.map((i) => [i.f, +(i.clear * 1000).toFixed(1)]);
    return res;
  }, { ch, g, chord });
  console.log(JSON.stringify(out, null, 1).replace(/\n\s+/g, ' '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
