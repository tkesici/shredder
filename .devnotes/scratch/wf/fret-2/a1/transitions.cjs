// Chord changes while idle / walking / running / rock-jumping, at several frame rates (renderer-free harness).
// Reports: how long each change takes, largest per-frame jump of any finger joint and of the hand on the guitar,
// whether the hand stays where the solver put it, wrist angles while moving, fingertip lift during a change.
const { openHarness } = require('./h.cjs');
(async () => {
  const charId = process.argv[3] || 'alex', guitarId = process.argv[4] || 'strat';
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181, { chars: [charId] });
  for (const s of ['geo_page.js', 'fh_lib.js', 'measure_page.js']) await page.addScriptTag({ path: __dirname + '/' + s });
  const out = await page.evaluate(({ charId, guitarId }) => {
    const H = window.H, M = window.M, FG = H.FG, T = H.THREE; const ctx = M.make(charId, guitarId); const s = ctx.spec; const fh = M.fh(ctx); const gc = ctx.gc; const D = 180 / Math.PI;
    const all = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const C = (n) => all.find((c) => c.name === n).frets;
    const seq = ['E', 'A', 'D', 'G', 'C', 'F', 'F5', 'G5', 'E5 (High)', 'G5 (High)', 'E5', 'B7', 'Am', 'Dm', 'Em'];
    for (const n of seq) { gc.triggerStrum('down', C(n)); M.step(ctx, 2); } // solve everything first
    const res = [];
    for (const [mode, speed, sprint] of [['idle', 0, false], ['walk', 0.5, false], ['run', 1, true], ['jump', 0, false]]) for (const fps of [30, 60, 144]) {
      const dt = 1 / fps; const r = { mode, fps, changeMs: [], maxJointStepDeg: 0, maxHandStepMm: 0, maxWristErrMm: 0, maxReach: 0, wristFlex: [1e9, -1e9], wristDev: [1e9, -1e9], maxDepthMm: 0, worstChange: '', maxPadErrMm: 0, maxGapMm: -1e9, minGapMm: 1e9, minLiftMm: 1e9, lifts: [] };
      let prevAngles = null, prevWrist = null;
      for (let k = 0; k < seq.length; k++) {
        const frets = C(seq[k]); if (mode === 'jump' && k % 3 === 0) gc.triggerRockJump(frets); else gc.triggerStrum('down', frets);
        let changeFrames = 0, done = false; const settleFrames = Math.round(0.45 * fps); let lift = -1e9;
        for (let i = 0; i < settleFrames; i++) {
          gc.update(dt, speed, sprint, 0, 0.3);
          if (!done) { changeFrames++; if (fh.changeProgress >= 1) done = true; }
          const a = Array.from(fh.current.angles); const w = fh.current.wrist.clone();
          if (prevAngles) { for (let j = 0; j < a.length; j++) r.maxJointStepDeg = Math.max(r.maxJointStepDeg, Math.abs(a[j] - prevAngles[j]) * D * (60 / fps)); r.maxHandStepMm = Math.max(r.maxHandStepMm, w.distanceTo(prevWrist) * 1000 * (60 / fps)); }
          prevAngles = a; prevWrist = w;
          gc.root.updateMatrixWorld(true);
          const err = new T.Vector3().copy(fh.current.wrist).applyMatrix4(gc.guitarMount.matrixWorld).distanceTo(fh.arm.hand.getWorldPosition(new T.Vector3())); r.maxWristErrMm = Math.max(r.maxWristErrMm, err * 1000);
          M.skin(ctx); const wr = M.wrist(ctx); r.maxReach = Math.max(r.maxReach, wr.reachShare); r.wristFlex = [Math.min(r.wristFlex[0], wr.flex * D), Math.max(r.wristFlex[1], wr.flex * D)]; r.wristDev = [Math.min(r.wristDev[0], wr.deviation * D), Math.max(r.wristDev[1], wr.deviation * D)];
          // deepest any finger skin is inside the neck (solver's prism, which matches the mesh) while a change is under way
          if (!done) { let deep = 0; for (const sk of ctx.skin) for (let q = 0; q < sk.verts.length; q++) { const d = -window.Q.prismDistance(s, sk.pos[q * 3], sk.pos[q * 3 + 1], sk.pos[q * 3 + 2]); if (d > deep) deep = d; } if (deep * 1000 > r.maxDepthMm) { r.maxDepthMm = deep * 1000; r.worstChange = (k ? seq[k - 1] : '-') + '>' + seq[k]; } }
          // mid-change: how high the moving fingertips are above the strings
          if (!done && fh.changeProgress > 0.35 && fh.changeProgress < 0.65) { for (let f = 0; f < 4; f++) { const pc = M.padContact(ctx, f); if (pc && Math.abs(pc[1] - s.neckCenterY) < FG.neckHalfWidth(s, pc[0])) lift = Math.max(lift, -1e9), r.lifts.push(+( (pc[2] - FG.stringPlaneZ(s, pc[0])) * 1000).toFixed(1)); } }
        }
        r.changeMs.push(Math.round(changeFrames * dt * 1000));
        // settled: pads on their strings?
        const fingering = H.FH.fingeringOn(s, frets); for (const pl of fingering.placements) { if (pl.barreToString !== pl.string) continue; const f = pl.finger - 1; const pc = M.padContact(ctx, f); const course = FG.courseOfString(s, pl.string); const wireN = FG.fretWireX(s, pl.fret), wireP = FG.fretWireX(s, pl.fret - 1);
          const across = Math.abs(pc[1] - FG.courseY(s, course, pc[0])); const inSpace = pc[0] > wireN && pc[0] < wireP; const gap = pc[2] - FG.frettedStringTopZ(s, course, pc[0]);
          r.maxPadErrMm = Math.max(r.maxPadErrMm, across * 1000, inSpace ? 0 : 99); r.maxGapMm = Math.max(r.maxGapMm, gap * 1000); r.minGapMm = Math.min(r.minGapMm, gap * 1000); }
      }
      const l = r.lifts; r.lifts = l.length ? { n: l.length, min: Math.min(...l), median: l.sort((a, b) => a - b)[l.length >> 1], max: Math.max(...l) } : null; delete r.minLiftMm;
      for (const k of Object.keys(r)) if (typeof r[k] === 'number') r[k] = +r[k].toFixed(2); r.wristFlex = r.wristFlex.map((v) => Math.round(v)); r.wristDev = r.wristDev.map((v) => Math.round(v)); r.changeMs = `${Math.min(...r.changeMs)}..${Math.max(...r.changeMs)}`;
      res.push(r);
    }
    return res;
  }, { charId, guitarId });
  for (const r of out) console.log(JSON.stringify(r));
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)).slice(0, 4));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
