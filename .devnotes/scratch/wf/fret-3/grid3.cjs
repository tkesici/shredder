// Third grid: per candidate watched wear, how many of the 20 bank chords the hand really holds, plus sight angle, framing, reach.
// usage: node grid3.cjs PORT char guitar gazeJson gridJson|listJson [rows]
const { openHarness } = require('./h.cjs');
(async () => {
  const port = +process.argv[2] || 5184; const ch = process.argv[3] || 'alex'; const guitars = (process.argv[4] || 'strat').split(','); const guitar = guitars[0]; const gaze = JSON.parse(process.argv[5] || '{"pitch":-46,"turn":25,"fov":70}');
  const grid = JSON.parse(process.argv[6]);
  const { browser, page, errors } = await openHarness(port, { chars: [ch] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(({ ch, guitar, guitars, gaze, grid }) => {
    const H = window.H, M = window.M, T = H.THREE, FG = H.FG; const ctx = M.make(ch, guitar); const gc = ctx.gc; M.step(ctx, 10);
    const root = gc.root; const mount = gc.guitarMount; const hold = gc.hold;
    const hang = hold.hangGuitar.bind(hold), fs = hold.frettingStance.bind(hold); let W = null; let strapped = null;
    hold.hangGuitar = (r, p, m, s, wear, toward, share) => { strapped = wear; return hang(r, p, m, s, wear, W, share); }; hold.frettingStance = (r, s, wear) => fs(r, s, wear === strapped || strapped === null ? wear : W);
    gc.setFirstPerson(true); gc.setGaze(gaze.pitch * Math.PI / 180, gaze.turn * Math.PI / 180);
    const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power];
    const reach = (a) => { const s = a.upper.getWorldPosition(new T.Vector3()), e = a.fore.getWorldPosition(new T.Vector3()), h = a.hand.getWorldPosition(new T.Vector3()); return +(s.distanceTo(h) / (s.distanceTo(e) + e.distanceTo(h))).toFixed(3); };
    const list = Array.isArray(grid) ? grid : []; if (!Array.isArray(grid)) for (const face of grid.face) for (const fwd of grid.fwd) for (const rise of grid.rise) for (const lift of grid.lift) for (const away of grid.away) for (const pole of (grid.pole || [[0.5, -0.8, -0.35]])) list.push({ face, fwd, rise, lift, away, pole });
    const rows = [];
    for (const gid of guitars) { if (gid !== ctx.guitarId) M.setGuitar(ctx, gid);
    const spec = ctx.spec;
    for (const c of list) {
      W = { attitude: new T.Quaternion().setFromEuler(new T.Euler(c.face, c.fwd, c.rise, 'ZYX')), lift: c.lift, away: c.away, raisePerBodyDepth: c.raise || 0 };
      M.step(ctx, 30); const stance = fs(root, spec, W); const fh = hold.frettingHand; const fell = []; let maxReachL = 0, wristMax = 0;
      for (const chord of chords) { gc.triggerStrum('down', chord.frets); M.step(ctx, 3); const mem = fh.memories.get(stance); let f = gc.holdState.fingering; let hops = 0; let sh = 'own'; let guard = 0; while (f && f.placements.length && guard++ < 6) { const k = mem.held.get(f); if (k === undefined) { M.step(ctx, 2); continue; } if (k && k.wrist) break; f = k; hops++; sh = f && f.placements.length ? 'simpler' : 'IDLE'; } if (sh !== 'own') fell.push(chord.name + ':' + sh); M.step(ctx, 12); maxReachL = Math.max(maxReachL, reach(hold.leftArm)); wristMax = Math.max(wristMax, Math.abs(M.wrist ? 0 : 0)); }
      gc.triggerStrum('down', [0, 1, 0, 2, 3, -1]); M.step(ctx, 20); root.updateMatrixWorld(true);
      const eye = gc.eye.clone(); const heading = root.rotation.y + gaze.turn * Math.PI / 180, p = gaze.pitch * Math.PI / 180;
      const cam = new T.PerspectiveCamera(gaze.fov, 1.6, 0.03, 100); cam.position.copy(eye); cam.lookAt(eye.x + Math.sin(heading) * Math.cos(p), eye.y + Math.sin(p), eye.z + Math.cos(heading) * Math.cos(p)); cam.updateMatrixWorld(true);
      const G = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(mount.matrixWorld); const wx = (n) => FG.fretWireX(spec, n);
      const f3 = G(wx(2.5), spec.neckCenterY, spec.stringZ), nut = G(spec.nutX, spec.neckCenterY, spec.stringZ), pick = G(spec.pickupX, spec.neckCenterY, spec.stringZ), bridge = G(spec.bridgeX, spec.neckCenterY, spec.stringZ);
      const n = new T.Vector3(0, 0, 1).transformDirection(mount.matrixWorld); const sight = Math.asin(-f3.clone().sub(eye).normalize().dot(n)) * 180 / Math.PI;
      const P = (q) => { const v = q.clone().project(cam); return [+v.x.toFixed(2), +v.y.toFixed(2)]; };
      rows.push(Object.assign({ g: gid }, c, { fell: fell.length, fellWho: fell.join(' '), sight: +sight.toFixed(1), nut: P(nut), f3: P(f3), pick: P(pick), rh: P(hold.rightArm.hand.getWorldPosition(new T.Vector3())), reachLmax: maxReachL, reachR: reach(hold.rightArm), dNut: +eye.distanceTo(nut).toFixed(3), dF3: +eye.distanceTo(f3).toFixed(3), dBridge: +eye.distanceTo(bridge).toFixed(3) }));
    } }
    return rows;
  }, { ch, guitar, guitars, gaze, grid });
  const score = (r) => -12 * r.fell + Math.min(r.sight, 34) + 40 * Math.min(0, r.pick[1] + 0.85) + 20 * Math.min(0, 1.0 - r.rh[0]) + 300 * Math.min(0, 0.93 - r.reachR) + 40 * Math.min(0, 0.9 - Math.abs(r.nut[0])) + 40 * Math.min(0, 0.85 - r.nut[1]);
  if (guitars.length === 1) out.sort((a, b) => score(b) - score(a));
  for (const r of out.slice(0, +(process.argv[7] || 16))) console.log(ch, score(r).toFixed(1), JSON.stringify(r));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
