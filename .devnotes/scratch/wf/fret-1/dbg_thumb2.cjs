const { openHarness } = require('./h.cjs');
(async () => {
  const charId = process.argv[3], guitarId = process.argv[4], name = process.argv[5];
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181, { chars: [charId] });
  for (const s of ['geo_page.js', 'fh_lib.js', 'measure_page.js']) await page.addScriptTag({ path: __dirname + '/' + s });
  const out = await page.evaluate(({ name, charId, guitarId }) => {
    const H = window.H, M = window.M, FG = H.FG; const ctx = M.make(charId, guitarId); const s = ctx.spec; const fh = M.fh(ctx); const log = [];
    const ch = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power].find((c) => c.name === name);
    const o = fh.settleThumb.bind(fh); fh.settleThumb = (spec, place) => { const r = o(spec, place); const a = Array.from(fh.angles.slice(16, 20)).map(M.deg); const tip = fh.joints[19].toArray().map(M.mm);
      // which vertex is deepest
      const th = fh.hand.thumb; let worst = 1e9, part = -1; for (const v of th.skinVertices) { const p = fh.skinPositions; const d = window.Q.prismDistance(spec, p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); if (d < worst) { worst = d; part = fh.hand.skin.parts[v]; } }
      log.push({ place, miss: M.mm(r), angles: a, goal0: fh.thumbGoals[place].toArray().map(M.mm), tip, deepest: M.mm(worst), part, rest: th.restAngles.map(M.deg) }); return r; };
    ctx.gc.triggerStrum('down', ch.frets); M.step(ctx, 1);
    log.push({ chosen: fh.thumbPlace, thumbBase: fh.joints[16].toArray().map(M.mm), back: M.mm(FG.neckBackZ(s, fh.joints[16].x, s.neckCenterY)), half: M.mm(FG.neckHalfWidth(s, fh.joints[16].x)), limits: 'spread +-50 from 0?, base -35..55, mid<=55, end<=70' });
    return log;
  }, { name, charId, guitarId });
  for (const l of out) console.log(JSON.stringify(l));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
