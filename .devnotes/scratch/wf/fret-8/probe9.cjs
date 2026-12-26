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
    const fh = ctx.fh; const chords = RV.chordList(); const by = (n) => chords.find((c) => c.name === n); out.calls = [];
    const DEG = Math.PI / 180, MM = 0.001; const SMIN = [-20, -16, -20, -22].map((q) => q * DEG);
    const origHover = fh.hoverFinger; out.calls = [];
    fh.hoverFinger = function (spec, f) {
      if (f === 3) { const o = 12; const finger = this.hand.fingers[f]; const save = Array.from(this.angles.slice(o, o + 4));
        this.reachFor(f, this.toHand(this.tasks[f].goal, this.localGoal)); const wS = this.angles[o]; const wM = Math.max(this.angles[o + 2], 40 * DEG);
        const set = (s, k, m) => { this.angles[o] = s; this.angles[o + 1] = k; this.angles[o + 2] = m; this.angles[o + 3] = Math.min(m * 0.67, 75 * DEG); this.computeDigit(finger, o); this.poseSkin(finger.skinVertices); };
        const meas = (s, k, m) => { set(s, k, m); const sd = this.skinDepthInNeck(spec, finger); const cl = this.skinClearance(spec, f); const ov = this.fingerOverlap(3, 2); const tipH = this.tipHeight(spec, f);
          let thr = 0; for (const sh of [0.25, 0.5, 0.75]) { set(s, k + (-15 * DEG - k) * sh, m + (wM - m) * sh); thr = Math.max(thr, this.skinDepthInNeck(spec, finger)); }
          return { a: [s, k, m].map((q) => Math.round(q / DEG)), sd: +(sd / MM).toFixed(1), thr: +(thr / MM).toFixed(1), ov: +(ov / MM).toFixed(1), cl: Number.isFinite(cl) ? +(cl / MM).toFixed(1) : null, tipH: +(tipH / MM).toFixed(1) }; };
        const rows = [];
        for (let s = SMIN[f]; s <= wS + 30 * DEG; s += 3 * DEG) for (let k = -15 * DEG; k <= 90 * DEG; k += 5 * DEG) for (let m = 20 * DEG; m <= 106 * DEG; m += 5 * DEG) rows.push(meas(s, k, m));
        const good = rows.filter((r) => r.sd <= 0.3 && r.thr <= 0.5 && r.ov <= 1 && (r.cl === null || r.cl >= 0));
        good.sort((p, q) => Math.abs(p.a[0] - wS / DEG) / 10 + Math.abs(p.a[2] - wM / DEG) / 60 + Math.max(0, 5 - p.a[1]) / 5 - (Math.abs(q.a[0] - wS / DEG) / 10 + Math.abs(q.a[2] - wM / DEG) / 60 + Math.max(0, 5 - q.a[1]) / 5));
        const pareto = rows.filter((r) => r.sd <= 0.3 && (r.cl === null || r.cl >= 0)).sort((p, q) => Math.max(p.thr, p.ov) - Math.max(q.thr, q.ov)).slice(0, 12);
        out.calls.push({ wS: Math.round(wS / DEG), wM: Math.round(wM / DEG), n: rows.length, good: good.slice(0, 15), nGood: good.length, pareto });
        this.angles.set(save, o); this.computeDigit(finger, o); }
      return origHover.call(this, spec, f);
    };
    fh.memories.clear(); fh.spec = null; fh.prepareNext = () => {}; RV.s.triggerGuitarHit('down', by('Dm').frets); X.steps(60, 1 / 60);
    const fa = Array.from(fh.target.angles.slice(12, 16)); out.final = fa.map((q) => Math.round(q / DEG));
    X.fakeClock(false);
    return out;
  });
  console.log('final', JSON.stringify(res.final)); for (const c of res.calls) { console.log('CALL wS', c.wS, 'wM', c.wM, 'n', c.n, 'nGood', c.nGood); for (const r of c.good) console.log('  good', JSON.stringify(r)); for (const r of c.pareto) console.log('  par', JSON.stringify(r)); }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 4).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
