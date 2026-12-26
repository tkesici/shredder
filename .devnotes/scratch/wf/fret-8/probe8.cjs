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
  await page.evaluate((p) => { window.__PAIRS = p; }, process.env.PAIRS);
  const res = await page.evaluate(async () => {
    if (!window.RV.s) await window.RV.init(); else { cancelAnimationFrame(window.RV.s.animFrameId); window.RV.s.running = false; }
    const RV = window.RV, X = window.X, FG = RV.FG; X.instrument(); X.fakeClock(true); X.steps(3); X.drain('lead', 8000);
    const ctx = RV.ctx('lead'); const spec = ctx.spec; const F = RV.field(ctx);
    const model = (x, y, z) => { const half = FG.neckHalfWidth(spec, x); const ac = Math.abs(y - spec.neckCenterY); if (ac >= half) return 0; const top = FG.fretboardZ(spec, x, y); if (z >= top) return 0; const back = FG.neckBackZ(spec, x, y); if (z <= back) return 0; return Math.min(top - z, z - back, half - ac); };
    const out = { spec: { nutX: spec.nutX, endX: spec.fretboardEndX, cy: spec.neckCenterY, hwN: spec.neckHalfWidthNut, hw12: spec.neckHalfWidth12 } };
    const fh = ctx.fh; const chords = RV.chordList(); const by = (n) => chords.find((c) => c.name === n); out.rows = []; const base = X.frameState;
    const pairs = JSON.parse(window.__PAIRS);
    for (const [a, b, d] of pairs) { const tr = []; X.frameState = function (kind) { const st = base(kind); tr.push([st.prog, st.low[d], st.through[d][0], st.through[d][1]]); return st; };
      const r = X.change('lead', by(a).frets, by(b).frets, 1 / 60); X.frameState = base;
      const rows = []; for (const [p, low, thr, c] of tr) { if (p >= 1 || p <= 0) continue; fh.poseForChange(d, fh.target, fh.detours[d], p); const cl = fh.skinClearance(ctx.spec, d); rows.push([+p.toFixed(2), low == null ? null : +(low * 1000).toFixed(1), +(thr * 1000).toFixed(1), c, +(cl * 1000).toFixed(1)]); }
      const dets = []; for (let det = 0; det < 10; det++) { let mn = Infinity; for (const p of [0.15, 0.3, 0.5, 0.7, 0.85]) { fh.poseForChange(d, fh.target, det, p); mn = Math.min(mn, fh.skinClearance(ctx.spec, d)); } dets.push(+(mn * 1000).toFixed(1)); }
      out.rows.push({ dets, wrist: [fh.from.wrist.toArray().map((q) => +q.toFixed(3)), fh.target.wrist.toArray().map((q) => +q.toFixed(3))], drop: fh.handDrop, ch: a + '>' + b, d, det: r.detours[d], thr: +(r.fingers[d].through * 1000).toFixed(1), rows }); }
    X.fakeClock(false);
    return out;
  });
  console.log(JSON.stringify(res.spec)); for (const r of res.rows) { console.log(r.ch, 'd' + r.d, 'det', r.det, 'through', r.thr, 'minClear per detour', JSON.stringify(r.dets), 'wrist', JSON.stringify(r.wrist), 'drop', r.drop); for (const x of r.rows) console.log('    prog', x[0], 'meshLow', x[1], 'thr', x[2], 'c' + x[3], 'solverClear', x[4]); }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 4).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
