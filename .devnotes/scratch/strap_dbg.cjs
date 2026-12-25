const { boot } = require('./hold_lib.cjs');
const c = process.argv[2] || 'alex'; const guitar = process.argv[3] || 'strat'; const f0 = +(process.argv[4] || 94), f1 = +(process.argv[5] || 98); const st0 = +(process.argv[6] || 47), st1 = +(process.argv[7] || 54);
(async () => {
  const { browser, page, errs } = await boot();
  await page.click(`[data-char="${c}"]`); await page.click('#btnEnterStage').catch(() => {});
  await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), guitar);
  await page.waitForTimeout(1200);
  const r = await page.evaluate(({ f0, f1, st0, st1 }) => {
    const { stageScene: s } = window.__shredder; const g = s.guitarist; const strap = g.strapRig; const out = [];
    const fmt = (arr, a, b, k = 1000) => Array.from(arr.slice(a, b), x => +(x * k).toFixed(1)).join(' ');
    for (let f = 0; f <= f1; f++) {
      g.update(1 / 60, 0, false, 0, 0.5);
      if (f < f0) continue;
      const run = strap.backRun; const L = run.chainLength;
      out.push(`f${f} len=${L[0]},${L[1]},${L[2]} tilt[${fmt(strap.stationTilt, st0, st1, 100)}] lift[${fmt(strap.stationLift, st0, st1)}]`);
      out.push('   c1: ' + Array.from({ length: Math.min(L[1], 14) }, (_, i) => `(${(run.chainU[1][i] * 1000).toFixed(0)},${(run.chainV[1][i] * 1000).toFixed(0)})`).join(' '));
      out.push('   c0: ' + Array.from({ length: Math.min(L[0], 14) }, (_, i) => `(${(run.chainU[0][i] * 1000).toFixed(0)},${(run.chainV[0][i] * 1000).toFixed(0)})`).join(' '));
      out.push('   c2: ' + Array.from({ length: Math.min(L[2], 14) }, (_, i) => `(${(run.chainU[2][i] * 1000).toFixed(0)},${(run.chainV[2][i] * 1000).toFixed(0)})`).join(' '));
    }
    return out.join('\n');
  }, { f0, f1, st0, st1 });
  console.log(r); if (errs.length) console.log(errs.slice(0, 10).join('\n'));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
