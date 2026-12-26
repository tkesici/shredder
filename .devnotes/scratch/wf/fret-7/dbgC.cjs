// Which finger goes into the guitar in maya/strat changes with Dm, and what a gentle detour would do instead.
// usage: node dbgC.cjs PORT char guitar cam
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const G = '/tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/t';
(async () => {
  const port = +process.argv[2], char = process.argv[3] || 'maya', guitar = process.argv[4] || 'strat', cam = +(process.argv[5] || 2);
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char, guitar: 'strat', cam: 2, settleMs: 1000 });
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden') && !document.querySelector('.is-loading'), null, { timeout: 240000 });
  await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`).click(), char);
  await page.waitForFunction((c) => window.__shredder.assets.allCharacters.has(c) && !document.querySelector('.is-loading'), char, { timeout: 240000 }); await page.waitForTimeout(1500);
  await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), guitar);
  await page.waitForFunction((g) => { const sh = window.__shredder; return sh.assets.allGuitars.has(g) && sh.stageScene.guitarist.guitarSpec === sh.assets.allGuitars.get(g).spec && !document.querySelector('.is-loading'); }, guitar, { timeout: 240000 });
  await page.evaluate((c) => document.querySelector(`[data-cam="${c}"]`).click(), cam); await page.waitForTimeout(1500);
  const headY = await page.evaluate(() => { const sh = window.__shredder; let hy = 0; sh.stageScene.guitarist.model.traverse((o) => { if (o.name === 'Head') hy = o.getWorldPosition(new sh.THREE.Vector3()).y; }); return hy.toFixed(3); }); console.log('headY', headY);
  for (const f of ['/rv_page.js', '/compat.js', '/s2/rv3_page.js', '/s2/rv4_page.js']) await page.addScriptTag({ path: G + f });
  const res = await page.evaluate(async () => {
    if (!window.RV.s) await window.RV.init(); else { cancelAnimationFrame(window.RV.s.animFrameId); window.RV.s.running = false; }
    const RV = window.RV, X = window.X; X.instrument(); X.fakeClock(true); X.steps(3); X.drain('lead', 8000);
    const ctx = RV.ctx('lead'); const fh = ctx.fh;
    const base = X.frameState;
    X.frameState = function (kind) { const st = base(kind); const H = RV.pose(RV.ctx(kind)); const P = H.pos; const F = RV.field(RV.ctx(kind)); st.penD = [0, 0, 0, 0]; st.penAt = [null, null, null, null];
      for (let v = 0; v < H.count; v++) { const part = H.part[v]; if (part >= 12) continue; const dep = F.depth(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); const f = Math.floor(part / 3); if (dep > st.penD[f]) { st.penD[f] = dep; st.penAt[f] = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]].map((x) => +x.toFixed(4)); } } window.__pd.push(st); return st; };
    const orig = fh.detourFor.bind(fh); let force = null; fh.detourFor = (spec, d, to) => { const r = orig(spec, d, to); return force !== null && d < 4 && r >= 5 ? force : r; };
    const chords = RV.chordList(); const by = (n) => chords.find((c) => c.name === n);
    const out = [];
    for (const [a, b] of [['Dm', 'C'], ['C', 'Dm'], ['Dm', 'Em'], ['Dm', 'E'], ['Dm', 'F'], ['Dm', 'A']]) {
      for (const fv of [null, 0, 2, 4]) {
        force = fv; window.__pd = []; const r = X.change('lead', by(a).frets, by(b).frets, 1 / 60, { trace: true });
        out.push({ ch: `${a}>${b}`, force: fv, detours: r.detours, pen: +(r.pen.finger * 1000).toFixed(1), ends: +(r.penEnds.finger * 1000).toFixed(1), minMid: r.fingers.map((f) => f.minMid == null ? null : +(f.minMid * 1000).toFixed(1)), lift: r.fingers.map((f) => f.lift == null ? null : +(f.lift * 1000).toFixed(1)), step: r.maxAngleStepDeg, penD: [0, 1, 2, 3].map((f) => { let m = 0, at = null; for (const st of window.__pd.slice(1, -1)) if (st.penD[f] > m) { m = st.penD[f]; at = st.penAt[f]; } return [+(m * 1000).toFixed(1), at]; }), endsD: [window.__pd[0].penD, window.__pd[window.__pd.length - 1].penD].map((a) => a.map((x) => +(x * 1000).toFixed(1))) });
      }
    }
    // per-finger depth along one change, unforced
    force = null; X.frameState = function (kind) { return Object.assign(base(kind), {}); };
    X.fakeClock(false);
    return out;
  });
  for (const r of res) console.log(JSON.stringify(r));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 4).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
