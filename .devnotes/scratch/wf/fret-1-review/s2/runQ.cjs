// Spot-check of the release fix: first-person hand within reach and on its strings (own run; characters the orchestrator did not re-measure).
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs');
const R = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review';
(async () => {
  const port = +process.argv[2]; const outFile = process.argv[3];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 1, settleMs: 1000 });
  await page.addScriptTag({ path: R + '/rv_page.js' }); await page.evaluate(() => window.RV.init()); await page.addScriptTag({ path: R + '/s2/rv3_page.js' });
  await page.evaluate(() => { window.X.instrument(); window.X.fakeClock(true); });
  const all = [];
  for (const char of ['alex', 'devon', 'chloe']) for (const guitar of ['strat', 'ibanez', 'classical', 'bass']) {
    const rows = await page.evaluate(({ char, guitar }) => {
      const RV = window.RV, X = window.X; document.querySelector(`[data-char="${char}"]`).click(); RV.setCam(1); RV.setGuitar(guitar); X.steps(3); const out = [];
      for (const name of ['F', 'F5', 'E', 'A', 'G5 (High)']) {
        const c = RV.chordList().find((q) => q.name === name); RV.s.triggerGuitarHit('down', c.frets); X.steps(40); const ctx = RV.ctx('pov'); const m = RV.measure(ctx, { skipOverlap: true });
        // walking and looking down in first person must not move the hand off its place
        let off = 0; RV.s.setMoveInput(1, 0, true); const lp = RV.s.lookPitch; for (let i = 0; i < 60; i++) { RV.s.lookPitch = -0.9 * (i / 60); X.step(); const H = RV.hand(ctx.model); ctx.model.updateWorldMatrix(true, true); const W = H.bones.LeftHand.getWorldPosition(new RV.THREE.Vector3()).applyMatrix4(ctx.mount.matrixWorld.clone().invert()); off = Math.max(off, ctx.fh.current.wrist.distanceTo(W)); }
        RV.s.setMoveInput(0, 0, false); RV.s.lookPitch = lp; X.steps(20);
        out.push({ char, guitar, chord: name, shown: X.shown('pov'), reach: +m.reachShare.toFixed(3), wristErr: +(m.wristErr * 1000).toFixed(2), offMoving: +(off * 1000).toFixed(2), pads: m.fingers.map((q) => q.barre ? `B gap ${(q.gap * 1000).toFixed(1)}` : `${(q.across * 1000).toFixed(1)}/${(q.gap * 1000).toFixed(1)}${q.padCourse === q.course && q.padFret === q.fret ? '' : ' WRONG'}`), pen: +(Math.max(m.pen.finger.d, m.pen.palm.d, m.pen.thumb.d) * 1000).toFixed(1), thumb: +(m.thumb.gap * 1000).toFixed(1), wrist: +m.wristFlex.toFixed(0) });
      }
      return out;
    }, { char, guitar });
    for (const r of rows) all.push(r);
    console.log(`${char}/${guitar}: ` + rows.map((r) => `${r.chord}${r.shown === 'own' ? '' : '[' + r.shown + ']'} reach ${r.reach} err ${r.wristErr} moving ${r.offMoving} pen ${r.pen} thumb ${r.thumb} [${r.pads.join(', ')}]`).join(' | '));
  }
  fs.writeFileSync(outFile, JSON.stringify(all));
  const bad = all.filter((r) => r.reach >= 0.97 || r.wristErr > 1 || r.offMoving > 1); console.log(`poses ${all.length}; arm >= 0.97 or hand off its place > 1 mm: ${bad.length}; not shown as fingered: ${all.filter((r) => r.shown !== 'own').map((r) => r.char + '/' + r.guitar + '/' + r.chord + ':' + r.shown).join(', ')}; worst reach ${Math.max(...all.map((r) => r.reach))}; worst pen ${Math.max(...all.map((r) => r.pen))}`);
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
