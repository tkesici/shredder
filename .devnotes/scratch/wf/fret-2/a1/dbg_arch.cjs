// Potential of a per-finger "arch" freedom (ratio of end joint to middle joint) against finger overlap.
// node dbg_arch.cjs PORT char guitar chord
const { openHarness } = require('./h.cjs');
(async () => {
  const charId = process.argv[3], guitarId = process.argv[4], name = process.argv[5];
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5183, { chars: [charId] });
  for (const s of ['geo_page.js', 'fh_lib.js', 'measure_page.js']) await page.addScriptTag({ path: __dirname + '/' + s });
  const out = await page.evaluate(({ name, charId, guitarId }) => {
    const H = window.H, M = window.M; const ctx = M.make(charId, guitarId); const spec = ctx.spec; const fh = M.fh(ctx); const DEG = Math.PI / 180; const mm = (v) => +(v * 1000).toFixed(1);
    const ch = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power].find((c) => c.name === name);
    ctx.gc.triggerStrum('down', ch.frets); M.step(ctx, 1);
    const pl = fh.placements.get(M.fingering(ctx));
    fh.wrist.copy(pl.wrist); fh.rotation.copy(pl.rotation); fh.angles.set(pl.angles); fh.inverse.copy(fh.rotation).invert();
    const busy = [0, 1, 2, 3].filter((f) => fh.tasks[f].kind === 1);
    for (let d = 0; d < 4; d++) fh.computeDigit(fh.hand.fingers[d], d * 4);
    const tips = busy.map((f) => fh.joints[f * 4 + 3].clone());
    const base = [[0, 1], [1, 2], [2, 3]].map(([a, b]) => mm(fh.fingerOverlap(a, b)));
    // angles of finger f that keep its tip sphere where it is, with the end joint at `ratio` times the middle joint
    const solveFor = (f, ratio, tip) => {
      const finger = fh.hand.fingers[f]; const o = f * 4; const [L1, L2] = finger.chain.lengths; const tc = finger.tipCentre;
      const local = tip.clone().sub(fh.wrist).applyQuaternion(fh.inverse).divideScalar(fh.unit).sub(finger.base);
      const spread = fh.angles[o]; fh.digitFrame(finger, spread); const ahead = local.dot(fh.digitForward), palm = local.dot(finger.palmward); const D = Math.hypot(ahead, palm);
      const at = (m) => { const e = Math.min(m * ratio, 75 * DEG); const t = m + e; const a = L1 + L2 * Math.cos(m) + tc.x * Math.cos(t) - tc.y * Math.sin(t); const p = L2 * Math.sin(m) + tc.x * Math.sin(t) + tc.y * Math.cos(t); return [Math.hypot(a, p), Math.atan2(p, a), e]; };
      let lo = 0, hi = 110 * DEG; for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (at(mid)[0] > D) lo = mid; else hi = mid; }
      const m = (lo + hi) / 2; const [d, bearing, e] = at(m); const k = Math.atan2(palm, ahead) - bearing;
      return { ok: Math.abs(d - D) < 1e-5 && k >= -15 * DEG && k <= 90 * DEG, angles: [spread, k, m, e] };
    };
    const ratios = [0.2, 0.4, 0.67, 0.9, 1.2, 1.6];
    const set = (f, a) => { const o = f * 4; fh.angles[o] = a[0]; fh.angles[o + 1] = a[1]; fh.angles[o + 2] = a[2]; fh.angles[o + 3] = a[3]; fh.computeDigit(fh.hand.fingers[f], o); };
    // all combinations for the busy fingers
    const sols = busy.map((f, i) => ratios.map((r) => solveFor(f, r, tips[i])));
    let best = null; const combos = [];
    const rec = (i, pick) => { if (i === busy.length) { busy.forEach((f, j) => set(f, sols[j][pick[j]].angles)); let worst = -Infinity; for (let j = 0; j + 1 < busy.length; j++) if (busy[j + 1] === busy[j] + 1) worst = Math.max(worst, fh.fingerOverlap(busy[j], busy[j + 1])); const lean = busy.map((f) => { fh.computeDigit(fh.hand.fingers[f], f * 4); return +(fh.tipLean(f) / DEG).toFixed(0); }); const c = { pick: pick.map((p) => ratios[p]), worst: mm(worst), lean }; combos.push(c); if (!best || worst < best.w) best = { w: worst, c }; return; }
      for (let p = 0; p < ratios.length; p++) { if (!sols[i][p].ok) continue; rec(i + 1, pick.concat(p)); } };
    rec(0, []);
    combos.sort((a, b) => a.worst - b.worst);
    return { busy, base, feasible: sols.map((s) => s.map((x) => (x.ok ? 1 : 0)).join('')), angles067: sols.map((s) => s[2].angles.map((a) => +(a / DEG).toFixed(0))), best: combos.slice(0, 6), same: combos.find((c) => c.pick.every((p) => p === 0.67)) };
  }, { name, charId, guitarId });
  console.log(JSON.stringify(out));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
