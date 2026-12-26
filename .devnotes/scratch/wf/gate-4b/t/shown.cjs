// What the lead's fretting hand shows for each of the 20 bank chords in first person (own grip, borrowed from the strapped
// stance, simpler fingering, idle hand), with reach, wrist angles and hand-off-place while standing/walking/running; and the
// first-person geometry. Harness. usage: node shown.cjs PORT chars guitars [gazeJson]
const { openHarness } = require('./h.cjs');
(async () => {
  const port = +process.argv[2] || 5184; const chars = (process.argv[3] || 'alex,devon,chloe,maya').split(','); const guitars = (process.argv[4] || 'strat,sunburst,ibanez,acoustic,12string,classical,bass').split(','); const gaze = JSON.parse(process.argv[5] || '{"pitch":-46,"turn":25,"fov":70}');
  const { browser, page, errors } = await openHarness(port, { chars });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  for (const ch of chars) {
    const out = await page.evaluate(({ ch, guitars, gaze }) => {
      const H = window.H, M = window.M, T = H.THREE, FG = H.FG; const ctx = M.make(ch, guitars[0]); const gc = ctx.gc; M.step(ctx, 10);
      const root = gc.root; const mount = gc.guitarMount; const hold = gc.hold; const fh = hold.frettingHand;
      gc.setGaze(gaze.pitch * Math.PI / 180, gaze.turn * Math.PI / 180);
      const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const deg = (r) => Math.round(r * 180 / Math.PI);
      const reach = (a) => { const s = a.upper.getWorldPosition(new T.Vector3()), e = a.fore.getWorldPosition(new T.Vector3()), h = a.hand.getWorldPosition(new T.Vector3()); return s.distanceTo(h) / (s.distanceTo(e) + e.distanceTo(h)); };
      const off = () => new T.Vector3().copy(fh.current.wrist).applyMatrix4(mount.matrixWorld).distanceTo(fh.arm.hand.getWorldPosition(new T.Vector3())) * 1000;
      const rows = [];
      for (const gid of guitars) { if (gid !== ctx.guitarId) M.setGuitar(ctx, gid); const spec = ctx.spec;
        gc.setFirstPerson(false); M.step(ctx, 30); const strappedFell = [];
        const stances = () => [...hold.stances.get(spec).values()];
        for (const c of chords) { gc.triggerStrum('down', c.frets); M.step(ctx, 6); const mem = fh.memories.get(stances()[0]); const k = mem.held.get(gc.holdState.fingering); if (!(k && k.wrist)) strappedFell.push(c.name); M.step(ctx, 8); }
        gc.setFirstPerson(true); M.step(ctx, 40);
        const st = stances(); const strapped = st[0], watched = st[1]; const lent = fh.memories.get(strapped), mem = fh.memories.get(watched);
        const kinds = { own: 0, borrowed: 0, simpler: 0, idle: 0 }; const who = []; let rMax = 0, flexMax = -999, flexMin = 999, devMax = 0, offMax = 0, flexWho = '';
        for (const c of chords) { gc.triggerStrum('down', c.frets); M.step(ctx, 8); const f = gc.holdState.fingering; const k = mem.held.get(f); let kind = 'own';
          if (k && k.wrist) { if (lent.held.get(f) === k) kind = 'borrowed'; } else { let g = k, guard = 0; while (g && !g.wrist && g.placements && g.placements.length && guard++ < 5) g = mem.held.get(g); kind = g && g.wrist ? 'simpler' : 'idle'; }
          kinds[kind]++; if (kind !== 'own') who.push(c.name + ':' + kind); M.step(ctx, 12); const w = M.wrist(ctx); const r = reach(hold.leftArm); rMax = Math.max(rMax, r); const fl = deg(w.flex); if (fl > flexMax) { flexMax = fl; flexWho = c.name; } flexMin = Math.min(flexMin, fl); devMax = Math.max(devMax, Math.abs(deg(w.deviation))); offMax = Math.max(offMax, off()); }
        let offWalk = 0, offRun = 0, offJump = 0;
        for (const frets of [[1, 1, 2, 3, 3, 1], [0, 0, 1, 2, 2, 0], chords[chords.length - 1].frets]) { gc.triggerStrum('down', frets); M.step(ctx, 20); for (let i = 0; i < 50; i++) { M.step(ctx, 1, 0.5, false); if (i > 12) offWalk = Math.max(offWalk, off()); } for (let i = 0; i < 50; i++) { M.step(ctx, 1, 1, true); if (i > 12) offRun = Math.max(offRun, off()); } M.step(ctx, 20); gc.triggerRockJump(frets); for (let i = 0; i < 60; i++) { M.step(ctx, 1); if (i > 12) offJump = Math.max(offJump, off()); } }
        gc.triggerStrum('down', [0, 1, 0, 2, 3, -1]); M.step(ctx, 24); root.updateMatrixWorld(true);
        const eye = gc.eye.clone(); const heading = root.rotation.y + gaze.turn * Math.PI / 180, p = gaze.pitch * Math.PI / 180;
        const cam = new T.PerspectiveCamera(gaze.fov, 1.6, 0.03, 100); cam.position.copy(eye); cam.lookAt(eye.x + Math.sin(heading) * Math.cos(p), eye.y + Math.sin(p), eye.z + Math.cos(heading) * Math.cos(p)); cam.updateMatrixWorld(true);
        const G = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(mount.matrixWorld); const wx = (n) => FG.fretWireX(spec, n);
        const f3 = G(wx(2.5), spec.neckCenterY, spec.stringZ), nut = G(spec.nutX, spec.neckCenterY, spec.stringZ), pick = G(spec.pickupX, spec.neckCenterY, spec.stringZ), bridge = G(spec.bridgeX, spec.neckCenterY, spec.stringZ);
        const n = new T.Vector3(0, 0, 1).transformDirection(mount.matrixWorld); const sight = Math.asin(-f3.clone().sub(eye).normalize().dot(n)) * 180 / Math.PI;
        const P = (q) => { const v = q.clone().project(cam); return v.x.toFixed(2) + ',' + v.y.toFixed(2); };
        const faceUp = new T.Euler().setFromQuaternion(gc.watchedHolds.get(spec).wear.attitude, 'ZYX').x;
        rows.push(`${ch.slice(0, 2)} ${gid.slice(0, 6).padEnd(6)} tip ${faceUp.toFixed(2)} own ${kinds.own} borrowed ${kinds.borrowed} simpler ${kinds.simpler} idle ${kinds.idle} [${who.join(' ')}] strapped falls back: [${strappedFell.join(' ')}] | sight ${sight.toFixed(1)} nut ${P(nut)} f3 ${P(f3)} pick ${P(pick)} rh ${P(hold.rightArm.hand.getWorldPosition(new T.Vector3()))} | reachL ${rMax.toFixed(3)} flex ${flexMin}..${flexMax} (${flexWho}) dev ${devMax} off ${offMax.toFixed(1)} walk ${offWalk.toFixed(1)} run ${offRun.toFixed(1)} jump ${offJump.toFixed(1)} | reachR ${reach(hold.rightArm).toFixed(3)} eye-nut ${eye.distanceTo(nut).toFixed(3)} eye-f3 ${eye.distanceTo(f3).toFixed(3)} eye-bridge ${eye.distanceTo(bridge).toFixed(3)}`);
      }
      return rows;
    }, { ch, guitars, gaze });
    for (const r of out) console.log(r);
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
