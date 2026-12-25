// Spot pictures of other characters/guitars + the bassist (pictures and measurement). usage: node runV3.cjs PORT outDir
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs'); const path = require('path');
const R = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review';
(async () => {
  const port = +process.argv[2]; const outDir = process.argv[3]; fs.mkdirSync(outDir, { recursive: true });
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 2, settleMs: 1000 });
  await page.addScriptTag({ path: R + '/rv_page.js' }); await page.evaluate(() => window.RV.init());
  await page.addScriptTag({ path: R + '/s2/rv3_page.js' });
  await page.evaluate(() => { window.X.instrument(); window.X.fakeClock(true); });
  const save = (name, data) => fs.writeFileSync(path.join(outDir, name + '.jpg'), Buffer.from(data.split(',')[1], 'base64'));
  // the bassist first: every pitch class measured, four pictured
  const bass = await page.evaluate(() => {
    const RV = window.RV, X = window.X; RV.setCam(2); X.steps(5); X.drainAll(6000); const rows = []; const imgs = {};
    const NN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
    for (let midi = 28; midi < 40; midi++) {
      RV.s.triggerBassNote(midi); X.steps(40); const ctx = RV.ctx('bassist'); const m = RV.measure(ctx, { skipOverlap: true });
      // over two seconds of his animation: does the hand stay where the solver put it?
      let off = 0, reach = 0; const T = RV.THREE; const H = RV.hand(ctx.model);
      for (let i = 0; i < 120; i++) { X.step(); ctx.model.updateWorldMatrix(true, true); const inv = ctx.mount.matrixWorld.clone().invert(); const P = (n) => H.bones[n].getWorldPosition(new T.Vector3()); const Sh = P('LeftArm'), E = P('LeftForeArm'), W = P('LeftHand'); reach = Math.max(reach, Sh.distanceTo(W) / (Sh.distanceTo(E) + E.distanceTo(W))); off = Math.max(off, ctx.fh.current.wrist.distanceTo(W.applyMatrix4(inv))); }
      const f = m.fingers[0];
      rows.push({ note: NN[midi % 12], fingering: X.label(ctx.fingering()), shown: X.shown('bassist'), across: f ? +(f.across * 1000).toFixed(1) : null, padOk: f ? f.padCourse === f.course && f.padFret === f.fret : null, gap: f ? +(f.gap * 1000).toFixed(1) : null, pen: +(Math.max(m.pen.finger.d, m.pen.palm.d, m.pen.thumb.d) * 1000).toFixed(1), thumbGap: +(m.thumb.gap * 1000).toFixed(1), wrist: +m.wristFlex.toFixed(0), idleLow: m.idle.map((i) => i.clear == null ? null : +(i.clear * 1000).toFixed(1)), offMm: +(off * 1000).toFixed(2), reach: +reach.toFixed(3) });
      if ([28, 31, 33, 38].includes(midi)) imgs[NN[midi % 12]] = RV.view('bassist', 'sq');
    }
    RV.s.triggerBassNote(33); X.steps(40); imgs.wide = RV.shotGuitar('bassist', [0.1, 0.5, 1.5], [0.0, 0, 0], [0, 1, 0], 30);
    return { rows, imgs };
  });
  for (const r of bass.rows) console.log('bassist', JSON.stringify(r)); for (const [k, v] of Object.entries(bass.imgs)) save('bassist_' + k.replace('#', 's'), v);
  const plan = [['devon', '12string', ['F', 'A', 'C'], ['sq', 'povz']], ['devon', 'bass', ['E', 'G5 (High)'], ['sq']], ['chloe', 'classical', ['F', 'B7', 'G'], ['sq', 'povz']], ['maya', 'acoustic', ['F', 'A', 'C'], ['sq', 'povz']], ['maya', 'bass', ['C', 'E'], ['sq', 'povz']]];
  for (const [char, guitar, chords, views] of plan) {
    for (const view of views) {
      const kind = view.startsWith('pov') ? 'pov' : 'lead';
      const imgs = await page.evaluate(({ char, guitar, chords, view, kind }) => {
        const RV = window.RV, X = window.X; document.querySelector(`[data-char="${char}"]`).click(); RV.s.setMoveInput(0, 0, false); RV.setCam(kind === 'pov' ? 1 : 2); RV.setGuitar(guitar); X.steps(3); X.drain(kind, 4000); const out = {};
        for (const name of chords) { const c = RV.chordList().find((q) => q.name === name); RV.s.triggerGuitarHit('down', c.frets); X.steps(40); out[name] = { img: RV.view(kind, view), shown: X.shown(kind) }; }
        return out;
      }, { char, guitar, chords, view, kind });
      for (const [name, v] of Object.entries(imgs)) { save(`${char}_${guitar}_${name.replace(/[^A-Za-z0-9]/g, '')}_${view}`, v.img); if (v.shown !== 'own') console.log(`${char}/${guitar}/${name}/${view}: shown ${v.shown}`); }
    }
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
