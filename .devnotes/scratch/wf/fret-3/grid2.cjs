// Second grid: the real first-person path of the lead (setFirstPerson, eye, arms posed) with the watched wear replaced.
// usage: node grid2.cjs PORT char guitar gazeJson gridJson
const { openHarness } = require('./h.cjs');
(async () => {
  const port = +process.argv[2] || 5184; const ch = process.argv[3] || 'alex'; const guitar = process.argv[4] || 'strat'; const gaze = JSON.parse(process.argv[5] || '{"pitch":-42,"turn":28,"fov":68}');
  const grid = JSON.parse(process.argv[6]);
  const { browser, page, errors } = await openHarness(port, { chars: [ch] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(({ ch, guitar, gaze, grid }) => {
    const H = window.H, M = window.M, T = H.THREE, FG = H.FG; const ctx = M.make(ch, guitar); const gc = ctx.gc; M.step(ctx, 10);
    const root = gc.root; const spec = ctx.spec; const mount = gc.guitarMount; const hold = gc.hold;
    const hang = hold.hangGuitar.bind(hold), fs = hold.frettingStance.bind(hold); let W = null;
    hold.hangGuitar = (r, p, m, s) => hang(r, p, m, s, W); hold.frettingStance = (r, s) => fs(r, s, W);
    gc.setFirstPerson(true); gc.setGaze(gaze.pitch * Math.PI / 180, gaze.turn * Math.PI / 180);
    const rows = []; const F = [1, 1, 2, 3, 3, 1], C = [0, 1, 0, 2, 3, -1];
    const reach = (a) => { const s = a.upper.getWorldPosition(new T.Vector3()), e = a.fore.getWorldPosition(new T.Vector3()), h = a.hand.getWorldPosition(new T.Vector3()); return +(s.distanceTo(h) / (s.distanceTo(e) + e.distanceTo(h))).toFixed(3); };
    for (const face of grid.face) for (const fwd of grid.fwd) for (const rise of grid.rise) for (const lift of grid.lift) for (const away of grid.away) {
      W = { attitude: new T.Quaternion().setFromEuler(new T.Euler(face, fwd, rise, 'ZYX')), lift, away };
      gc.triggerStrum('down', F); M.step(ctx, 40);
      const fh = hold.frettingHand; const offF = new T.Vector3().copy(fh.current.wrist).applyMatrix4(mount.matrixWorld).distanceTo(fh.arm.hand.getWorldPosition(new T.Vector3())); const reachF = reach(hold.leftArm);
      const stance = fs(root, spec, W); const mem = fh.memories.get(stance); const fing = gc.holdState.fingering; const k = mem && mem.held.get(fing); const fOk = !!(k && k.wrist);
      gc.triggerStrum('down', C); M.step(ctx, 40); const reachC = reach(hold.leftArm); const reachR = reach(hold.rightArm);
      root.updateMatrixWorld(true);
      const eye = gc.eye.clone(); const heading = root.rotation.y + gaze.turn * Math.PI / 180, p = gaze.pitch * Math.PI / 180;
      const cam = new T.PerspectiveCamera(gaze.fov, 1.6, 0.03, 100); cam.position.copy(eye); cam.lookAt(eye.x + Math.sin(heading) * Math.cos(p), eye.y + Math.sin(p), eye.z + Math.cos(heading) * Math.cos(p)); cam.updateMatrixWorld(true);
      const G = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(mount.matrixWorld); const wx = (n) => FG.fretWireX(spec, n);
      const f3 = G(wx(2.5), spec.neckCenterY, spec.stringZ), nut = G(spec.nutX, spec.neckCenterY, spec.stringZ), pick = G(spec.pickupX, spec.neckCenterY, spec.stringZ), headTip = G(spec.length / 2, spec.neckCenterY, spec.stringZ);
      const n = new T.Vector3(0, 0, 1).transformDirection(mount.matrixWorld); const sight = Math.asin(-f3.clone().sub(eye).normalize().dot(n)) * 180 / Math.PI;
      const P = (q) => { const v = q.clone().project(cam); return [+v.x.toFixed(2), +v.y.toFixed(2)]; };
      const lh = hold.leftArm.hand.getWorldPosition(new T.Vector3()), rh = hold.rightArm.hand.getWorldPosition(new T.Vector3());
      rows.push({ face, fwd, rise, lift, away, sight: +sight.toFixed(1), nut: P(nut), f3: P(f3), pick: P(pick), headTip: P(headTip), lh: P(lh), rh: P(rh), reachF, reachC, reachR, fOk, offMm: +(offF * 1000).toFixed(1), dF3: +eye.distanceTo(f3).toFixed(3), dPick: +eye.distanceTo(pick).toFixed(3), dNut: +eye.distanceTo(nut).toFixed(3) });
    }
    return rows;
  }, { ch, guitar, gaze, grid });
  const score = (r) => Math.min(r.sight, 36) + 40 * Math.min(0, r.pick[1] + 0.82) + 40 * Math.min(0, r.rh[1] + 0.9) + 300 * Math.min(0, 0.9 - r.reachR) + 40 * Math.min(0, 0.88 - Math.abs(r.nut[0])) + 40 * Math.min(0, 0.85 - r.nut[1]) - (r.fOk ? 0 : 20);
  out.sort((a, b) => score(b) - score(a));
  for (const r of out.slice(0, +(process.argv[7] || 16))) console.log(score(r).toFixed(1), JSON.stringify(r));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
