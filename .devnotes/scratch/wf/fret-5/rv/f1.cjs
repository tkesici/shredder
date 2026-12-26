// Synthetic pointer events for gaze clamps; B1 sample (chord first asked while running vs standing); fingers during the view change and while moving in first person.
const { L, boot, save, OPEN, POWER, D } = require('./lib2.cjs');
(async () => {
  const port = +process.argv[2];
  let { browser, page, errors } = await boot(port, {}, { char: 'alex', guitar: 'strat', cam: 1 });
  const r1 = await page.evaluate(() => {
    const s = __shredder.stageScene; const dom = s.engine.getDomElement(); const out = []; const deg = () => +(s.lookPitch * 180 / Math.PI).toFixed(1);
    const locked = document.pointerLockElement === dom; out.push('pointer locked: ' + locked);
    const move = (dy) => { for (let i = 0; i < 30; i++) window.dispatchEvent(new PointerEvent('pointermove', { clientX: 400, clientY: 300 + (i + 1) * dy, movementX: 0, movementY: dy, bubbles: true })); };
    dom.dispatchEvent(new PointerEvent('pointerdown', { clientX: 400, clientY: 300, bubbles: true }));
    s.lastPointerY = 300; move(40); out.push('POV after moving down 1200 px: ' + deg()); s.lastPointerY = 300 + 1200; 
    for (let i = 0; i < 60; i++) window.dispatchEvent(new PointerEvent('pointermove', { clientX: 400, clientY: 1500 - (i + 1) * 40, movementX: 0, movementY: -40, bubbles: true })); out.push('POV after moving up 2400 px: ' + deg());
    s.setCameraMode(0); out.push('to TPS: ' + deg()); s.setCameraMode(1); out.push('to POV: ' + deg());
    move(40); s.setCameraMode(3); out.push('POV down then Arena: ' + deg());
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    return out;
  });
  for (const row of r1) console.log(row);
  await browser.close();
  // fresh page: B1 sample in third person
  ({ browser, page, errors } = await boot(port, {}, { char: 'maya', guitar: 'sunburst', cam: 0 }));
  await page.evaluate(() => { RV.freeze(); RV.step(30); });
  const b1 = await page.evaluate((chords) => {
    const s = __shredder.stageScene; const out = {};
    for (const [name, f] of Object.entries(chords)) { for (let i = 0; i < 40; i++) { s.setMoveInput(0, 1, true); s.update(1 / 60); } s.triggerGuitarHit('down', f); for (let i = 0; i < 30; i++) { s.setMoveInput(0, 1, true); s.update(1 / 60); } s.setMoveInput(0, 0, false); RV.step(80); const m = RV.skinFingers(); out[name] = { wrist: m.wrist, gaps: m.placements.map((p) => p.gapMm), held: m.held }; }
    return out;
  }, { E: OPEN.E, C: OPEN.C, F: OPEN.F, G: OPEN.G, B7: OPEN.B7, D5: POWER.D5 });
  const ref = JSON.parse(require('fs').readFileSync(D + '/b2_now_tp.json'))['maya/sunburst'].chords;
  for (const [n, m] of Object.entries(b1)) { const k = n; const r = ref[k]; console.log('B1 sample maya/sunburst', n, 'asked while running: wrist', JSON.stringify(m.wrist), 'gaps', m.gaps.join(','), '| asked standing: wrist', JSON.stringify(r.wrist), 'gaps', r.placements.map((p) => p.gapMm).join(','), '| wrist differs by mm', Math.hypot(...m.wrist.map((x, i) => x - r.wrist[i])).toFixed(2)); }
  // view change with a chord held; moving in first person
  for (const [ch, gt] of [['maya', 'sunburst'], ['chloe', '12string'], ['alex', 'strat']]) {
    await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`).click(), ch); await page.waitForTimeout(1500);
    await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), gt); await page.waitForTimeout(500);
    const r = await page.evaluate((chords) => {
      const s = __shredder.stageScene; const out = []; s.setCameraMode(0); RV.step(60);
      for (const [name, f] of Object.entries(chords)) {
        s.setCameraMode(0); RV.step(30); RV.hit(f); RV.step(80); const worst = (m) => Math.max(...m.placements.filter((p) => !(p.f === 1 && m.held.includes('-'))).map((p) => p.gapMm));
        const base = worst(RV.skinFingers()); s.setCameraMode(1); let w = -9; const tr = []; for (let i = 1; i <= 30; i++) { s.update(1 / 60); if (i % 3 === 0) { const g = worst(RV.skinFingers()); tr.push(g.toFixed(1)); w = Math.max(w, g); } }
        RV.step(50); let wm = -9; for (const sprint of [false, true]) for (let i = 0; i < 70; i++) { s.setMoveInput(0, 1, sprint); s.update(1 / 60); if (i > 20 && i % 4 === 0) wm = Math.max(wm, worst(RV.skinFingers())); }
        s.setMoveInput(0, 0, false); RV.step(40); s.triggerRockJump(f); let wj = -9; for (let i = 0; i < 50; i++) { s.update(1 / 60); if (i % 4 === 0) wj = Math.max(wj, worst(RV.skinFingers())); }
        s.playerZ = 1.85; s.playerX = 0; RV.step(30);
        out.push(`${name}: worst finger gap mm standing TP ${base.toFixed(1)} | during the change to FP [${tr.join(' ')}] | walking+running FP ${wm.toFixed(1)} | jump FP ${wj.toFixed(1)}`);
      }
      return out;
    }, { E: OPEN.E, C: OPEN.C, G: OPEN.G, G5H: POWER.G5H });
    for (const row of r) console.log(ch, gt, row);
  }
  console.log('errors', errors.filter((e) => !/404/.test(e)).slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
