// Wear exploration in the harness. Per char x guitar x candidate wear (first person): picking reach and tip error at the
// treble and bass extremes (standing, walking, running), fretting hand kinds / reach / wrist flexion, and raw geometry in the
// root's space (eye, nut, fret 2.5, pick point, right knuckle, fretboard normal) as JSON for offline framing and sight sums.
// usage: node explore.cjs PORT chars guitars candidatesJson [quick]
const { openHarness } = require('../fret-3/h.cjs');
(async () => {
  const port = +process.argv[2]; const chars = process.argv[3].split(','); const guitars = process.argv[4].split(','); const list = JSON.parse(process.argv[5]); const quick = process.argv[6] === 'quick';
  const { browser, page, errors } = await openHarness(port, { chars });
  await page.addScriptTag({ path: __dirname + '/../fret-3/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/../fret-3/fh_lib.js' }); await page.addScriptTag({ path: __dirname + '/pk_page.js' });
  for (const ch of chars) {
    const rows = await page.evaluate(({ ch, guitars, list, quick }) => {
      const H = window.H, M = window.M, PK = window.PK, T = H.THREE, FG = H.FG; const ctx = M.make(ch, guitars[0]); const gc = ctx.gc; M.step(ctx, 10);
      const root = gc.root, mount = gc.guitarMount, hold = gc.hold, fh = hold.frettingHand; const out = [];
      const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const deg = (r) => Math.round(r * 180 / Math.PI);
      const reachL = () => { const a = hold.leftArm; const s = a.upper.getWorldPosition(new T.Vector3()), e = a.fore.getWorldPosition(new T.Vector3()), h = a.hand.getWorldPosition(new T.Vector3()); return s.distanceTo(h) / (s.distanceTo(e) + e.distanceTo(h)); };
      gc.pickMesh.geometry.computeBoundingBox(); const tipLocal = new T.Vector3(0, gc.pickMesh.geometry.boundingBox.min.y, 0);
      const tip = () => { root.updateMatrixWorld(true); gc.pickMesh.updateWorldMatrix(true, false); return tipLocal.clone().applyMatrix4(gc.pickMesh.matrixWorld).applyMatrix4(mount.matrixWorld.clone().invert()); };
      for (const gid of guitars) { if (gid !== ctx.guitarId) M.setGuitar(ctx, gid); const sp = ctx.spec;
        gc.setFirstPerson(false); M.step(ctx, 20); gc.watchedHolds.delete(sp); const held0 = gc.watched(sp); const base = held0.wear; const baseTip = new T.Euler().setFromQuaternion(base.attitude, 'ZYX');
        for (const c of list) {
          const face = c.face === undefined ? baseTip.x : c.face;
          const W = { attitude: new T.Quaternion().setFromEuler(new T.Euler(face, c.fwd === undefined ? 0.2 : c.fwd, c.rise === undefined ? 0.45 : c.rise, 'ZYX')), lift: c.lift, away: c.away, raisePerBodyDepth: 0, frettingElbow: base.frettingElbow, gripsFrom: base.gripsFrom };
          gc.setFirstPerson(false); M.step(ctx, 25); const heldNow = c.derived ? held0 : { wear: W, gaze: held0.gaze }; gc.watchedHolds.set(sp, heldNow); const Wn = heldNow.wear; gc.setGaze(heldNow.gaze.pitch, heldNow.gaze.turn); gc.setFirstPerson(true); M.step(ctx, 30);
          const gs = new T.Vector3().setFromMatrixScale(mount.matrixWorld).x * 1000; const nC = PK.G.courses(sp);
          const yT = PK.G.y(sp, nC - 1, sp.pickupX) - sp.neckCenterY - 0.015, yB = PK.G.y(sp, 0, sp.pickupX) - sp.neckCenterY + 0.007;
          const pk = { errT: 0, errB: 0, rT: 0, rB: 0, errTw: 0, errTr: 0 };
          const err = (a) => { const p = tip(); return Math.max(Math.abs(p.y - sp.neckCenterY - a) * gs, Math.abs(p.z - sp.stringZ) * gs); };
          gc.pickStroke.keys = 0; gc.pickStroke.lift = 0;
          gc.pickStroke.across = yB; M.step(ctx, 3); pk.errB = err(yB); pk.rB = PK.reachR(ctx);
          gc.pickStroke.across = yT; M.step(ctx, 3); pk.errT = err(yT); pk.rT = PK.reachR(ctx);
          for (let i = 0; i < 40; i++) { M.step(ctx, 1, 0.5, false); if (i > 10) pk.errTw = Math.max(pk.errTw, err(yT)); }
          for (let i = 0; i < 40; i++) { M.step(ctx, 1, 1, true); if (i > 10) pk.errTr = Math.max(pk.errTr, err(yT)); }
          M.step(ctx, 20); gc.pickStroke.rest(sp);
          // fretting hand
          const st = [...hold.stances.get(sp).entries()]; const strapped = st.find(([w]) => w === base.gripsFrom)[1], watched = hold.stances.get(sp).get(Wn); const lent = fh.memories.get(strapped), mem = fh.memories.get(watched);
          const kinds = { own: 0, borrowed: 0, simpler: 0, idle: 0 }; const who = []; let rMax = 0, flexMax = -999, flexWho = '', over80 = 0;
          for (const chd of (quick ? chords.filter((_, i) => [0, 7, 8, 9, 13, 19].includes(i)) : chords)) { gc.triggerStrum('down', chd.frets); M.step(ctx, 8); const f = gc.holdState.fingering; const k = mem.held.get(f); let kind = 'own';
            if (k && k.wrist) { if (lent.held.get(f) === k) kind = 'borrowed'; } else { let g = k, guard = 0; while (g && !g.wrist && g.placements && g.placements.length && guard++ < 5) g = mem.held.get(g); kind = g && g.wrist ? 'simpler' : 'idle'; }
            kinds[kind]++; if (kind !== 'borrowed') who.push(chd.name + ':' + kind); M.step(ctx, 12); const w = M.wrist(ctx); rMax = Math.max(rMax, reachL()); const fl = deg(w.flex); if (fl > 80) over80++; if (fl > flexMax) { flexMax = fl; flexWho = chd.name; } }
          gc.triggerStrum('down', [0, 1, 0, 2, 3, -1]); M.step(ctx, 30); root.updateMatrixWorld(true);
          const inv = root.matrixWorld.clone().invert(); const R = (v) => v.clone().applyMatrix4(inv).toArray().map((x) => +x.toFixed(4)); const Gp = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(mount.matrixWorld);
          const n = new T.Vector3(0, 0, 1).transformDirection(mount.matrixWorld).transformDirection(inv).toArray().map((x) => +x.toFixed(4));
          const ra = hold.rightArm; const la = hold.leftArm;
          const geo = { eye: R(gc.eye), nut: R(Gp(sp.nutX, sp.neckCenterY, FG.fretboardZ(sp, sp.nutX, sp.neckCenterY))), f1: R(Gp(FG.fretWireX(sp, 0.5), sp.neckCenterY, FG.fretboardZ(sp, FG.fretWireX(sp, 0.5), sp.neckCenterY))), f25: R(Gp(FG.fretWireX(sp, 2.5), sp.neckCenterY, FG.fretboardZ(sp, FG.fretWireX(sp, 2.5), sp.neckCenterY))), pick: R(Gp(sp.pickupX, sp.neckCenterY, sp.stringZ)), bridge: R(Gp(sp.bridgeX, sp.neckCenterY, sp.stringZ)), head: R(Gp(sp.length / 2, sp.neckCenterY, sp.stringZ)), n, rk: R(ra.fingers[1].joints[0].getWorldPosition(new T.Vector3())), rw: R(ra.hand.getWorldPosition(new T.Vector3())), lw: R(la.hand.getWorldPosition(new T.Vector3())), lk: R(la.fingers[1].joints[0].getWorldPosition(new T.Vector3())) };
          const f25 = new T.Vector3().fromArray(geo.f25), eye = new T.Vector3().fromArray(geo.eye); const sight = Math.asin(eye.clone().sub(f25).normalize().dot(new T.Vector3().fromArray(n))) * 180 / Math.PI;
          out.push({ ch, g: gid, c: c.n, face: +(c.derived ? baseTip.x : face).toFixed(3), lift: Wn.lift, gaze: [+(heldNow.gaze.pitch * 180 / Math.PI).toFixed(1), +(heldNow.gaze.turn * 180 / Math.PI).toFixed(1)], sight: +sight.toFixed(1), pk: Object.fromEntries(Object.entries(pk).map(([k, v]) => [k, +v.toFixed(k[0] === 'r' ? 3 : 1)])), kinds, who: who.join(' '), rL: +rMax.toFixed(3), flexMax, flexWho, over80, geo });
        }
        gc.watchedHolds.delete(sp);
      }
      return out;
    }, { ch, guitars, list, quick });
    for (const r of rows) console.log(JSON.stringify(r));
  }
  console.error('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
