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
    out.width = [];
    for (const x of [0.30, 0.26, 0.24, 0.22, 0.20]) {
      const top = FG.fretboardZ(spec, x, spec.neckCenterY); const row = { x, hw: +FG.neckHalfWidth(spec, x).toFixed(4), top: +top.toFixed(4), back: +FG.neckBackZ(spec, x, spec.neckCenterY).toFixed(4), mesh: [] };
      for (const dz of [0.001, 0.003, 0.006, 0.009, 0.012]) { const z = top - dz; let yT = null, yB = null;
        for (let y = spec.neckCenterY; y > spec.neckCenterY - 0.04; y -= 0.0002) if (F.depth(x, y, z) > 0) yT = y; 
        for (let y = spec.neckCenterY; y < spec.neckCenterY + 0.04; y += 0.0002) if (F.depth(x, y, z) > 0) yB = y;
        row.mesh.push([dz * 1000, yT == null ? null : +((spec.neckCenterY - yT) * 1000).toFixed(1), yB == null ? null : +((yB - spec.neckCenterY) * 1000).toFixed(1), +(model(x, spec.neckCenterY - FG.neckHalfWidth(spec, x) + 0.0005, z) * 1000).toFixed(2)]); }
      out.width.push(row);
    }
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
  console.log(JSON.stringify(res.spec)); for (const r of res.width) console.log(JSON.stringify(r));
  for (const c of res.changes) { console.log(c.ch, JSON.stringify(c.detours)); for (const t of c.tr) console.log('  ', JSON.stringify(t)); }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 4).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
