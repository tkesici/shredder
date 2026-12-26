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
    const DEG = Math.PI / 180, MM = 0.001; const HH = [0.009, 0.012, 0.015], IK = [10, 35, 60, 85, -10, -15].map((q) => q * DEG), SH = [0, -6, 6, -12, 12, -20, 20, -30, 30].map((q) => q * DEG), MJ = [0, 60, 85, 105].map((q) => q * DEG);
    const UBS = +window.__UBS || 0.002; const SMIN = [-20, -16, -20, -22].map((q) => q * DEG), SMAX = [22, 16, 20, 20].map((q) => q * DEG);
    const raised = (h) => { const hh = (Math.min(Math.max(h, 0.009), 0.012) - 0.009) / 0.003; const r = Math.min(Math.max(h, 0.012), 0.015) - 0.012; const st = Math.max(0, h - 0.015); return hh + r / MM + st / MM * 10; };
    const origHover = fh.hoverFinger;
    fh.hoverFinger = function (spec, f) {
      if (f === 3) { const o = 12; const finger = this.hand.fingers[f]; const save = Array.from(this.angles.slice(o, o + 4));
        this.reachFor(f, this.toHand(this.tasks[f].goal, this.localGoal)); const wS = this.angles[o]; const wM = Math.max(this.angles[o + 2], 40 * DEG);
        this.angles[o + 1] = -15 * DEG; this.angles[o + 2] = wM; this.angles[o + 3] = Math.min(wM * 0.67, 75 * DEG); this.computeDigit(finger, o); const root = this.idleStringMiss(spec, f);
        const rows = [];
        for (const shift of SH) { const spread = Math.min(Math.max(wS + shift, SMIN[f]), SMAX[f]); for (const curl of MJ) { const middle = curl === 0 ? wM : curl;
          for (let opt = 0; opt < 9; opt++) { this.angles[o] = spread; this.angles[o + 2] = middle; this.angles[o + 3] = Math.min(middle * 0.67, 75 * DEG);
            const hov = opt < 3; let be = 0; const height = hov ? HH[opt] : 0; const kn = hov ? this.knuckleForHeight(spec, f, height, false) : IK[opt - 3]; this.angles[o + 1] = kn; this.computeDigit(finger, o);
            const tip = this.joints[f * 4 + 3]; const rad = finger.tipRadius * this.unit;
            if (hov) { be = Math.max(0, Math.abs(tip.y - spec.neckCenterY) - FG.neckHalfWidth(spec, tip.x) - rad * 0.5) / rad; var short = height - this.tipHeight(spec, f); var fail = short < -0.0015 || short > (opt === 0 ? 0.003 : 0.0015); }
            const c = {}; c.dev = Math.abs(spread - wS) / (10 * DEG) + Math.abs(middle - wM) / (60 * DEG); c.bent = Math.max(0, 5 * DEG - kn) / (5 * DEG); c.be = be;
            c.held = hov ? 0 : 3 + Math.max(0, -this.tipHeight(spec, f)) / UBS; let thr = 0; let skw = 0;
            if (!hov || be > 0) { for (const sh of [0.25, 0.5, 0.75]) { this.angles[o + 1] = kn + (-15 * DEG - kn) * sh; this.angles[o + 2] = middle + (wM - middle) * sh; this.angles[o + 3] = Math.min(this.angles[o + 2] * 0.67, 75 * DEG); this.computeDigit(finger, o); thr = Math.max(thr, this.fleshDepthInNeck(spec, f)); this.poseSkin(finger.skinVertices); skw = Math.max(skw, this.skinDepthInNeck(spec, finger)); }
              this.angles[o + 1] = kn; this.angles[o + 2] = middle; this.angles[o + 3] = Math.min(middle * 0.67, 75 * DEG); this.computeDigit(finger, o); }
            c.way = thr / MM * 30; c.skway = skw / MM * 30; const cl = this.skinClearance(spec, f); const sd = this.skinDepthInNeck(spec, finger); const sm = this.idleStringMiss(spec, f) - root;
            const blocked = Math.max(0, 0.006 - cl, sd, sm); let ov = 0; if (f > 0) ov = Math.max(ov, this.fingerOverlap(f, f - 1));
            c.blk = blocked / MM * 30; c.ov = ov / MM * 10; c.rais = raised(Math.max(Number.isFinite(cl) ? cl : 0, this.tipHeight(spec, f)));
            const tot = c.dev + c.bent + c.be + c.held + c.skway + c.blk + c.ov + c.rais; if (hov) { c.short = +(short*1000).toFixed(1); c.fail = fail ? 1 : 0; }
            rows.push({ tot: +tot.toFixed(2), a: [spread, kn, middle].map((q) => Math.round(q / DEG)), opt, tip: [tip.y, tip.z].map((q) => +(q * 1000).toFixed(1)), parts: Object.fromEntries(Object.entries(c).map(([k, v]) => [k, +v.toFixed(2)])), sd: +(sd * 1000).toFixed(1), cl: +(cl * 1000).toFixed(1) }); } } }
        rows.sort((p, q) => p.tot - q.tot); const valid = rows.filter((r) => !r.parts.fail); out.calls.push({ wS: Math.round(wS / DEG), wM: Math.round(wM / DEG), hw: +(FG.neckHalfWidth(spec, this.joints[f * 4 + 3].x) * 1000).toFixed(1), top: valid.slice(0, 14), trunkLike: rows.filter((r) => r.a[1] <= -10 && r.a[2] <= 60 && r.opt >= 7) });
        this.angles.set(save, o); }
      return origHover.call(this, spec, f);
    };
    fh.memories.clear(); fh.spec = null; fh.prepareNext = () => {}; RV.s.triggerGuitarHit('down', by('Dm').frets); X.steps(60, 1 / 60);
    out.final = Array.from(fh.target.angles.slice(12, 16)).map((q) => Math.round(q / DEG));
    X.fakeClock(false);
    return out;
  });
  console.log(JSON.stringify(res.spec)); console.log('final', JSON.stringify(res.final)); for (const c of res.calls) { console.log('CALL wS', c.wS, 'wM', c.wM, 'hw', c.hw); for (const r of c.top) console.log('  ', JSON.stringify(r)); console.log('  trunk-like (knuckle -15):'); for (const r of c.trunkLike) console.log('  ', JSON.stringify(r)); }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 4).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
