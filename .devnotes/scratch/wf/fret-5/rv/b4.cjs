// mode pick: pick tip path against strings and audio stagger. mode misc: eye sway per pitch, frame cost after a guitar change, leaks over guitar and character switches.
const { L, boot, save, OPEN, POWER, D } = require('./lib2.cjs');
(async () => {
  const port = +process.argv[2]; const tag = process.argv[3]; const mode = process.argv[4];
  const { browser, page, errors } = await boot(port, {}, { char: 'alex', guitar: 'strat', cam: 1 });
  await page.evaluate(() => { RV.freeze(); RV.step(40); });
  if (mode === 'pick') {
    for (const [ch, gt, cam] of [['alex', 'strat', 1], ['alex', 'strat', 0], ['alex', 'acoustic', 1], ['alex', 'bass', 1], ['alex', '12string', 1], ['chloe', 'strat', 1], ['maya', 'classical', 1]]) {
      await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`).click(), ch); await page.waitForTimeout(ch === 'alex' ? 200 : 1500);
      await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), gt); await page.waitForTimeout(500);
      const r = await page.evaluate(({ cam, chords }) => {
        const s = __shredder.stageScene, g = s.guitarist, THREE = __shredder.THREE, G = RV.G; s.setCameraMode(cam); RV.step(60);
        const sp = g.guitarSpec; g.pickMesh.geometry.computeBoundingBox(); const tipLocal = new THREE.Vector3(0, g.pickMesh.geometry.boundingBox.min.y, 0);
        const tip = () => { g.root.updateMatrixWorld(true); g.pickMesh.updateWorldMatrix(true, false); return tipLocal.clone().applyMatrix4(g.pickMesh.matrixWorld).applyMatrix4(g.guitarMount.matrixWorld.clone().invert()); };
        const gs = new THREE.Vector3().setFromMatrixScale(g.guitarMount.matrixWorld).x * 1000;
        const nC = G.courses(sp); const out = [];
        const run = (label, frets, dir, pluck) => {
          RV.step(60); const DT = 1 / 240; let prev = tip();
          if (pluck === null) s.triggerGuitarHit(dir, frets); else s.triggerGuitarHit('down', frets, pluck);
          const sounding = new Set(); for (let st = 1; st <= 6; st++) if (frets[st - 1] >= 0) sounding.add(G.course(sp, st));
          const cross = []; let minTop = 9, minPlane = 9, maxErr = 0, dx = 0;
          for (let f = 1; f <= 160; f++) { s.update(DT); const p = tip(); const t = f * DT * 1000;
            for (let c = 0; c < nC; c++) { const y = G.y(sp, c, sp.pickupX); if ((prev.y - y) * (p.y - y) < 0) { const u = (y - prev.y) / (p.y - prev.y); const z = prev.z + (p.z - prev.z) * u; const top = G.planeZ(sp, sp.pickupX) + 2 * sp.stringRadii[c]; cross.push({ c, t: +(t - DT * 1000 * (1 - u)).toFixed(1), aboveTop: +((z - top) * gs).toFixed(2), dir: p.y < prev.y ? 'v' : '^' }); } }
            minPlane = Math.min(minPlane, (p.z - G.planeZ(sp, sp.pickupX)) * gs); minTop = Math.min(minTop, (p.z - sp.frontZ) * gs);
            maxErr = Math.max(maxErr, Math.abs(p.y - sp.neckCenterY - g.holdState.pickAcross) * gs, Math.abs(p.z - sp.stringZ - g.holdState.pickLift) * gs); dx = Math.max(dx, Math.abs(p.x - sp.pickupX) * gs);
            prev = p; }
          const touching = cross.filter((x) => x.aboveTop < 0.6); const first = touching.filter((x) => t0(x));
          function t0() { return true; }
          out.push(`${label}: sounding courses [${[...sounding].sort().join(',')}] touched ${touching.map((x) => `${x.c}${x.dir}@${x.t}`).join(' ')} | passed over ${cross.filter((x) => x.aboveTop >= 0.6).map((x) => `${x.c}${x.dir}@${x.t}(+${x.aboveTop})`).join(' ') || '-'} | tip under string plane by ${(-minPlane).toFixed(2)} mm, over the top by ${minTop.toFixed(1)} | tip off its asked place max ${maxErr.toFixed(2)} mm, off pickupX ${dx.toFixed(1)}`);
        };
        run('E down', chords.E, 'down', null); run('E up', chords.E, 'up', null); run('D down', chords.D, 'down', null); run('A up', chords.A, 'up', null); run('C down', chords.C, 'down', null); run('E5 down', [-1, -1, -1, 2, 2, 0], 'down', null);
        for (let k = 0; k < 6; k++) run('pluck idx ' + k, chords.E, 'down', k);
        return out;
      }, { cam, chords: OPEN });
      for (const row of r) console.log(tag, ch, gt, 'cam', cam, row);
    }
  } else {
    const sway = await page.evaluate(() => {
      const s = __shredder.stageScene, g = s.guitarist; const rad = Math.PI / 180; const out = []; if (!g.eye) return out;
      for (const [label, sprint] of [['walk', false], ['run', true]]) for (const p of [-46, 0]) { s.lookPitch = p * rad; const lo = [9, 9, 9], hi = [-9, -9, -9]; let maxStep = 0; let prev = null;
        for (let f = 0; f < 150; f++) { s.setMoveInput(0, 1, sprint); s.update(1 / 60); if (f < 40) continue; const e = g.root.worldToLocal(g.eye.clone()).toArray(); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], e[k]); hi[k] = Math.max(hi[k], e[k]); } if (prev) maxStep = Math.max(maxStep, Math.hypot(e[0] - prev[0], e[1] - prev[1], e[2] - prev[2])); prev = e; }
        out.push(`${label} pitch ${p}: eye range mm x ${((hi[0] - lo[0]) * 1000).toFixed(0)} y ${((hi[1] - lo[1]) * 1000).toFixed(0)} z ${((hi[2] - lo[2]) * 1000).toFixed(0)}, largest step per frame ${(maxStep * 1000).toFixed(1)} mm`); }
      s.setMoveInput(0, 0, false); RV.step(60); s.playerZ = 1.85; s.playerX = 0; s.lookPitch = -46 * rad; return out;
    });
    for (const row of sway) console.log(tag, row);
    for (const [cam, gtr] of [[0, 'acoustic'], [1, 'ibanez'], [0, 'classical'], [1, '12string'], [0, 'bass'], [1, 'sunburst']]) {
      await page.evaluate((c) => { __shredder.stageScene.setCameraMode(c); RV.step(40); }, cam);
      await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), gtr); await page.waitForTimeout(500);
      const r = await page.evaluate((F) => { const s = __shredder.stageScene; const ms = []; for (let i = 0; i < 10; i++) { if (i === 6) RV.hit(F); const t = performance.now(); s.update(1 / 60); ms.push(+(performance.now() - t).toFixed(1)); } return ms; }, OPEN.F);
      console.log(tag, 'frames after change to', gtr, 'cam', cam, '(hit on frame 7) ms', JSON.stringify(r));
    }
    // leaks over guitar and character switches in first person, renders in between
    const guitars = ['strat', 'sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass']; const chars = ['devon', 'chloe', 'maya', 'alex'];
    const round = async () => {
      for (const g of guitars) { await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), g); await page.waitForTimeout(250); await page.evaluate((C) => { RV.step(8); RV.hit(C); RV.step(20); RV.grab(0.3); __shredder.stageScene.cycleCameraMode(); RV.step(5); RV.grab(0.3); __shredder.stageScene.setCameraMode(1); }, OPEN.C); }
      for (const c of chars) { await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`).click(), c); await page.waitForTimeout(1300); await page.evaluate((C) => { RV.step(8); RV.hit(C); RV.step(20); RV.grab(0.3); document.querySelector('[data-headwear="cap"]').click(); RV.step(3); RV.grab(0.3); document.querySelector('[data-headwear="none"]').click(); RV.step(3); }, OPEN.C); }
      await page.evaluate(() => document.querySelector('[data-stage-guitar="strat"]').click()); await page.waitForTimeout(250);
      return page.evaluate(() => { __shredder.stageScene.setCameraMode(1); RV.step(20); RV.grab(0.3); return RV.info(); });
    };
    await page.evaluate(() => __shredder.stageScene.setCameraMode(1));
    const a = await round(); const b = await round(); const c = await round();
    console.log(tag, 'info after round 1/2/3 of 7 guitars + 4 characters:', JSON.stringify(a), JSON.stringify(b), JSON.stringify(c));
  }
  console.log('errors', errors.filter((e) => !/404/.test(e)).slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
