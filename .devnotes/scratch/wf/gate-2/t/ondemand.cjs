// Gate-2: what each hand shows when the player plays at once after a guitar change (fingerings worked out on demand, on the frame
// of the hit, in the order played) against what it shows when everything was worked out ahead. Body standing still, simulated 60 fps.
// usage: node ondemand.cjs PORT toolsDir chars(csv) guitars(csv) kinds(csv) out.json
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs');
(async () => {
  const port = +process.argv[2]; const R = process.argv[3]; const chars = process.argv[4].split(','); const guitars = process.argv[5].split(','); const kinds = process.argv[6].split(','); const outFile = process.argv[7];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: chars[0], guitar: 'strat', cam: 2, settleMs: 800 });
  await page.addScriptTag({ path: R + '/rv_page.js' }); await page.evaluate(() => window.RV.init());
  await page.addScriptTag({ path: R + '/s2/rv3_page.js' });
  await page.evaluate(() => { window.X.instrument(); window.X.fakeClock(true); });
  const all = [];
  for (const char of chars) {
    const t0 = Date.now();
    const res = await page.evaluate(({ char, guitars, kinds }) => {
      const RV = window.RV, X = window.X; document.querySelector(`[data-char="${char}"]`).click(); RV.s.setMoveInput(0, 0, false); X.steps(3);
      const out = []; const chords = RV.chordList();
      const forget = (kind) => { const fh = RV.ctx(kind).fh; if (fh.memories) fh.memories.clear(); else { fh.placements.clear(); fh.restPlacements.clear(); } };
      const wrist = (kind) => { const w = RV.ctx(kind).fh.current.wrist; return +w.x.toFixed(3); };
      for (const kind of kinds) {
        RV.setCam(kind === 'pov' ? 1 : 2); X.steps(3);
        for (const g of guitars) {
          const other = g === 'strat' ? 'ibanez' : 'strat';
          const pass = (order, drainFirst) => {
            RV.s.guitarist.heldShape = null; RV.s.guitarist.holdState.fingering = null; RV.s.povViewmodel.heldShape = null; RV.s.povViewmodel.fingering = null;
            RV.setGuitar(other); X.steps(2); forget('lead'); forget('pov'); RV.setGuitar(g); X.steps(2);
            if (drainFirst) X.drain(kind, 3000);
            const n0 = X.solves.length; const rows = {};
            for (const c of order) { RV.s.triggerGuitarHit('down', c.frets); X.steps(30); const f = RV.ctx(kind).fingering(); const sol = X.solves.slice(n0).filter((s) => s.hand === kind && s.fingering === f).pop(); rows[c.name] = { shown: X.shown(kind).split(' ')[0], wristX: wrist(kind), unmet: sol ? sol.unmet : null }; }
            return rows;
          };
          const ahead = pass(chords, true);
          const atOnce = pass(chords, false);
          const reversed = pass([...chords].reverse(), false);
          out.push({ char, kind, guitar: g, ahead, atOnce, reversed });
        }
      }
      return out;
    }, { char, guitars, kinds });
    all.push(...res);
    for (const r of res) {
      const names = Object.keys(r.ahead); const diff = names.filter((n) => r.ahead[n].shown !== r.atOnce[n].shown || r.ahead[n].shown !== r.reversed[n].shown || Math.abs(r.ahead[n].wristX - r.atOnce[n].wristX) > 0.004 || Math.abs(r.ahead[n].wristX - r.reversed[n].wristX) > 0.004);
      const notOwn = (p) => names.filter((n) => r[p][n].shown !== 'own').map((n) => `${n}:${r[p][n].shown}`).join(' ');
      console.log(`${r.char}/${r.guitar}/${r.kind}: not own ahead [${notOwn('ahead')}] at once [${notOwn('atOnce')}] reversed [${notOwn('reversed')}]; differs ${diff.length}: ${diff.map((n) => `${n} ${r.ahead[n].shown}@${r.ahead[n].wristX}(${r.ahead[n].unmet})/${r.atOnce[n].shown}@${r.atOnce[n].wristX}(${r.atOnce[n].unmet})/${r.reversed[n].shown}@${r.reversed[n].wristX}(${r.reversed[n].unmet})`).join('; ')}`);
    }
    console.log(`  ${char}: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
  fs.writeFileSync(outFile, JSON.stringify(all));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
