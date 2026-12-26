// Pick reach matrix: characters x guitars x camera: does the pick tip get where the stroke asks, and touch what sounds.
const { L, boot, save, OPEN, D } = require('./lib2.cjs');
(async () => {
  const port = +process.argv[2]; const tag = process.argv[3]; const cams = (process.argv[4] || '1,0').split(',').map(Number); const chars = (process.argv[5] || 'alex,devon,chloe,maya').split(',');
  const guitars = ['strat', 'sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass'];
  const { browser, page, errors } = await boot(port, {}, { char: chars[0], guitar: 'strat', cam: cams[0] });
  await page.evaluate(() => { RV.freeze(); RV.step(40); });
  for (const ch of chars) {
    if (ch !== chars[0]) { await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`).click(), ch); await page.waitForTimeout(1500); }
    for (const gt of guitars) {
      await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), gt); await page.waitForTimeout(400);
      for (const cam of cams) {
        const r = await page.evaluate(({ cam, chords }) => {
          const s = __shredder.stageScene, g = s.guitarist, THREE = __shredder.THREE, G = RV.G; s.setCameraMode(cam); RV.step(50);
          const old = !!s.povViewmodel; const sp = g.guitarSpec; g.pickMesh.geometry.computeBoundingBox(); const tipLocal = new THREE.Vector3(0, g.pickMesh.geometry.boundingBox.min.y, 0);
          const tip = () => { g.root.updateMatrixWorld(true); g.pickMesh.updateWorldMatrix(true, false); return tipLocal.clone().applyMatrix4(g.pickMesh.matrixWorld).applyMatrix4(g.guitarMount.matrixWorld.clone().invert()); };
          const gs = new THREE.Vector3().setFromMatrixScale(g.guitarMount.matrixWorld).x * 1000; const nC = G.courses(sp);
          const res = { missed: [], wrong: [], maxErr: 0, maxUnder: 0, late: 0 };
          const run = (label, frets, dir, pluck) => {
            RV.step(50); const DT = 1 / 240; let prev = tip();
            if (pluck === null) s.triggerGuitarHit(dir, frets); else s.triggerGuitarHit('down', frets, old ? true : pluck);
            const want = new Set(); if (pluck === null) { for (let st = 1; st <= 6; st++) if (frets[st - 1] >= 0) want.add(G.course(sp, st)); } else want.add(G.course(sp, pluck + 1));
            const touched = new Map();
            for (let f = 1; f <= 150; f++) { s.update(DT); const p = tip(); const t = f * DT * 1000;
              for (let c = 0; c < nC; c++) { const y = G.y(sp, c, sp.pickupX); if ((prev.y - y) * (p.y - y) < 0) { const u = (y - prev.y) / (p.y - prev.y); const z = prev.z + (p.z - prev.z) * u; if (z - (G.planeZ(sp, sp.pickupX) + 2 * sp.stringRadii[c]) < 0.0006 / (gs / 1000)) { if (!touched.has(c)) touched.set(c, t); } } }
              res.maxUnder = Math.max(res.maxUnder, (G.planeZ(sp, sp.pickupX) - p.z) * gs);
              if (!old) res.maxErr = Math.max(res.maxErr, Math.abs(p.y - sp.neckCenterY - g.holdState.pickAcross) * gs, Math.abs(p.z - sp.stringZ - g.holdState.pickLift) * gs);
              prev = p; }
            const miss = [...want].filter((c) => !touched.has(c)); const extra = [...touched.keys()].filter((c) => !want.has(c));
            if (pluck === null) { if (miss.length || extra.length) res.missed.push(`${label}: not touched [${miss}] wrongly touched [${extra}]`); if (touched.size) res.late = Math.max(res.late, Math.max(...touched.values()) - (want.size - 1) * (dir === 'down' ? 18 : 14)); }
            else if (!old && (miss.length || extra.length)) res.wrong.push(`idx${pluck}: wanted ${[...want]} touched [${[...touched.keys()]}]`);
          };
          run('E down', chords.E, 'down', null); run('E up', chords.E, 'up', null); run('C down', chords.C, 'down', null); run('D up', chords.D, 'up', null);
          if (!old) for (let k = 0; k < 6; k++) run('pluck', chords.E, 'down', k);
          return res;
        }, { cam, chords: OPEN });
        console.log(tag, ch, gt, 'cam', cam, '| tip off asked place max', r.maxErr.toFixed(1), 'mm | under string plane max', r.maxUnder.toFixed(1), 'mm | last string after trigger less audio', r.late.toFixed(0), 'ms |', r.missed.join('; ') || 'strums ok', '|', r.wrong.join('; ') || 'plucks ok');
      }
    }
  }
  console.log('errors', errors.filter((e) => !/404/.test(e)).slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
