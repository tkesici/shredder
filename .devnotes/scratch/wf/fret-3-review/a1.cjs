// alex + strat, first person, default gaze: ten open chords. Frames, zooms on the fretting hand, finger measurements, projections.
const { L, boot, save, OPEN, D } = require('./lib2.cjs');
(async () => {
  const port = +process.argv[2] || 5185; const out = D + '/a1';
  const { browser, page, errors, bootMs } = await boot(port);
  console.log('boot ms', bootMs);
  await page.evaluate(() => { RV.freeze(); RV.step(60); });
  const cam = await page.evaluate(() => { const s = __shredder.stageScene; return { fov: s.camera.fov, near: s.camera.near, far: s.camera.far, pitch: s.lookPitch * 180 / Math.PI, turn: s.headTurn() * 180 / Math.PI, eye: s.guitarist.eye.toArray(), root: s.guitarist.root.position.toArray() }; });
  console.log('cam', JSON.stringify(cam));
  for (const [name, frets] of Object.entries(OPEN)) {
    const r = await page.evaluate((frets) => {
      const s = __shredder.stageScene; s.triggerGuitarHit('down', frets); RV.step(75);
      const g = s.guitarist, sp = g.guitarSpec;
      const m = RV.fingers();
      const pr = { nut: RV.project(RV.gpoint(sp.nutX, sp.neckCenterY, sp.fretboardZNut)), f3: RV.project(RV.gpoint(RV.G.wireX(sp, 3), sp.neckCenterY, sp.fretboardZNut)), bridge: RV.project(RV.gpoint(sp.bridgeX, sp.neckCenterY, sp.stringZBridge)), pick: RV.project(g.pickMesh.getWorldPosition(new __shredder.THREE.Vector3()).toArray()), lhand: RV.project(RV.wpos('LeftHand')), rhand: RV.project(RV.wpos('RightHand')) };
      const target = RV.gpoint(RV.G.wireX(sp, 2), sp.neckCenterY, sp.fretboardZNut);
      return { m, pr, img: RV.grab(), zoom: RV.zoom(target, 24) };
    }, frets);
    save(`${out}/${name}.jpg`, r.img); save(`${out}/z_${name}.jpg`, r.zoom);
    console.log(name, 'wrist', r.m.wristDeg, 'reach', r.m.reach, JSON.stringify(r.m.placements.map((p) => `f${p.finger} s${p.string} fr${p.fret}${p.barre ? 'b' : ''} gap ${p.gapMm} ph${p.phalanx} tipC ${p.tipCourse}/${p.wantCourse} along ${p.tipAlong}`)), 'open', JSON.stringify(r.m.open.map((o) => `s${o.string} ${o.gapMm} ${o.who}`)));
    if (name === 'E') console.log('proj', JSON.stringify(r.pr));
  }
  console.log('errors', errors.filter((e) => !/404/.test(e)).slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
