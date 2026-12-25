// Gate-2: why did the measure run show maya/sunburst/G5 (High) as the idle hand on the candidate? Replays run_measure's flow in variants.
// usage: node dbg_measure.cjs PORT toolsDir char guitar
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const port = +process.argv[2]; const R = process.argv[3]; const char = process.argv[4] || 'maya'; const guitar = process.argv[5] || 'sunburst';
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char, guitar: 'strat', cam: 2, settleMs: 1200 });
  await page.addScriptTag({ path: R + '/rv_page.js' }); await page.evaluate(() => window.RV.init());
  await page.addScriptTag({ path: R + '/s2/rv3_page.js' }); await page.evaluate(() => window.X.instrument());
  for (const variant of ['measure', 'nomeasure', 'fulldrain', 'measure']) {
    const res = await page.evaluate(async ({ char, guitar, variant }) => {
      const RV = window.RV, X = window.X; const other = char === 'alex' ? 'maya' : 'alex';
      document.querySelector(`[data-char="${other}"]`).click(); RV.step(3); document.querySelector(`[data-char="${char}"]`).click(); RV.step(3);
      RV.setCam(2); RV.step(3);
      const chords = RV.chordList(); const log = [];
      const play = (measure) => { for (const c of chords) { RV.s.triggerGuitarHit('down', c.frets); RV.step(24); if (measure) RV.measure(RV.ctx('lead')); } };
      RV.setGuitar('strat'); RV.step(1); await RV.drain('lead', 6000); play(variant !== 'nomeasure');
      const n0 = X.solves.length;
      RV.setGuitar(guitar); RV.step(1); const drain = await RV.drain('lead', variant === 'fulldrain' ? 30000 : 6000);
      const nDrain = X.solves.length;
      const rows = [];
      for (const c of chords) { RV.s.triggerGuitarHit('down', c.frets); RV.step(24); if (variant !== 'nomeasure') RV.measure(RV.ctx('lead')); const f = RV.ctx('lead').fingering(); const all = X.solves.slice(n0).map((s, i) => ({ s, i })).filter((e) => e.s.hand === 'lead' && e.s.fingering === f); const e = all[all.length - 1]; rows.push({ chord: c.name, shown: X.shown('lead').split(' ')[0], wristX: +RV.ctx('lead').fh.current.wrist.x.toFixed(3), unmet: e ? e.s.unmet : null, when: e ? (e.i + n0 < nDrain ? 'drain#' + e.i : 'on demand') : 'never', times: all.length }); }
      const fh = RV.ctx('lead').fh; let st = null; if (fh.memories) for (const [s] of fh.memories) if (s.spec === fh.spec) st = { shoulder: s.shoulder.toArray().map((v) => +v.toFixed(4)), sway: s.sway.length, arm: +(s.upperArmLength + s.forearmLength).toFixed(4), unit: +s.handUnit.toFixed(5) };
      return { variant, drain, order: X.solves.slice(n0, nDrain).filter((s) => s.hand === 'lead').map((s) => s.what + '(' + s.unmet + ')').slice(0, 4), rows, st };
    }, { char, guitar, variant });
    const bad = res.rows.filter((r) => r.shown !== 'own'); const g = res.rows.find((r) => r.chord === 'G5 (High)');
    console.log(`${res.variant}: drain ${JSON.stringify(res.drain)}; first solves ${res.order.join(' | ')}; not own [${bad.map((r) => `${r.chord}:${r.shown}(${r.unmet},${r.when})`).join(' ')}]; G5 (High) ${JSON.stringify(g)}; stance ${JSON.stringify(res.st)}`);
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
