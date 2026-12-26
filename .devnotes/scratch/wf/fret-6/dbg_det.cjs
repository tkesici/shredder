// Is FrettingHand.solve a function of (stance, fingering) alone? (harness)
const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2], { chars: ['devon'] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(() => {
    const H = window.H, M = window.M; const ctx = M.make('devon', 'acoustic'); const fh = M.fh(ctx); const sp = ctx.spec; const lines = [];
    const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const F = (n) => H.FH.fingeringOn(sp, chords.find((c) => c.name === n).frets);
    ctx.gc.triggerStrum('down', chords[0].frets); M.step(ctx, 2); const stance = M.stance(ctx);
    const w = (p) => p.wrist.toArray().map((x) => (x * 1000).toFixed(2)).join(',') + ' a' + Array.from(p.angles).slice(0, 4).map((x) => (x * 57.3).toFixed(1)).join('/');
    const sol = (n) => w(fh.solve(stance, F(n), 3));
    lines.push('D5 first   ' + sol('D5')); lines.push('D5 again   ' + sol('D5'));
    sol('A5'); lines.push('D5 after A5 ' + sol('D5'));
    sol('E'); sol('A'); sol('F'); lines.push('D5 after E,A,F ' + sol('D5'));
    const resets = { angles: () => fh.angles.fill(0), thumbPlace: () => { fh.thumbPlace = 0; }, skin: () => fh.skinPositions.fill(0), joints: () => fh.joints.forEach((j) => j.set(0, 0, 0)), goals: () => fh.tasks.forEach((t) => { t.goal.set(0, 0, 0); t.contact.set(0, 0, 0); t.barreEnd.set(0, 0, 0); t.endCourse = 0; t.fret = 0; t.course = 0; }), flesh: () => { fh.flesh.forEach((v) => v.set(0, 0, 0)); fh.hinges.forEach((v) => v.set(0, 0, 0)); }, frames: () => fh.skinFrames.fill(0), finalists: () => { fh.finalistWrists.forEach((v) => v.set(0, 0, 0)); fh.finalistRotations.forEach((q) => q.identity()); fh.finalistSwings.fill(0); }, wrist: () => { fh.wrist.set(0, 0, 0); fh.rotation.identity(); fh.elbowSwing = 0; }, thumbGoals: () => { fh.thumbGoals.forEach((v) => v.set(0, 0, 0)); fh.thumbPresses.forEach((v) => v.set(0, 0, 1)); } };
    for (const [name, fn] of Object.entries(resets)) { sol('F'); fn(); lines.push(`D5 after F, reset ${name}: ` + sol('D5')); }
    sol('F'); for (const fn of Object.values(resets)) fn(); lines.push('D5 after F, reset all: ' + sol('D5'));
    return lines;
  });
  console.log(out.join('\n')); console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
