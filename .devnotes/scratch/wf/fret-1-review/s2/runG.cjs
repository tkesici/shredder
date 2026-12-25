// Placements worked out while the player walks/runs/jumps, then used in other stances. usage: node runG.cjs PORT "char:guitar" ... out.json
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs');
const R = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review';
(async () => {
  const port = +process.argv[2]; const combos = process.argv.slice(3, -1); const outFile = process.argv[process.argv.length - 1];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: combos[0].split(':')[0], guitar: 'strat', cam: 2, settleMs: 1000 });
  await page.addScriptTag({ path: R + '/rv_page.js' }); await page.evaluate(() => window.RV.init());
  await page.addScriptTag({ path: R + '/s2/rv3_page.js' }); await page.addScriptTag({ path: R + '/s2/rv4_page.js' });
  await page.evaluate(() => { window.X.instrument(); window.X.fakeClock(true); });
  const all = [];
  for (const combo of combos) {
    const [char, guitar] = combo.split(':'); const t0 = Date.now();
    const res = await page.evaluate(({ char, guitar }) => {
      const RV = window.RV, X = window.X; document.querySelector(`[data-char="${char}"]`).click(); RV.setCam(2); RV.s.setMoveInput(0, 0, false); X.steps(3);
      const other = guitar === 'strat' ? 'ibanez' : 'strat'; const chords = RV.chordList(); const T = RV.THREE; const v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), inv = new T.Matrix4();
      const bones = {}; RV.ctx('lead').model.traverse((o) => { if (o.isBone && ['LeftArm', 'LeftForeArm', 'LeftHand'].includes(o.name) && !bones[o.name]) bones[o.name] = o; });
      const now = () => { const ctx = RV.ctx('lead'); ctx.model.updateWorldMatrix(true, true); inv.copy(ctx.mount.matrixWorld).invert(); const Sh = bones.LeftArm.getWorldPosition(v1), E = bones.LeftForeArm.getWorldPosition(v2), W = bones.LeftHand.getWorldPosition(v3); const reach = Sh.distanceTo(W) / (Sh.distanceTo(E) + E.distanceTo(W)); W.applyMatrix4(inv); return { reach, wErr: ctx.fh.current.wrist.distanceTo(W) }; };
      const over = (n, cb) => { let reach = 0, wErr = 0, rmin = 9; for (let i = 0; i < n; i++) { if (cb) cb(i); X.step(); const q = now(); reach = Math.max(reach, q.reach); rmin = Math.min(rmin, q.reach); wErr = Math.max(wErr, q.wErr); } return { reach: +reach.toFixed(3), rmin: +rmin.toFixed(3), wErrMm: +(wErr * 1000).toFixed(2) }; };
      const walkCb = (sprint) => (i) => RV.s.setMoveInput(i < 40 ? 1 : -1, i % 40 < 20 ? 0 : 1, sprint);
      const out = { char, guitar, single: [], queue: null };
      // A. one chord worked out on demand at different moments of a walk / run / jump
      for (const mode of ['walk', 'run', 'jump']) for (const name of ['F', 'E']) for (const phase of mode === 'jump' ? [4, 14, 24] : [0, 6, 12, 18, 24, 30]) {
        const c = chords.find((q) => q.name === name);
        RV.s.setMoveInput(0, 0, false); RV.setGuitar(other); X.steps(2); RV.setGuitar(guitar); X.steps(2);
        if (mode === 'jump') { RV.s.triggerRockJump(chords[1].frets); X.steps(phase); } else { RV.s.setMoveInput(1, 0, mode === 'run'); X.steps(40 + phase); }
        const n0 = X.solves.length; RV.s.triggerGuitarHit('down', c.frets); X.step(); const unmet = X.solves.slice(n0).filter((s) => s.hand === 'lead').map((s) => s.unmet);
        RV.s.setMoveInput(0, 0, false); X.steps(120); const shown = X.shown('lead');
        const idle = over(30); RV.s.setMoveInput(1, 0, false); X.steps(30); const walk = over(80, walkCb(false)); RV.s.setMoveInput(1, 0, true); X.steps(30); const run = over(80, walkCb(true)); RV.s.setMoveInput(0, 0, false); X.steps(40);
        out.single.push({ mode, chord: name, phase, unmet, shown, idle, walk, run });
      }
      // B. the realistic case: guitar changed, the player keeps walking while the announced fingerings are worked out, then plays
      RV.s.setMoveInput(0, 0, false); RV.setGuitar(other); X.steps(2); RV.setGuitar(guitar); X.steps(1);
      let n = 0; const n0 = X.solves.length; while (RV.ctx('lead').fh.announced.length > 0 && n < 3000) { RV.s.setMoveInput(n % 160 < 80 ? 1 : -1, n % 80 < 40 ? 0 : 1, false); X.step(); n++; }
      const solvedWalking = X.solves.slice(n0).filter((s) => s.hand === 'lead').length;
      RV.s.setMoveInput(0, 0, false); X.steps(60); const q = [];
      for (const c of chords) { RV.s.triggerGuitarHit('down', c.frets); X.steps(40); const shown = X.shown('lead'); const idle = over(20); RV.s.setMoveInput(1, 0, false); X.steps(30); const walk = over(80, walkCb(false)); RV.s.setMoveInput(0, 0, false); X.steps(40); q.push({ chord: c.name, shown, idle, walk }); }
      out.queue = { framesToDrain: n, solvedWalking, rows: q };
      return out;
    }, { char, guitar });
    all.push(res);
    console.log(`\n${char}/${guitar} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    for (const s of res.single) console.log(`  solved during ${s.mode} @${s.phase} ${s.chord}${s.shown === 'own' ? '' : ' [' + s.shown + ']'} unmet ${s.unmet}: standing reach ${s.idle.reach} off ${s.idle.wErrMm} mm | walking reach ${s.walk.rmin}..${s.walk.reach} off ${s.walk.wErrMm} mm | running ${s.run.reach} off ${s.run.wErrMm} mm`);
    console.log(`  queue drained while walking: ${res.queue.solvedWalking} searches in ${res.queue.framesToDrain} frames`);
    for (const r of res.queue.rows) console.log(`    ${r.chord.padEnd(10)} ${r.shown.padEnd(18)} standing reach ${r.idle.reach} off ${r.idle.wErrMm} mm | walking reach ${r.walk.rmin}..${r.walk.reach} off ${r.walk.wErrMm} mm`);
  }
  fs.writeFileSync(outFile, JSON.stringify(all));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
