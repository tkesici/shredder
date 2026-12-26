// For each pair in first/third person, standing and worst over a walk cycle: picking shoulder S, pick tip target T at the treble
// extreme, wrist target distance; what re-aiming the hand or moving the shoulder could give.
const { openHarness } = require('../fret-3/h.cjs');
(async () => {
  const port = +process.argv[2]; const chars = (process.argv[3] || 'alex,devon,chloe,maya').split(','); const guitars = (process.argv[4] || 'strat,12string,bass').split(',');
  const { browser, page, errors } = await openHarness(port, { chars });
  await page.addScriptTag({ path: __dirname + '/../fret-3/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/../fret-3/fh_lib.js' }); await page.addScriptTag({ path: __dirname + '/pk_page.js' });
  for (const ch of chars) {
    const rows = await page.evaluate(({ ch, guitars }) => {
      const H = window.H, M = window.M, PK = window.PK, T = H.THREE; const ctx = M.make(ch, guitars[0]); const gc = ctx.gc; M.step(ctx, 10); const out = [];
      const hold = gc.hold, mount = gc.guitarMount, root = gc.root; gc.setGaze(-46 * Math.PI / 180, 25 * Math.PI / 180);
      gc.pickMesh.geometry.computeBoundingBox(); const tipLocal = new T.Vector3(0, gc.pickMesh.geometry.boundingBox.min.y, 0);
      const tipW = () => { root.updateMatrixWorld(true); gc.pickMesh.updateWorldMatrix(true, false); return tipLocal.clone().applyMatrix4(gc.pickMesh.matrixWorld); };
      for (const gid of guitars) { if (gid !== ctx.guitarId) M.setGuitar(ctx, gid); const sp = ctx.spec; const nC = PK.G.courses(sp);
        const yT = PK.G.y(sp, nC - 1, sp.pickupX) - sp.neckCenterY - 0.015;
        for (const fp of [true, false]) { gc.setFirstPerson(fp); M.step(ctx, 40); gc.pickStroke.keys = 0; gc.pickStroke.lift = 0; gc.pickStroke.across = yT;
          const meas = () => { const a = hold.rightArm; const S = a.upper.getWorldPosition(new T.Vector3()), E = a.fore.getWorldPosition(new T.Vector3()), Wr = a.hand.getWorldPosition(new T.Vector3()); const L = S.distanceTo(E) + E.distanceTo(Wr);
            const Tt = new T.Vector3(sp.pickupX, sp.neckCenterY + yT, sp.stringZ).applyMatrix4(mount.matrixWorld); const tip = tipW(); const rho = tip.distanceTo(Wr); const err = tip.distanceTo(Tt);
            const clav = a.upper.parent.getWorldPosition(new T.Vector3());
            return { L, dST: S.distanceTo(Tt), rho, err, wristNeeded: S.distanceTo(Wr) + err, clavLen: clav.distanceTo(S), clavName: a.upper.parent.name, dCT: clav.distanceTo(Tt) }; };
          M.step(ctx, 3); const st = meas(); let worst = st;
          for (let i = 0; i < 60; i++) { M.step(ctx, 1, 0.5, false); const m = meas(); if (m.dST > worst.dST) worst = m; }
          M.step(ctx, 30); gc.pickStroke.rest(sp);
          const f = (m) => `S-T ${(m.dST / m.L).toFixed(3)}L wristNeeds ~${(m.wristNeeded / m.L).toFixed(3)}L err ${(m.err * 1000).toFixed(1)}mm rho ${(m.rho * 1000).toFixed(0)}mm (S-T minus rho ${((m.dST - m.rho) / m.L).toFixed(3)}L)`;
          out.push(`${ch.slice(0, 2)} ${gid.padEnd(8)} ${fp ? 'fp' : 'tp'} L ${(st.L * 1000).toFixed(0)}mm ${st.clavName} ${(st.clavLen * 1000).toFixed(0)}mm | stand: ${f(st)} | walk worst: ${f(worst)}`);
        } }
      return out;
    }, { ch, guitars });
    for (const r of rows) console.log(r);
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
