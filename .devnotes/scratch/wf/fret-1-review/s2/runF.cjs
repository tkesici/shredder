// Does the hand stay on the neck while walking / running / jumping? All characters x guitars, chords solved standing still.
// usage: node runF.cjs PORT chars(csv) guitars(csv) out.json
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs');
const R = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review';
(async () => {
  const port = +process.argv[2]; const chars = process.argv[3].split(','); const guitars = process.argv[4].split(','); const outFile = process.argv[5];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: chars[0], guitar: 'strat', cam: 2, settleMs: 1000 });
  await page.addScriptTag({ path: R + '/rv_page.js' }); await page.evaluate(() => window.RV.init());
  await page.addScriptTag({ path: R + '/s2/rv3_page.js' }); await page.addScriptTag({ path: R + '/s2/rv4_page.js' });
  await page.evaluate(() => { window.X.instrument(); window.X.fakeClock(true); });
  const all = [];
  for (const char of chars) {
    const okChar = await page.evaluate((char) => { document.querySelector(`[data-char="${char}"]`).click(); window.X.steps(3); const s = window.RV.s; return window.RV.sh.assets.getCharacterSync(char) !== undefined; }, char);
    for (const guitar of guitars) {
      const t0 = Date.now();
      const rows = await page.evaluate(({ char, guitar }) => {
        const RV = window.RV, X = window.X; RV.setCam(2); RV.s.setMoveInput(0, 0, false); RV.setGuitar(guitar); X.steps(30);
        const chords = RV.chordList(); const names = ['F', 'E', 'F5', 'C', 'G5 (High)']; const res = [];
        const T = RV.THREE; const v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), inv = new T.Matrix4();
        const bones = {}; RV.ctx('lead').model.traverse((o) => { if (o.isBone && ['LeftArm', 'LeftForeArm', 'LeftHand'].includes(o.name) && !bones[o.name]) bones[o.name] = o; });
        const now = () => { const ctx = RV.ctx('lead'); ctx.model.updateWorldMatrix(true, true); inv.copy(ctx.mount.matrixWorld).invert(); const Sh = bones.LeftArm.getWorldPosition(v1), E = bones.LeftForeArm.getWorldPosition(v2), W = bones.LeftHand.getWorldPosition(v3); const reach = Sh.distanceTo(W) / (Sh.distanceTo(E) + E.distanceTo(W)); const arm = Sh.distanceTo(E) + E.distanceTo(W); W.applyMatrix4(inv); return { reach, wErr: ctx.fh.current.wrist.distanceTo(W), arm }; };
        const over = (n, cb) => { let reach = 0, wErr = 0; for (let i = 0; i < n; i++) { if (cb) cb(i); X.step(); const q = now(); reach = Math.max(reach, q.reach); wErr = Math.max(wErr, q.wErr); } return [+reach.toFixed(3), +(wErr * 1000).toFixed(2)]; };
        for (const name of names) {
          const c = chords.find((q) => q.name === name); const row = { char, guitar, chord: name };
          RV.s.setMoveInput(0, 0, false); X.steps(20); RV.s.triggerGuitarHit('down', c.frets); X.steps(40); row.shown = X.shown('lead'); row.idle = over(20); row.arm = +now().arm.toFixed(3);
          RV.s.setMoveInput(1, 0, false); X.steps(30); row.walk = over(80, (i) => RV.s.setMoveInput(i < 40 ? 1 : -1, i % 40 < 20 ? 0 : 1, false));
          RV.s.setMoveInput(1, 0, true); X.steps(30); row.run = over(80, (i) => RV.s.setMoveInput(i < 40 ? 1 : -1, i % 40 < 20 ? 0 : 1, true));
          RV.s.setMoveInput(0, 0, false); X.steps(40); RV.s.triggerRockJump(c.frets); row.jump = over(75);
          res.push(row);
        }
        RV.s.setMoveInput(0, 0, false); X.steps(10);
        return res;
      }, { char, guitar });
      for (const r of rows) all.push(r);
      console.log(`${char}/${guitar} (${((Date.now() - t0) / 1000).toFixed(1)} s): ` + rows.map((r) => `${r.chord}${r.shown === 'own' ? '' : '[' + r.shown + ']'} idle ${r.idle[0]} walk ${r.walk[0]}/${r.walk[1]}mm run ${r.run[0]}/${r.run[1]}mm jump ${r.jump[0]}/${r.jump[1]}mm`).join(' | '));
    }
  }
  fs.writeFileSync(outFile, JSON.stringify(all));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
