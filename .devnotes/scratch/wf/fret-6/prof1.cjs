// Where the time of a first entry into first person and of a guitar change goes (harness; JS only).
const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2], { chars: ['alex'] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(() => {
    const H = window.H, M = window.M; const lines = []; const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power];
    const T = (label, fn, n = 1) => { const t = performance.now(); let r; for (let i = 0; i < n; i++) r = fn(i); lines.push(`${label}: ${((performance.now() - t) / n).toFixed(2)} ms`); return r; };
    const ctx = M.make('alex', 'strat'); const gc = ctx.gc; ctx.gc.triggerStrum('down', chords[0].frets); M.step(ctx, 30);
    for (const g of ['sunburst', 'acoustic', 'bass']) { const asset = H.assets.allGuitars.get(g); const sp = asset.spec;
      T(`${g}: gc.setGuitar`, () => gc.setGuitar(asset)); ctx.spec = sp; ctx.guitarId = g;
      T(`${g}: first update after the change`, () => gc.update(1 / 60, 0, false, 0, 0.3));
      T(`${g}: second update`, () => gc.update(1 / 60, 0, false, 0, 0.3));
      const hold = gc.hold; const fh = hold.frettingHand; const strapped = [...hold.stances.get(sp).values()][0];
      T(`${g}: one solve (C)`, () => fh.solve(strapped, H.FH.fingeringOn(sp, chords[7].frets), 3), 5);
      T(`${g}: watched() hold + gaze`, () => { gc.watchedHolds.delete(sp); return gc.watched(sp); });
      const held = gc.watched(sp);
      T(`${g}: frettingStance(watched) first`, () => hold.frettingStance(gc.root, sp, held.wear));
      T(`${g}: hold.atRest(noop)`, () => hold.atRest(() => 0), 3);
      T(`${g}: pointOnBody x100`, () => { const v = new H.THREE.Vector3(); for (let i = 0; i < 100; i++) hold.pointOnBody(gc.root, sp, held.wear, 0.1, 0, 0, v); });
      gc.setGaze(held.gaze.pitch, held.gaze.turn); gc.setFirstPerson(true);
      for (let i = 0; i < 12; i++) T(`${g}: fp frame ${i}`, () => gc.update(1 / 60, 0, false, 0, 0.3));
      gc.setFirstPerson(false); M.step(ctx, 30);
    }
    return lines;
  });
  console.log(out.join('\n')); console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
