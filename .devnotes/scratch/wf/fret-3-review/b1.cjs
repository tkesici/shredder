// Third person on trunk and branch: pictures from identical cameras, finger measures, update timings, leak counts.
const { L, boot, save, OPEN, POWER, D } = require('./lib2.cjs');
(async () => {
  const port = +process.argv[2]; const tag = process.argv[3]; const out = `${D}/b1_${tag}`;
  const o = await L.open(port); const { browser, page, errors } = o;
  await page.waitForTimeout(1500); await L.shot(page, `${out}/launch.jpg`);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0 }); await page.addScriptTag({ path: D + '/rv.js' });
  await page.evaluate(() => { RV.freeze(); RV.step(90); });
  const info0 = await page.evaluate(() => RV.info());
  const meas = {};
  for (const [name, frets] of Object.entries({ ...OPEN, ...POWER })) {
    meas[name] = await page.evaluate((f) => { RV.hit(f); RV.step(75); return RV.skinFingers(); }, frets);
  }
  require('fs').writeFileSync(`${out}/tp_fingers.json`, JSON.stringify(meas, null, 1));
  for (const [n, m] of Object.entries(meas)) console.log(tag, 'TP', n, '|', m.held, '| gaps', m.placements.map((p) => p.gapMm).join(','), '| open', m.open.map((p) => `s${p.st}:${p.gapMm}`).join(','), '| wood', m.inWood, m.woodMm, '| wrist', m.wristDeg);
  const imgs = await page.evaluate((C) => {
    const s = __shredder.stageScene, g = s.guitarist; RV.hit(C); RV.step(75); const out = {};
    out.tps = RV.grab();
    const P = (a) => g.root.localToWorld(new __shredder.THREE.Vector3(...a)).toArray();
    out.front = RV.free(P([0.25, 1.25, 2.3]), P([0, 1.05, 0]), 34);
    out.lhand = RV.free(P([0.75, 1.5, 0.75]), RV.wpos('LeftHand'), 22);
    out.rhand = RV.free(P([-0.25, 1.45, 0.85]), RV.wpos('RightHand'), 22);
    out.side = RV.free(P([2.2, 1.1, 0.3]), P([0, 1.0, 0.1]), 34);
    for (let f = 0; f < 50; f++) { s.setMoveInput(0, 1, false); s.update(1 / 60); }
    out.walk = RV.free(P([1.6, 0.9, 1.6]), P([0, 0.95, 0.1]), 34);
    s.setMoveInput(0, 0, false); RV.step(60);
    return out;
  }, OPEN.C);
  for (const [k, v] of Object.entries(imgs)) save(`${out}/${k}.jpg`, v);
  // timings
  const tm = await page.evaluate((chords) => {
    const s = __shredder.stageScene; const r = {}; const list = Object.values(chords);
    const play = (i) => { if (i % 30 === 0) RV.hit(list[(i / 30) % list.length]); };
    s.setCameraMode(0); RV.step(60); r.tps = RV.time(300, play);
    s.setCameraMode(1); RV.step(60); r.pov = RV.time(300, play);
    s.setCameraMode(0); RV.step(30);
    return r;
  }, OPEN);
  console.log(tag, 'update ms', JSON.stringify(tm));
  // a chord right after a guitar change, third and first person
  for (const [cam, gtr] of [[0, 'acoustic'], [1, 'ibanez'], [0, 'classical'], [1, 'sunburst']]) {
    await page.evaluate((c) => { __shredder.stageScene.setCameraMode(c); RV.step(30); }, cam);
    await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), gtr);
    await page.waitForTimeout(700);
    const r = await page.evaluate((chords) => { const out = []; for (const f of [chords.F, chords.B7, chords.G]) { RV.hit(f); out.push(RV.time(12).max); } return out; }, OPEN);
    console.log(tag, 'first hits after change to', gtr, 'cam', cam, 'max update ms', JSON.stringify(r));
  }
  await page.evaluate(() => document.querySelector('[data-stage-guitar="strat"]').click()); await page.waitForTimeout(700);
  // leaks: camera modes
  const leak = await page.evaluate(() => {
    const s = __shredder.stageScene; const r = {}; s.setCameraMode(0); RV.step(30); RV.grab(); s.setCameraMode(1); RV.step(30); RV.grab(); s.setCameraMode(0); RV.step(30); RV.grab();
    r.before = RV.info();
    for (let i = 0; i < 20; i++) { s.cycleCameraMode(); RV.step(i % 3 ? 4 : 25); RV.grab(); }
    for (let i = 0; i < 20; i++) { s.togglePovTps(); RV.step(i % 2 ? 3 : 25); RV.grab(); }
    s.setCameraMode(0); RV.step(30); RV.grab(); r.after = RV.info(); return r;
  });
  console.log(tag, 'info at start', JSON.stringify(info0), 'camera modes x40', JSON.stringify(leak));
  console.log('errors', errors.filter((e) => !/404/.test(e)).slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
