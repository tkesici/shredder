// Cost table of an idle finger's options (replays hoverFinger's loop with the hand's own methods).
// usage: node dbg_idle.cjs PORT char guitar chord finger(1-4)
const { openHarness } = require('./h.cjs');
(async () => {
  const [port, ch, g, chord, fn] = [+process.argv[2], process.argv[3], process.argv[4], process.argv[5], +process.argv[6]];
  const { browser, page } = await openHarness(port, { chars: [ch] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(({ ch, g, chord, fn }) => {
    const H = window.H, M = window.M; const ctx = M.make(ch, g); const c = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power].find((x) => x.name === chord);
    M.step(ctx, 2); const fh = M.fh(ctx); const spec = ctx.spec; const stance = M.stance(ctx); const fingering = H.FH.fingeringOn(spec, c.frets);
    fh.solve(stance, fingering, 3); const f = fn - 1; const finger = fh.hand.fingers[f]; const o = f * 4; const DEG = Math.PI / 180;
    const final = [...fh.angles.slice(o, o + 4)].map((a) => Math.round(a / DEG));
    fh.reachFor(f, fh.toHand(fh.tasks[f].goal, fh.localGoal)); const ws = fh.angles[o]; const wm = Math.max(fh.angles[o + 2], 40 * DEG); const rows = [];
    const HOVER = [0.009, 0.012, 0.015], KN = [35, 60, 85, 10, -10];
    for (const shift of [0, -6, 6, -12, 12]) { const spread = Math.max(-22 * DEG, Math.min(22 * DEG, ws + shift * DEG));
      for (const curl of [0, 60, 85, 105]) { const middle = curl === 0 ? wm : curl * DEG; fh.angles[o] = spread; fh.angles[o + 2] = middle; fh.angles[o + 3] = Math.min(middle * 0.67, 75 * DEG);
        for (let op = 0; op < 8; op++) { const hov = op < 3; const kn = hov ? fh.knuckleForHeight(spec, f, HOVER[op], false) : KN[op - 3] * DEG; fh.angles[o + 1] = kn; fh.computeDigit(finger, o);
          const clr = fh.skinClearance(spec, f); const depth = fh.skinDepthInNeck(spec, finger); const smiss = fh.idleStringMiss(spec, f); const blocked = Math.max(0, 0.006 - clr, depth, smiss);
          let ov = 0; if (f > 0) ov = Math.max(ov, fh.fingerOverlap(f, f - 1) - 0.0015); if (f + 1 < 4 && fh.tasks[f + 1].kind !== 0) ov = Math.max(ov, fh.fingerOverlap(f, f + 1) - 0.0015);
          const tipH = fh.tipHeight(spec, f); const height = Math.max(Number.isFinite(clr) ? clr : 0, tipH);
          const base = Math.abs(spread - ws) / (10 * DEG) + Math.abs(middle - wm) / (60 * DEG) + (hov ? 0 : 3);
          const raised = (Math.max(0, Math.min(height, 0.012) - 0.009) / 0.003) * 1 + Math.max(0, Math.min(height, 0.015) - 0.012) * 1000 + Math.max(0, height - 0.015) * 10000;
          rows.push({ cost: base + blocked * 30000 + ov * 10000 + raised, shift, curl, op: hov ? 'h' + HOVER[op] * 1000 : 'k' + KN[op - 3], kn: Math.round(kn / DEG), clr: +(clr * 1000).toFixed(1), depth: +(depth * 1000).toFixed(1), smiss: +(smiss * 1000).toFixed(1), ov: +(ov * 1000).toFixed(1), tipH: +(tipH * 1000).toFixed(1), base: +base.toFixed(2) }); } } }
    rows.sort((a, b) => a.cost - b.cost);
    return { final, waiting: [Math.round(ws / DEG), Math.round(wm / DEG)], task: { fret: fh.tasks[f].fret, course: fh.tasks[f].course }, best: rows.slice(0, 8), hoverBest: rows.filter((r) => r.clr !== null && Number.isFinite(r.clr)).slice(0, 6) };
  }, { ch, g, chord, fn });
  console.log('final', out.final, 'waiting', out.waiting, 'task', JSON.stringify(out.task)); for (const r of out.best) console.log(' ', JSON.stringify(r)); console.log(' best hovering:'); for (const r of out.hoverBest) console.log(' ', JSON.stringify(r));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
