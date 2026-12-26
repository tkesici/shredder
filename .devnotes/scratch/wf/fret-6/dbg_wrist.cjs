// First person: wrist flexion of the held grips as a function of where the elbow is swung (harness).
const { openHarness } = require('./h.cjs');
(async () => {
  const chars = (process.argv[3] || 'alex,chloe').split(','); const guitars = (process.argv[4] || 'strat,classical').split(',');
  const { browser, page, errors } = await openHarness(+process.argv[2], { chars });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  for (const ch of chars) {
    const out = await page.evaluate(({ ch, guitars }) => {
      const H = window.H, M = window.M; const lines = []; const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const D = 57.2958;
      const ctx = M.make(ch, guitars[0]); const gc = ctx.gc;
      for (const g of guitars) { if (g !== ctx.guitarId) M.setGuitar(ctx, g); const sp = ctx.spec; gc.setFirstPerson(false); M.step(ctx, 10); const held = gc.watched(sp); gc.setGaze(held.gaze.pitch, held.gaze.turn); gc.setFirstPerson(true); M.step(ctx, 30);
        const hold = gc.hold, fh = hold.frettingHand; const worn = hold.stances.get(sp); const watched = worn.get(held.wear); const mem = fh.memories.get(watched);
        for (const name of ['E', 'A', 'C', 'G', 'F', 'D', 'B7', 'A5', 'G5 (High)']) { const c = chords.find((x) => x.name === name); gc.triggerStrum('down', c.frets); M.step(ctx, 30); const f = gc.holdState.fingering; let k = mem.held.get(f); let hops = 0; while (k && !k.wrist && hops++ < 4) k = mem.held.get(k); if (!k || !k.wrist) { lines.push(`${ch}/${g}/${name}: no placement`); continue; }
          fh.shoulder.copy(watched.shoulder); fh.pole.copy(watched.pole); fh.upperLength = watched.upperArmLength; fh.foreLength = watched.forearmLength; fh.wrist.copy(k.wrist); fh.rotation.copy(k.rotation); fh.inverse.copy(k.rotation).invert();
          const at = (deg) => { fh.elbowSwing = deg / D; fh.bendWrist(); return [fh.wristFlex * D, fh.wristDeviation * D]; };
          let best = [999, 0, 0]; const row = []; for (let d = -180; d < 180; d += 10) { const [fl, dv] = at(d); if (Math.abs(fl) < Math.abs(best[0])) best = [fl, d, dv]; if ([-90, -60, -30, 0, 30, 60, 90].includes(d)) row.push(`${d}:${fl.toFixed(0)}/${dv.toFixed(0)}`); }
          const reach = watched.shoulder.distanceTo(k.wrist) / (watched.upperArmLength + watched.forearmLength);
          lines.push(`${ch}/${g}/${name}: held swing ${(k.elbowSwing * D).toFixed(0)} | flex/dev at ${row.join(' ')} | least flex ${best[0].toFixed(0)} at swing ${best[1]} (dev ${best[2].toFixed(0)}) | reach ${reach.toFixed(2)}`); }
      }
      return lines;
    }, { ch, guitars });
    console.log(out.join('\n'));
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
