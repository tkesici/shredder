const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181, { echo: true, chars: [process.argv[4] || 'alex'] });
  await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const names = (process.argv[3] || 'A').split(',');
  const out = await page.evaluate(({ names, charId, guitarId }) => {
    const H = window.H, M = window.M, T = H.THREE; const ctx = M.make(charId, guitarId); const s = ctx.spec; const fh = M.fh(ctx); const lines = [];
    for (const name of names) {
      const ch = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power].find((c) => c.name === name);
      let seedCosts = null; const origFind = fh.findGrip.bind(fh); fh.findGrip = (spec) => { origFind(spec); seedCosts = Array.from(fh.finalistCosts).map((v) => +v.toFixed(1)); const c = fh.evaluate(spec); fh.dbg = { cost: c, res: Array.from(fh.residuals.slice(0, fh.residualCount)).map((v) => +v.toFixed(1)), angles: Array.from(fh.angles).map(M.deg), wrist: fh.wrist.toArray().map(M.mm), kn: [0, 4, 8, 12].map((i) => fh.joints[i].toArray().map(M.mm)), F: fh.arm.handFingerAxis.clone().applyQuaternion(fh.rotation).toArray().map((x) => +x.toFixed(2)), P: fh.arm.handPalmAxis.clone().applyQuaternion(fh.rotation).toArray().map((x) => +x.toFixed(2)) }; };
      ctx.gc.triggerStrum('down', ch.frets); M.step(ctx, 1); fh.findGrip = origFind;
      const d = fh.dbg; const r = d.res.slice(); const take = (n) => r.splice(0, n); const kinds = fh.tasks.slice(0, 4).map((t) => t.kind);
      const parts = []; for (let f = 0; f < 4; f++) { if (kinds[f] === 1) parts.push(`${'IMRL'[f]}[reach,spr,knu | mid,knu,spr,lean,strings] ${JSON.stringify(take(8))}`); else if (kinds[f] === 2) parts.push(`${'IMRL'[f]} barre[len,spr,knu,z,x] ${JSON.stringify(take(5))}`); }
      let nOver = 0; for (let f = 0; f < 3; f++) if (kinds[f] && kinds[f + 1]) nOver++; parts.push('overlap ' + JSON.stringify(take(nOver)));
      for (let f = 0; f < 4; f++) parts.push(`${'IMRL'[f]} [knuckleNeck, edge, phal1, phal2${f === 0 || f === 3 ? ', palm' : ''}] ${JSON.stringify(take(f === 0 || f === 3 ? 5 : 4))}`);
      parts.push('thumb[reach,spr,base,j2,j3] ' + JSON.stringify(take(5)) + ' wrist[pref,lim,dev,devlim] ' + JSON.stringify(take(4)) + ' arm ' + JSON.stringify(take(1)) + ' home ' + JSON.stringify(take(1)) + ' rest ' + JSON.stringify(r));
      lines.push(`== ${name} cost ${d.cost.toFixed(1)} seeds ${JSON.stringify(seedCosts)} F ${JSON.stringify(d.F)} P ${JSON.stringify(d.P)} wrist ${JSON.stringify(d.wrist)}\n  knuckles ${JSON.stringify(d.kn)}\n  angles ${JSON.stringify(d.angles)}\n  ` + parts.join('\n  '));
    }
    return lines.join('\n');
  }, { names, charId: process.argv[4] || 'alex', guitarId: process.argv[5] || 'strat' });
  console.log(out);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
