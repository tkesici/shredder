// Grid over ways of wearing the guitar for first person: sight angle, framing and reach (harness, no rendering).
const { openHarness } = require('./h.cjs');
(async () => {
  const port = +process.argv[2] || 5184; const ch = process.argv[3] || 'alex'; const guitar = process.argv[4] || 'strat'; const gaze = JSON.parse(process.argv[5] || '{"pitch":-42,"turn":25,"fov":68}');
  const grid = JSON.parse(process.argv[6] || '{"face":[-0.7,-0.85,-1.0],"fwd":[-0.1,0.1,0.3],"rise":[0.3,0.45,0.6],"lift":[0.05,0.12,0.18],"away":[0,0.06]}');
  const { browser, page } = await openHarness(port, { chars: [ch] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(({ ch, guitar, gaze, grid }) => {
    const H = window.H, M = window.M, T = H.THREE, FG = H.FG; const ctx = M.make(ch, guitar); const gc = ctx.gc; M.step(ctx, 10);
    const root = gc.root; const spec = ctx.spec; const mount = gc.guitarMount; const hold = gc.hold; const head = gc.model.getObjectByName('Head');
    const rows = [];
    const armL = hold.leftArm, armR = hold.rightArm; const len = (a) => { const s = a.upper.getWorldPosition(new T.Vector3()), e = a.fore.getWorldPosition(new T.Vector3()), h = a.hand.getWorldPosition(new T.Vector3()); return s.distanceTo(e) + e.distanceTo(h); };
    const lenL = len(armL), lenR = len(armR);
    for (const face of grid.face) for (const fwd of grid.fwd) for (const rise of grid.rise) for (const lift of grid.lift) for (const away of grid.away) {
      const W = { attitude: new T.Quaternion().setFromEuler(new T.Euler(face, fwd, rise, 'ZYX')), lift, away };
      gc.guitarPivot.rotation.set(0, 0, 0); root.updateMatrixWorld(true);
      hold.hangGuitar(root, gc.guitarPivot, mount, spec, W); gc.guitarPivot.updateMatrixWorld(true);
      const hp = head.getWorldPosition(new T.Vector3());
      const yaw = gaze.turn * Math.PI / 180, pitch = gaze.pitch * Math.PI / 180; const q = new T.Quaternion().setFromEuler(new T.Euler(-pitch, yaw, 0, 'YXZ'));
      const eye = hp.clone().add(new T.Vector3(0, 0.09, 0.17).applyQuaternion(q));
      const cam = new T.PerspectiveCamera(gaze.fov, 1.6, 0.03, 100); cam.position.copy(eye); cam.lookAt(eye.clone().add(new T.Vector3(0, 0, 1).applyQuaternion(q))); cam.updateMatrixWorld(true);
      const G = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(mount.matrixWorld);
      const wx = (n) => FG.fretWireX(spec, n);
      const f3 = G(wx(2.5), spec.neckCenterY, spec.stringZ), nut = G(spec.nutX, spec.neckCenterY, spec.stringZ), pick = G(spec.pickupX, spec.neckCenterY, spec.stringZ), f1 = G(wx(0.7), spec.neckCenterY - FG.neckHalfWidth(spec, wx(1)), spec.stringZ - 0.02), tail = G(-spec.length / 2, -spec.lowerBoutY, spec.frontZ);
      const n = new T.Vector3(0, 0, 1).transformDirection(mount.matrixWorld);
      const sight = Math.asin(-f3.clone().sub(eye).normalize().dot(n)) * 180 / Math.PI; const sightN = Math.asin(-nut.clone().sub(eye).normalize().dot(n)) * 180 / Math.PI;
      const P = (p) => { const v = p.clone().project(cam); return [+v.x.toFixed(2), +v.y.toFixed(2)]; };
      const shL = armL.upper.getWorldPosition(new T.Vector3()), shR = armR.upper.getWorldPosition(new T.Vector3());
      rows.push({ face, fwd, rise, lift, away, sight: +sight.toFixed(1), sightNut: +sightN.toFixed(1), nut: P(nut), f3: P(f3), pick: P(pick), tail: P(tail), reachF1: +(shL.distanceTo(f1) / lenL).toFixed(3), reachPick: +(shR.distanceTo(pick) / lenR).toFixed(3), dF3: +eye.distanceTo(f3).toFixed(3), dPick: +eye.distanceTo(pick).toFixed(3), f3c: f3.clone().sub(root.position).toArray().map((x) => +x.toFixed(2)), pickc: pick.clone().sub(root.position).toArray().map((x) => +x.toFixed(2)), eye: eye.clone().sub(root.position).toArray().map((x) => +x.toFixed(2)) });
    }
    return rows;
  }, { ch, guitar, gaze, grid });
  const score = (r) => Math.min(r.sight, 40) + 40 * Math.min(0, r.pick[1] + 0.8) + 40 * Math.min(0, 0.86 - r.reachF1) * 10 + 40 * Math.min(0, 0.85 - Math.abs(r.nut[0])) + 40 * Math.min(0, 0.85 - r.nut[1]);
  out.sort((a, b) => score(b) - score(a));
  for (const r of out.slice(0, +(process.argv[7] || 14))) console.log(score(r).toFixed(1), JSON.stringify(r));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
