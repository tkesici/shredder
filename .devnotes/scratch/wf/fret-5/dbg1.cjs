const { openHarness } = require('../fret-3/h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(5187, { chars: ['alex'] });
  await page.addScriptTag({ path: __dirname + '/../fret-3/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/../fret-3/fh_lib.js' });
  const out = await page.evaluate(() => {
    const H = window.H, M = window.M, T = H.THREE, FG = H.FG; const ctx = M.make('alex', 'acoustic'); const gc = ctx.gc; M.step(ctx, 10); const sp = ctx.spec; const res = [];
    const held = gc.watched(sp); const e = new T.Euler().setFromQuaternion(held.wear.attitude, 'ZYX'); res.push('derived tip ' + e.x.toFixed(3) + ' gaze ' + (held.gaze.pitch * 57.3).toFixed(1) + ' ' + (held.gaze.turn * 57.3).toFixed(1));
    const joint = gc.neckBone; const eyes = new T.Vector3();
    for (const g of [[-46, 25], [held.gaze.pitch * 57.2958, held.gaze.turn * 57.2958]]) {
      const s = gc.hold.atRest(() => { gc.eyesFor(joint, g[0] / 57.2958, g[1] / 57.2958, eyes); return gc.hold.fretboardSight(gc.root, sp, held.wear, eyes, 2.5); });
      res.push(`atRest sight for gaze ${g.map((x) => x.toFixed(1))}: ${(s * 57.2958).toFixed(2)} eyes ${eyes.toArray().map((x) => x.toFixed(3))}`);
    }
    gc.setGaze(held.gaze.pitch, held.gaze.turn); gc.setFirstPerson(true); M.step(ctx, 60); gc.root.updateMatrixWorld(true);
    const inv = gc.root.matrixWorld.clone().invert(); const eyeL = gc.eye.clone().applyMatrix4(inv);
    const f = new T.Vector3(FG.fretWireX(sp, 2.5), sp.neckCenterY, FG.fretboardZ(sp, FG.fretWireX(sp, 2.5), sp.neckCenterY)).applyMatrix4(gc.guitarMount.matrixWorld).applyMatrix4(inv);
    const n = new T.Vector3(0, 0, 1).transformDirection(gc.guitarMount.matrixWorld).transformDirection(inv);
    res.push(`live eye ${eyeL.toArray().map((x) => x.toFixed(3))} f25 ${f.toArray().map((x) => x.toFixed(3))} n ${n.toArray().map((x) => x.toFixed(3))} sight ${(Math.asin(eyeL.clone().sub(f).normalize().dot(n)) * 57.2958).toFixed(2)}`);
    const p = gc.hold.atRest(() => gc.hold.pointOnBody(gc.root, sp, held.wear, FG.fretWireX(sp, 2.5), sp.neckCenterY, FG.fretboardZ(sp, FG.fretWireX(sp, 2.5), sp.neckCenterY), new T.Vector3()));
    res.push(`atRest f25 ${p.toArray().map((x) => x.toFixed(3))} n ${new T.Vector3(0, 0, 1).applyQuaternion(held.wear.attitude).toArray().map((x) => x.toFixed(3))}`);
    res.push('pivot rot ' + gc.guitarPivot.rotation.toArray().slice(0, 3).map((x) => (+x).toFixed(3)) + ' pivot pos ' + gc.guitarPivot.position.toArray().map((x) => x.toFixed(3)) + ' head steady ' + gc.steadyHead.toArray().map((x) => x.toFixed(3)));
    return res;
  });
  console.log(out.join('\n')); console.log(errors.filter((e) => !/404/.test(e)).slice(0, 3));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
