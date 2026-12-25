// The realistic case: guitar changed, the player keeps moving while the announced fingerings are worked out, then plays all 20 chords.
// usage: node runG2.cjs PORT mode(walk|run|jump|still) chars(csv) guitars(csv) out.json
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs');
const R = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review';
(async () => {
  const port = +process.argv[2]; const mode = process.argv[3]; const chars = process.argv[4].split(','); const guitars = process.argv[5].split(','); const outFile = process.argv[6];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: chars[0], guitar: 'strat', cam: 2, settleMs: 1000 });
  await page.addScriptTag({ path: R + '/rv_page.js' }); await page.evaluate(() => window.RV.init());
  await page.addScriptTag({ path: R + '/s2/rv3_page.js' }); await page.addScriptTag({ path: R + '/s2/rv4_page.js' });
  await page.evaluate(() => { window.X.instrument(); window.X.fakeClock(true); });
  const all = [];
  for (const char of chars) for (const guitar of guitars) {
    const t0 = Date.now();
    const res = await page.evaluate(({ char, guitar, mode }) => {
      const RV = window.RV, X = window.X; document.querySelector(`[data-char="${char}"]`).click(); RV.setCam(2); RV.s.setMoveInput(0, 0, false); X.steps(3);
      const other = guitar === 'strat' ? 'ibanez' : 'strat'; const chords = RV.chordList(); const T = RV.THREE; const v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), inv = new T.Matrix4();
      const bones = {}; RV.ctx('lead').model.traverse((o) => { if (o.isBone && ['LeftArm', 'LeftForeArm', 'LeftHand'].includes(o.name) && !bones[o.name]) bones[o.name] = o; });
      const now = () => { const ctx = RV.ctx('lead'); ctx.model.updateWorldMatrix(true, true); inv.copy(ctx.mount.matrixWorld).invert(); const Sh = bones.LeftArm.getWorldPosition(v1), E = bones.LeftForeArm.getWorldPosition(v2), W = bones.LeftHand.getWorldPosition(v3); const reach = Sh.distanceTo(W) / (Sh.distanceTo(E) + E.distanceTo(W)); W.applyMatrix4(inv); return { reach, wErr: ctx.fh.current.wrist.distanceTo(W) }; };
      const over = (n, cb) => { let reach = 0, wErr = 0; for (let i = 0; i < n; i++) { if (cb) cb(i); X.step(); const q = now(); reach = Math.max(reach, q.reach); wErr = Math.max(wErr, q.wErr); } return [+reach.toFixed(3), +(wErr * 1000).toFixed(2)]; };
      const walkCb = (sprint) => (i) => RV.s.setMoveInput(i < 40 ? 1 : -1, i % 40 < 20 ? 0 : 1, sprint);
      // nothing held, so the switch itself works nothing out but the idle hand
      RV.s.guitarist.heldShape = null; RV.s.guitarist.holdState.fingering = null; RV.s.povViewmodel.heldShape = null; RV.s.povViewmodel.fingering = null;
      RV.setGuitar(other); X.steps(2); if (mode !== 'still') RV.s.setMoveInput(1, 0, mode === 'run'); X.steps(mode === 'still' ? 0 : 40);
      const same = RV.setGuitar(guitar); X.steps(1);
      let n = 0; const n0 = X.solves.length;
      while (RV.ctx('lead').fh.announced.length > 0 && n < 3000) {
        if (mode === 'walk' || mode === 'run') RV.s.setMoveInput(n % 160 < 80 ? 1 : -1, n % 80 < 40 ? 0 : 1, mode === 'run');
        if (mode === 'jump' && n % 70 === 0) RV.s.triggerRockJump(chords[1].frets);   // as the game does it: counts as a hit, so searches wait 300 ms
        X.step(); n++;
      }
      const sol = X.solves.slice(n0).filter((s) => s.hand === 'lead');
      RV.s.setMoveInput(0, 0, false); X.steps(90); const rows = [];
      for (const c of chords) { RV.s.triggerGuitarHit('down', c.frets); X.steps(40); const shown = X.shown('lead'); const idle = over(20); RV.s.setMoveInput(1, 0, false); X.steps(30); const walk = over(80, walkCb(false)); RV.s.setMoveInput(1, 0, true); X.steps(20); const run = over(80, walkCb(true)); RV.s.setMoveInput(0, 0, false); X.steps(40); rows.push({ chord: c.name, shown, idle, walk, run, unmet: (sol.find((s) => s.fingering === RV.ctx('lead').fingering()) || {}).unmet }); }
      return { char, guitar, mode, same, frames: n, solves: sol.length, rows };
    }, { char, guitar, mode });
    all.push(res);
    const notOwn = res.rows.filter((r) => r.shown !== 'own'); const off = res.rows.filter((r) => r.idle[1] > 0.5 || r.walk[1] > 0.5 || r.run[1] > 0.5);
    console.log(`${char}/${guitar} worked out during ${mode} (${res.solves} searches, ${res.frames} frames, ${((Date.now() - t0) / 1000).toFixed(1)} s): not shown as fingered ${notOwn.length}/20 [${notOwn.map((r) => r.chord + ':' + r.shown.split(' ')[0] + '(' + r.unmet + ')').join(' ')}]; hand off its place >0.5 mm in ${off.length}/20 [${off.map((r) => `${r.chord} stand ${r.idle[1]} walk ${r.walk[1]} run ${r.run[1]} mm`).join('; ')}]; reach standing ${Math.min(...res.rows.map((r) => r.idle[0]))}..${Math.max(...res.rows.map((r) => r.idle[0]))}, walking max ${Math.max(...res.rows.map((r) => r.walk[0]))}`);
  }
  fs.writeFileSync(outFile, JSON.stringify(all));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
