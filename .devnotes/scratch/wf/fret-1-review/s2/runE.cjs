// Rapid/interrupted changes; hand on the neck while walking, running, jumping; placements solved in another stance.
// usage: node runE.cjs PORT char guitar out.json [parts csv: rapid,stance,solvestance]
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs');
const R = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review';
(async () => {
  const port = +process.argv[2]; const char = process.argv[3]; const guitar = process.argv[4]; const outFile = process.argv[5]; const parts = (process.argv[6] || 'rapid,stance,solvestance').split(',');
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char, guitar: 'strat', cam: 2, settleMs: 1000 });
  await page.addScriptTag({ path: R + '/rv_page.js' }); await page.evaluate(() => window.RV.init());
  await page.addScriptTag({ path: R + '/s2/rv3_page.js' }); await page.addScriptTag({ path: R + '/s2/rv4_page.js' });
  const out = { char, guitar };
  await page.evaluate(({ guitar }) => { const RV = window.RV, X = window.X; X.instrument(); X.fakeClock(true); RV.setCam(2); RV.setGuitar(guitar); X.steps(3); X.drain('lead', 4000); }, { guitar });
  if (parts.includes('rapid')) {
    for (const kind of ['lead', 'pov']) {
      const r = await page.evaluate(({ kind }) => {
        const RV = window.RV, X = window.X; RV.setCam(kind === 'pov' ? 1 : 2); X.steps(3); X.drain(kind, 4000); const ctx = RV.ctx(kind); const chords = RV.chordList();
        let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
        const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); const res = {};
        for (const every of [1, 2, 3, 5]) {
          RV.s.triggerGuitarHit('down', chords[0].frets); X.steps(40); let prev = X.frameState(kind); let maxStep = 0, maxPen = 0, maxWristErr = 0, nan = 0, maxMs = 0, through = 0; let last = null; let frames = 0;
          for (let h = 0; h < 40; h++) {
            last = chords[Math.floor(rnd() * 20)]; RV.s.triggerGuitarHit('down', last.frets);
            for (let k = 0; k < every; k++) { maxMs = Math.max(maxMs, X.step()); const st = X.frameState(kind); frames++; for (let d = 0; d < 5; d++) { const s = dist(prev.tip[d], st.tip[d]); if (!Number.isFinite(s)) nan++; else maxStep = Math.max(maxStep, s); } maxPen = Math.max(maxPen, st.pen.finger, st.pen.palm, st.pen.thumb); maxWristErr = Math.max(maxWristErr, st.wristErr); for (let d = 0; d < 4; d++) through = Math.max(through, st.through[d][0]); prev = st; }
          }
          let n = 0; while (ctx.fh.changeProgress < 1 && n < 60) { X.step(); n++; }
          X.steps(2); const target = ctx.fh.placements.get(ctx.fingering()); let endErr = 0; for (let o = 0; o < 20; o++) endErr = Math.max(endErr, Math.abs(ctx.fh.current.angles[o] - target.angles[o]));
          res[every] = { frames, maxTipStepMm: +(maxStep * 1000).toFixed(1), nan, maxPenMm: +(maxPen * 1000).toFixed(1), maxWristErrMm: +(maxWristErr * 1000).toFixed(2), throughMm: +(through * 1000).toFixed(1), maxUpdateMs: +maxMs.toFixed(1), settledIn: n, endAngleErrDeg: +(endErr * 180 / Math.PI).toFixed(3), endWristErrMm: +(ctx.fh.current.wrist.distanceTo(target.wrist) * 1000).toFixed(3), last: last.name };
        }
        // a change interrupted halfway by another
        const A = chords.find((c) => c.name === 'A'), F = chords.find((c) => c.name === 'F'), G5 = chords.find((c) => c.name === 'G5 (High)');
        const inter = [];
        for (const [a, b, c, at] of [[A, F, G5, 3], [G5, A, F, 4], [F, G5, A, 2]]) {
          RV.s.triggerGuitarHit('down', a.frets); X.steps(40); let prev = X.frameState(kind); const steps = [];
          RV.s.triggerGuitarHit('down', b.frets); for (let k = 0; k < at; k++) { X.step(); const st = X.frameState(kind); steps.push(Math.max(...[0, 1, 2, 3, 4].map((d) => dist(prev.tip[d], st.tip[d]))) * 1000); prev = st; }
          RV.s.triggerGuitarHit('down', c.frets); let n = 0; do { X.step(); const st = X.frameState(kind); steps.push(Math.max(...[0, 1, 2, 3, 4].map((d) => dist(prev.tip[d], st.tip[d]))) * 1000); prev = st; n++; } while (ctx.fh.changeProgress < 1 && n < 40);
          inter.push({ seq: `${a.name}>${b.name}@${at}>${c.name}`, tipStepsMm: steps.map((s) => +s.toFixed(1)) });
        }
        res.interrupted = inter; return res;
      }, { kind });
      out['rapid_' + kind] = r; console.log(`rapid ${kind}:`, JSON.stringify(r));
    }
  }
  if (parts.includes('stance')) {
    const r = await page.evaluate(() => {
      const RV = window.RV, X = window.X; RV.setCam(2); X.steps(3); X.drain('lead', 4000); const ctx = RV.ctx('lead'); const chords = RV.chordList(); const res = [];
      const names = ['F', 'E', 'G', 'A', 'C', 'F5', 'G5 (High)', 'E5']; const g = RV.s.guitarist;
      const sample = (n, cb) => { let wErr = 0, reach = 0, across = 0, gap = -Infinity; for (let i = 0; i < n; i++) { if (cb) cb(i); X.step(); const st = X.frameState('lead'); wErr = Math.max(wErr, st.wristErr); const H = RV.hand(ctx.model); const Ginv = ctx.mount.matrixWorld.clone().invert(); const P = (nm) => H.bones[nm].getWorldPosition(new RV.THREE.Vector3()).applyMatrix4(Ginv); const Sh = P('LeftArm'), E = P('LeftForeArm'), W = P('LeftHand'); reach = Math.max(reach, Sh.distanceTo(W) / (Sh.distanceTo(E) + E.distanceTo(W))); } return { wErr: +(wErr * 1000).toFixed(2), reach: +reach.toFixed(3) }; };
      for (const name of names) {
        const c = chords.find((q) => q.name === name); const row = { chord: name };
        RV.s.setMoveInput(0, 0, false); RV.s.triggerGuitarHit('down', c.frets); X.steps(60); row.idle = sample(30);
        RV.s.setMoveInput(1, 0, false); X.steps(40); row.walk = sample(70, (i) => RV.s.setMoveInput(i < 35 ? 1 : -1, 0, false));
        RV.s.setMoveInput(1, 0, true); X.steps(40); row.run = sample(70, (i) => RV.s.setMoveInput(i < 35 ? 1 : -1, 0, true));
        RV.s.setMoveInput(0, 0, false); X.steps(50); const ok = RV.s.triggerRockJump(c.frets); row.jump = sample(75); row.jumped = ok;
        RV.s.setMoveInput(1, 0, true); X.steps(40); RV.s.triggerRockJump(c.frets); row.runJump = sample(75, (i) => RV.s.setMoveInput(i < 38 ? 1 : -1, 0, true));
        RV.s.setMoveInput(0, 0, false); X.steps(60);
        res.push(row);
      }
      return res;
    });
    out.stance = r; for (const row of r) console.log('stance', JSON.stringify(row));
  }
  if (parts.includes('solvestance')) {
    const r = await page.evaluate(({ guitar }) => {
      const RV = window.RV, X = window.X; RV.setCam(2); X.steps(3); const chords = RV.chordList(); const res = [];
      const other = guitar === 'strat' ? 'ibanez' : 'strat'; const names = ['F', 'E', 'G5 (High)', 'F5', 'C'];
      const reachNow = () => { const ctx = RV.ctx('lead'); const H = RV.hand(ctx.model); const Ginv = ctx.mount.matrixWorld.clone().invert(); const P = (nm) => H.bones[nm].getWorldPosition(new RV.THREE.Vector3()).applyMatrix4(Ginv); const Sh = P('LeftArm'), E = P('LeftForeArm'), W = P('LeftHand'); return { reach: Sh.distanceTo(W) / (Sh.distanceTo(E) + E.distanceTo(W)), wErr: ctx.fh.current.wrist.distanceTo(W) }; };
      const worstOver = (n, cb) => { let reach = 0, wErr = 0; for (let i = 0; i < n; i++) { if (cb) cb(i); X.step(); const q = reachNow(); reach = Math.max(reach, q.reach); wErr = Math.max(wErr, q.wErr); } return { reach: +reach.toFixed(3), wErrMm: +(wErr * 1000).toFixed(2) }; };
      for (const mode of ['run', 'jump']) for (const name of names) for (const phase of [0, 7, 14, 21]) {
        const c = chords.find((q) => q.name === name);
        // forget what is cached: other guitar and back
        RV.s.setMoveInput(0, 0, false); RV.setGuitar(other); X.steps(2); RV.setGuitar(guitar);
        if (mode === 'run') { RV.s.setMoveInput(1, 0, true); X.steps(30 + phase); } else { RV.s.triggerRockJump(chords[1].frets); X.steps(6 + phase); }
        const n0 = X.solves.length; RV.s.triggerGuitarHit('down', c.frets); X.step();   // solved now, in this stance
        const solved = X.solves.slice(n0).filter((s) => s.hand === 'lead').map((s) => s.unmet);
        const atSolve = reachNow();
        RV.s.setMoveInput(0, 0, false); X.steps(120);                                     // back to standing still
        const idle = worstOver(30); const shown = X.shown('lead');
        const walk = (RV.s.setMoveInput(1, 0, false), X.steps(30), worstOver(70, (i) => RV.s.setMoveInput(i < 35 ? 1 : -1, 0, false)));
        const run = (RV.s.setMoveInput(1, 0, true), X.steps(30), worstOver(70, (i) => RV.s.setMoveInput(i < 35 ? 1 : -1, 0, true)));
        RV.s.setMoveInput(0, 0, false); X.steps(40);
        res.push({ mode, chord: name, phase, unmet: solved, shown, reachAtSolve: +atSolve.reach.toFixed(3), idle, walk, run });
      }
      return res;
    }, { guitar });
    out.solvestance = r; for (const row of r) console.log('solved-in-stance', JSON.stringify(row));
  }
  fs.writeFileSync(outFile, JSON.stringify(out));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
