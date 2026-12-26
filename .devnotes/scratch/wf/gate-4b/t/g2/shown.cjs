// Gate-2: which of the 20 chords each hand really shows as its own fingering, per character, guitar and view, everything worked out
// with the body standing still (simulated 60 fps, fake clock). usage: node shown.cjs PORT toolsDir chars(csv) guitars(csv) out.json
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs');
(async () => {
  const port = +process.argv[2]; const R = process.argv[3]; const chars = process.argv[4].split(','); const guitars = process.argv[5].split(','); const outFile = process.argv[6];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: chars[0], guitar: 'strat', cam: 2, settleMs: 800 });
  await page.addScriptTag({ path: R + '/rv_page.js' }); await page.evaluate(() => window.RV.init());
  await page.addScriptTag({ path: R + '/s2/rv3_page.js' });
  await page.evaluate(() => { window.X.instrument(); window.X.fakeClock(true); });
  const all = [];
  for (const char of chars) {
    const t0 = Date.now();
    const res = await page.evaluate(({ char, guitars }) => {
      const RV = window.RV, X = window.X; document.querySelector(`[data-char="${char}"]`).click(); RV.s.setMoveInput(0, 0, false); X.steps(3);
      const out = [];
      for (const kind of ['lead', 'pov']) {
        RV.setCam(kind === 'pov' ? 1 : 2); X.steps(3);
        for (const g of guitars) {
          RV.setGuitar(g); X.steps(2); const n0 = X.solves.length; const frames = X.drain(kind, 3000);
          const chords = RV.chordList(); const rows = [];
          for (const c of chords) {
            RV.s.triggerGuitarHit('down', c.frets); X.steps(30);
            const f = RV.ctx(kind).fingering(); const sol = X.solves.slice(n0).filter((s) => s.hand === kind && s.fingering === f).pop();
            rows.push({ chord: c.name, shown: X.shown(kind), unmet: sol ? sol.unmet : null });
          }
          out.push({ char, kind, guitar: g, frames, rows });
        }
      }
      return out;
    }, { char, guitars });
    all.push(...res);
    for (const r of res) { const bad = r.rows.filter((x) => x.shown !== 'own'); console.log(`${r.char}/${r.guitar}/${r.kind}: not its own fingering ${bad.length}/20 [${bad.map((x) => `${x.chord}:${x.shown.split(' ')[0]}(${x.unmet})`).join(' ')}]`); }
    console.log(`  ${char}: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
  fs.writeFileSync(outFile, JSON.stringify(all));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
