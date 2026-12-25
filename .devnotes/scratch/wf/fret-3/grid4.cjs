// Fourth grid: the watched wear with the strapped fingerings. Per candidate: arm reach and wrist angles over the 20 bank
// chords, hand off its place while walking/running, picking reach, sight angle, framing.
// usage: node grid4.cjs PORT char guitars gazeJson listJson
const { openHarness } = require('./h.cjs');
(async () => {
  const port = +process.argv[2] || 5184; const ch = process.argv[3] || 'alex'; const guitars = (process.argv[4] || 'strat').split(','); const gaze = JSON.parse(process.argv[5] || '{"pitch":-46,"turn":25,"fov":70}');
  const list = JSON.parse(process.argv[6]);
  const { browser, page, errors } = await openHarness(port, { chars: [ch] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(({ ch, guitars, gaze, list }) => {
    const H = window.H, M = window.M, T = H.THREE, FG = H.FG; const ctx = M.make(ch, guitars[0]); const gc = ctx.gc; M.step(ctx, 10);
    const root = gc.root; const mount = gc.guitarMount; const hold = gc.hold;
    const hang = hold.hangGuitar.bind(hold); let W = null;
    hold.hangGuitar = (r, p, m, s, wear, toward, share) => hang(r, p, m, s, wear, W || toward, share);
    gc.setGaze(gaze.pitch * Math.PI / 180, gaze.turn * Math.PI / 180);
    const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const deg = (r) => Math.round(r * 180 / Math.PI);
    const reach = (a) => { const s = a.upper.getWorldPosition(new T.Vector3()), e = a.fore.getWorldPosition(new T.Vector3()), h = a.hand.getWorldPosition(new T.Vector3()); return s.distanceTo(h) / (s.distanceTo(e) + e.distanceTo(h)); };
    const off = () => { const fh = hold.frettingHand; return new T.Vector3().copy(fh.current.wrist).applyMatrix4(mount.matrixWorld).distanceTo(fh.arm.hand.getWorldPosition(new T.Vector3())) * 1000; };
    const rows = [];
    for (const gid of guitars) { if (gid !== ctx.guitarId) M.setGuitar(ctx, gid); const spec = ctx.spec;
      // strapped reference
      gc.setFirstPerson(false); M.step(ctx, 30); const ref = { flex: [], dev: [] }; for (const c of chords) { gc.triggerStrum('down', c.frets); M.step(ctx, 22); const w = M.wrist(ctx); ref.flex.push(deg(w.flex)); ref.dev.push(deg(w.deviation)); }
      for (const c of list) {
        W = { attitude: new T.Quaternion().setFromEuler(new T.Euler(c.face, c.fwd, c.rise, 'ZYX')), lift: c.lift, away: c.away, raisePerBodyDepth: c.raise || 0, frettingElbow: new T.Vector3().fromArray(c.pole || [0.5, -0.8, -0.35]) };
        gc.setFirstPerson(true); M.step(ctx, 40);
        let rMax = 0, rMin = 9, flexMin = 999, flexMax = -999, devMin = 999, devMax = -999, offMax = 0, rWho = '', fWho = '';
        for (const chord of chords) { gc.triggerStrum('down', chord.frets); M.step(ctx, 14); const w = M.wrist(ctx); const r = reach(hold.leftArm); if (r > rMax) { rMax = r; rWho = chord.name; } rMin = Math.min(rMin, r); const f = deg(w.flex), d = deg(w.deviation); if (f > flexMax) { flexMax = f; fWho = chord.name; } flexMin = Math.min(flexMin, f); devMin = Math.min(devMin, d); devMax = Math.max(devMax, d); offMax = Math.max(offMax, off()); }
        // walking and running with F, E, G5 (High), C
        let offWalk = 0, offRun = 0, rWalk = 0;
        for (const frets of [[1, 1, 2, 3, 3, 1], chords[chords.length - 1].frets]) { gc.triggerStrum('down', frets); M.step(ctx, 22); for (let i = 0; i < 50; i++) { M.step(ctx, 1, 0.5, false); if (i > 12) { offWalk = Math.max(offWalk, off()); rWalk = Math.max(rWalk, reach(hold.leftArm)); } } for (let i = 0; i < 50; i++) { M.step(ctx, 1, 1, true); if (i > 12) offRun = Math.max(offRun, off()); } M.step(ctx, 25); }
        gc.triggerStrum('down', [0, 1, 0, 2, 3, -1]); M.step(ctx, 24); root.updateMatrixWorld(true);
        const eye = gc.eye.clone(); const heading = root.rotation.y + gaze.turn * Math.PI / 180, p = gaze.pitch * Math.PI / 180;
        const cam = new T.PerspectiveCamera(gaze.fov, 1.6, 0.03, 100); cam.position.copy(eye); cam.lookAt(eye.x + Math.sin(heading) * Math.cos(p), eye.y + Math.sin(p), eye.z + Math.cos(heading) * Math.cos(p)); cam.updateMatrixWorld(true);
        const G = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(mount.matrixWorld); const wx = (n) => FG.fretWireX(spec, n);
        const f3 = G(wx(2.5), spec.neckCenterY, spec.stringZ), nut = G(spec.nutX, spec.neckCenterY, spec.stringZ), pick = G(spec.pickupX, spec.neckCenterY, spec.stringZ), bridge = G(spec.bridgeX, spec.neckCenterY, spec.stringZ);
        const n = new T.Vector3(0, 0, 1).transformDirection(mount.matrixWorld); const sight = Math.asin(-f3.clone().sub(eye).normalize().dot(n)) * 180 / Math.PI;
        const P = (q) => { const v = q.clone().project(cam); return [+v.x.toFixed(2), +v.y.toFixed(2)]; };
        rows.push({ g: gid, n: c.n, sight: +sight.toFixed(1), nut: P(nut), f3: P(f3), pick: P(pick), rh: P(hold.rightArm.hand.getWorldPosition(new T.Vector3())), rL: [+rMin.toFixed(2), +rMax.toFixed(3), rWho], rLwalk: +rWalk.toFixed(3), flex: [flexMin, flexMax, fWho], dev: [devMin, devMax], refFlex: [Math.min(...ref.flex), Math.max(...ref.flex)], refDev: [Math.min(...ref.dev), Math.max(...ref.dev)], off: +offMax.toFixed(1), offWalk: +offWalk.toFixed(1), offRun: +offRun.toFixed(1), rR: +reach(hold.rightArm).toFixed(3), dNut: +eye.distanceTo(nut).toFixed(3), dF3: +eye.distanceTo(f3).toFixed(3), dBridge: +eye.distanceTo(bridge).toFixed(3) });
      }
      W = null;
    }
    return rows;
  }, { ch, guitars, gaze, list });
  for (const r of out) console.log(ch.slice(0, 2), r.g.slice(0, 6).padEnd(6), r.n.padEnd(3), 'sight', r.sight, 'nut', r.nut.join(','), 'f3', r.f3.join(','), 'pick', r.pick.join(','), 'rh', r.rh.join(','), '| rL', r.rL.join(' '), 'walk', r.rLwalk, 'off', r.off, r.offWalk, r.offRun, '| flex', r.flex.join(' '), 'dev', r.dev.join(' '), 'ref', r.refFlex.join(' '), '/', r.refDev.join(' '), '| rR', r.rR, 'd', r.dNut, r.dF3, r.dBridge);
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
