// Real neck mesh vs the solver's neck model beside the board, and per-frame depth of the little finger in maya/strat Dm changes.
// usage: node probe1.cjs PORT char guitar
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const G = '/tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/t';
(async () => {
  const port = +process.argv[2], char = process.argv[3] || 'maya', guitar = process.argv[4] || 'strat';
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char, guitar: 'strat', cam: 2, settleMs: 1000 });
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden') && !document.querySelector('.is-loading'), null, { timeout: 240000 });
  await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`)?.click(), char);
  await page.waitForFunction((c) => window.__shredder.assets.allCharacters.has(c) && !document.querySelector('.is-loading'), char, { timeout: 240000 }); await page.waitForTimeout(1000);
  await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), guitar);
  await page.waitForFunction((g) => { const sh = window.__shredder; return sh.assets.allGuitars.has(g) && sh.stageScene.guitarist.guitarSpec === sh.assets.allGuitars.get(g).spec && !document.querySelector('.is-loading'); }, guitar, { timeout: 240000 });
  await page.evaluate(() => document.querySelector('[data-cam="2"]').click()); await page.waitForTimeout(1000);
  for (const f of ['/rv_page.js', '/compat.js', '/s2/rv3_page.js', '/s2/rv4_page.js']) await page.addScriptTag({ path: G + f });
  const res = await page.evaluate(async () => {
    if (!window.RV.s) await window.RV.init(); else { cancelAnimationFrame(window.RV.s.animFrameId); window.RV.s.running = false; }
    const RV = window.RV, X = window.X, FG = RV.FG; X.instrument(); X.fakeClock(true); X.steps(3); X.drain('lead', 8000);
    const ctx = RV.ctx('lead'); const spec = ctx.spec; const F = RV.field(ctx);
    const model = (x, y, z) => { const half = FG.neckHalfWidth(spec, x); const ac = Math.abs(y - spec.neckCenterY); if (ac >= half) return 0; const top = FG.fretboardZ(spec, x, y); if (z >= top) return 0; const back = FG.neckBackZ(spec, x, y); if (z <= back) return 0; return Math.min(top - z, z - back, half - ac); };
    const out = { spec: { nutX: spec.nutX, endX: spec.fretboardEndX, cy: spec.neckCenterY, hwN: spec.neckHalfWidthNut, hw12: spec.neckHalfWidth12 } };
    const fh = ctx.fh; const chords = RV.chordList(); const by = (n) => chords.find((c) => c.name === n); out.w = [];
    for (const name of ['Dm', 'C']) {
      RV.s.triggerGuitarHit('down', by(name).frets); X.steps(40, 1 / 60); const t = fh.target; const D = 180 / Math.PI;
      fh.wrist.copy(t.wrist); fh.rotation.copy(t.rotation); fh.angles.set(t.angles); fh.frameHand(); const o = 12, f = 3; const finger = fh.hand.fingers[f];
      const a0 = Array.from(t.angles.slice(12, 16)); const wm = Math.max(a0[2], 40 / D);
      const row = { name, pose: a0.map((q) => Math.round(q * D)), unit: fh.unit, tipR: finger.tipRadius * fh.unit, radii: finger.radii.map((r) => r * fh.unit), way: [] };
      for (const share of [0, 0.25, 0.5, 0.75, 1]) { fh.angles[o + 1] = a0[1] + (-15 / D - a0[1]) * share; fh.angles[o + 2] = a0[2] + (wm - a0[2]) * share; fh.angles[o + 3] = Math.min(fh.angles[o + 2] * 0.67, 75 / D);
        fh.computeDigit(finger, o); const fl = fh.fleshDepthInNeck(ctx.spec, f); fh.poseSkin(finger.skinVertices); const sk = fh.skinDepthInNeck(ctx.spec, finger); const tip = fh.joints[f * 4 + 3];
        row.way.push([share, +(fl * 1000).toFixed(1), +(sk * 1000).toFixed(1), [tip.x, tip.y, tip.z].map((q) => +q.toFixed(4))]); }
      out.w.push(row);
    }
    X.fakeClock(false);
    return out;
  });
  console.log(JSON.stringify(res.spec)); for (const r of res.w) console.log(JSON.stringify(r));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 4).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
