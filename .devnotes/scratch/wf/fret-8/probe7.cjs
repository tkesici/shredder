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
    const fh = ctx.fh; const orig = fh.detourFor.bind(fh); out.dt = [];
    const ss = (t) => t * t * (3 - 2 * t); const cl = (t) => Math.min(1, Math.max(0, t));
    const FD = [[-4.5, 2.7], [-9, 5.4], [-15, 9], [-22, 13], [-30, 18], [-25, -25], [-40, -45], [10, 35], [25, 55], [-10, 70]].map((a) => a.map((q) => q * Math.PI / 180));
    const TIM = [[0, 1], [0, 0.6], [0.4, 1], [0, 0.4], [0.6, 1], [0.2, 0.8]];
    fh.detourFor = (sp, d, to) => { const r = orig(sp, d, to); if (d !== 3) return r; const row = { r, det: [] }; const from = fh.from; const o = d * 4;
      for (const [ta, tb] of TIM) { const line = []; for (let det = -1; det < 10; det++) { let mx = 0; for (let p = 0.05; p < 0.99; p += 0.05) {
        const e = ss(p), sw = Math.sin(Math.PI * p); fh.wrist.lerpVectors(from.wrist, to.wrist, e); fh.wrist.y -= fh.handDrop * sw; fh.rotation.slerpQuaternions(from.rotation, to.rotation, e);
        const q = (p - ta) / (tb - ta); const ed = ss(cl(q)); const swd = (q > 0 && q < 1) ? Math.sin(Math.PI * q) : 0;
        for (let k = 0; k < 4; k++) fh.angles[o + k] = from.angles[o + k] + (to.angles[o + k] - from.angles[o + k]) * ed;
        if (det >= 0) { fh.angles[o + 1] = Math.min(Math.max(fh.angles[o + 1] + FD[det][0] * swd, -15 * Math.PI / 180), 90 * Math.PI / 180); fh.angles[o + 2] = Math.min(Math.max(fh.angles[o + 2] + FD[det][1] * swd, 0), 110 * Math.PI / 180); }
        fh.frameHand(); fh.computeDigit(fh.hand.fingers[d], o); fh.skinClearance(sp, d); mx = Math.max(mx, fh.skinDepthInNeck(sp, fh.hand.fingers[d])); } line.push((mx * 1000).toFixed(1)); }
        row.det.push(`t${ta}-${tb}: ` + line.join(' ')); }
      out.dt.push(row); return r; };
    const chords = RV.chordList(); const by = (n) => chords.find((c) => c.name === n);
    out.changes = [];
    const base = X.frameState;
    for (const [a, b] of [['Dm', 'C'], ['C', 'Dm'], ['Dm', 'Em']]) {
      const tr = [];
      X.frameState = function (kind) { const st = base(kind); const H = RV.pose(RV.ctx(kind)); const P = H.pos; let mesh = 0, mod = 0, at = null;
        for (let v = 0; v < H.count; v++) { const part = H.part[v]; if (part < 9 || part >= 12) continue; const dm = F.depth(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); const dd = model(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); if (dm > mesh) { mesh = dm; at = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]].map((q) => +q.toFixed(4)); } mod = Math.max(mod, dd); }
        tr.push([+st.prog.toFixed(2), +(mesh * 1000).toFixed(1), +(mod * 1000).toFixed(1), at, st.angles.slice(12, 16).map((q) => Math.round(q * 57.3))]); return st; };
      const r = X.change('lead', by(a).frets, by(b).frets, 1 / 60);
      out.changes.push({ ch: a + '>' + b, detours: r.detours, tr });
    }
    X.frameState = base; X.fakeClock(false);
    return out;
  });
  console.log(JSON.stringify(res.spec)); 
  for (const c of res.changes) { console.log(c.ch, JSON.stringify(c.detours)); for (const t of c.tr) console.log('  ', JSON.stringify(t)); }
  for (const r of res.dt) { console.log('detourFor d3 ->', r.r); r.det.forEach((x, i) => console.log('   det', i, x)); }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 4).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
