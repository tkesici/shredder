// Bisect what makes a solve depend on the guitars solved before (harness)
const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2], { chars: ['devon'] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(() => {
    const H = window.H, M = window.M; const lines = []; const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const A5 = chords.find((c) => c.name === 'A5');
    const w = (p) => p.wrist.toArray().map((x) => (x * 1000).toFixed(2)).join(',');
    const b = M.make('devon', 'strat'); M.setGuitar(b, 'acoustic'); b.gc.triggerStrum('down', chords[0].frets); M.step(b, 2);
    const fh = M.fh(b); const st = M.stance(b); const f = H.FH.fingeringOn(b.spec, A5.frets); const sol = () => w(fh.solve(st, f, 3));
    lines.push('acoustic after make(strat)+setGuitar, 1 chord: ' + sol());
    const gs = H.assets.allGuitars; const other = (g, names) => { const sp = gs.get(g).spec; M.setGuitar(b, g); b.gc.triggerStrum('down', chords[0].frets); M.step(b, 2); const st2 = M.stance(b); for (const n of names) fh.solve(st2, H.FH.fingeringOn(sp, chords.find((c) => c.name === n).frets), 3); M.setGuitar(b, 'acoustic'); b.gc.triggerStrum('down', chords[0].frets); M.step(b, 2); };
    for (const g of ['sunburst', 'ibanez', 'strat']) { for (const n of ['E', 'A', 'F', 'B7', 'G', 'A5', 'G5 (High)']) { other(g, [n]); const r = sol(); if (!lines.some((l) => l.endsWith(r))) lines.push(`after solving ${g}/${n}: ` + r); } }
    lines.push('same stance object? ' + (M.stance(b) === st));
    const resets = { skin: () => fh.skinPositions.fill(0), vectors: () => { for (const k of ['digitForward', 'digitHinge', 'digitPalmward', 'digitAlong', 'digitAcross', 'digitAlongMiddle', 'digitAcrossMiddle', 'localGoal', 'padStart', 'padGoal', 'contactPoint']) fh[k].set(0, 0, 0); fh.joints.forEach((j) => j.set(0, 0, 0)); fh.flesh.forEach((v) => v.set(0, 0, 0)); fh.hinges.forEach((v) => v.set(0, 0, 0)); }, angles: () => fh.angles.fill(0), tasks: () => fh.tasks.forEach((t) => { t.goal.set(0, 0, 0); t.contact.set(0, 0, 0); t.barreEnd.set(0, 0, 0); t.endCourse = 0; t.fret = 0; t.course = 0; t.kind = 0; }), arrays: () => { fh.stopFrets.fill(0); fh.ringsOpen.fill(0); fh.deepest.fill(0); fh.residuals.fill(0); fh.baseResiduals.fill(0); fh.jacobian.fill(0); fh.skinFrames.fill(0); fh.normal.fill(0); fh.gradient.fill(0); fh.step.fill(0); }, thumb: () => { fh.thumbPlace = 0; fh.thumbGoals.forEach((v) => v.set(0, 0, 0)); fh.thumbPresses.forEach((v) => v.set(0, 0, 1)); }, misc: () => { fh.homeX = 0; fh.thickestString = 0; fh.unmet = 0; fh.elbowSwing = 0; fh.wrist.set(0, 0, 0); fh.rotation.identity(); fh.reachedFrom = fh.shoulder; } };
    for (const [name, fn] of Object.entries(resets)) { other('sunburst', ['A5', 'F']); fn(); lines.push(`after sunburst A5+F, reset ${name}: ` + sol()); }
    lines.push('twice in a row now: ' + sol() + ' / ' + sol());
    return lines;
  });
  console.log(out.join('\n')); console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
