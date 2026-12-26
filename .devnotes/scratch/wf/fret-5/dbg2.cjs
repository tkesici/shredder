const { openHarness } = require('./h.cjs');
(async () => {
  const [ch, gid, chord] = [process.argv[2] || 'alex', process.argv[3] || 'bass', process.argv[4] || 'Em'];
  const { browser, page, errors } = await openHarness(5187, { chars: [ch] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(({ ch, gid, chord }) => {
    const H = window.H, M = window.M, T = H.THREE; const ctx = M.make(ch, gid); const gc = ctx.gc; M.step(ctx, 10); const sp = ctx.spec; const res = [];
    const fh = gc.hold.frettingHand; const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const c = chords.find((x) => x.name === chord);
    const f = H.FH.fingeringOn(sp, c.frets); res.push('fingering ' + JSON.stringify(f.placements) + ' simpler ' + (f.simpler ? JSON.stringify(f.simpler.placements) : null));
    const stance = M.stance(ctx); const arm = stance.upperArmLength + stance.forearmLength;
    const rep = (label, st) => { const p = fh.solve(st, f, 3); const d0 = p.wrist.distanceTo(st.shoulder) / arm; let ds = 0; for (const s of st.sway) ds = Math.max(ds, p.wrist.distanceTo(s) / arm); res.push(`${label}: unmet ${fh.unmet.toFixed(4)} pressGap ${(fh.pressGap(sp) * 1000).toFixed(2)}mm wrist/rest ${d0.toFixed(3)} wrist/sway max ${ds.toFixed(3)} wrist ${p.wrist.toArray().map((x) => x.toFixed(3))}`); };
    rep('strapped stance', stance);
    // the same without the sway shoulders, and with the sway of walking only
    rep('no sway', Object.assign({}, stance, { sway: [] }));
    rep('walk sway only', Object.assign({}, stance, { sway: stance.sway.slice(0, 23) }));
    const sw = stance.sway.map((s) => s.distanceTo(stance.shoulder) * 1000); res.push('sway shoulders from rest mm: ' + sw.map((x) => x.toFixed(0)).join(' '));
    res.push('rest shoulder ' + stance.shoulder.toArray().map((x) => x.toFixed(3)) + ' arm ' + arm.toFixed(3));
    return res;
  }, { ch, gid, chord });
  console.log(out.join('\n')); console.log(errors.filter((e) => !/404/.test(e)).slice(0, 3));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
