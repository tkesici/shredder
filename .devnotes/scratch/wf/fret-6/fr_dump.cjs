// Framing dump (harness): per char x guitar, root-space geometry of the watched hold for offline framing rules.
// usage: node fr_dump.cjs PORT chars guitars > out.jsonl
const { openHarness } = require('../fret-3/h.cjs');
(async () => {
  const port = +process.argv[2]; const chars = process.argv[3].split(','); const guitars = process.argv[4].split(',');
  const { browser, page, errors } = await openHarness(port, { chars });
  await page.addScriptTag({ path: __dirname + '/../fret-3/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/../fret-3/fh_lib.js' });
  for (const ch of chars) {
    const rows = await page.evaluate(({ ch, guitars }) => {
      const H = window.H, M = window.M, T = H.THREE, FG = H.FG; const ctx = M.make(ch, guitars[0]); const gc = ctx.gc; M.step(ctx, 10);
      const root = gc.root, mount = gc.guitarMount, hold = gc.hold; const out = [];
      const r4 = (v) => v.toArray().map((x) => +x.toFixed(4));
      for (const gid of guitars) { if (gid !== ctx.guitarId) M.setGuitar(ctx, gid); const sp = ctx.spec;
        gc.setFirstPerson(false); M.step(ctx, 20); const held = gc.watched(sp); const W = held.wear;
        const joint = gc.neckBone || gc.headBone; const rest = {};
        hold.atRest(() => {
          rest.joint = r4(root.worldToLocal(joint.getWorldPosition(new T.Vector3())));
          rest.eyeCheck = r4(gc.eyesFor(joint, held.gaze.pitch, held.gaze.turn, new T.Vector3()));
          const P = (x, y, z) => r4(hold.pointOnBody(root, sp, W, x, y, z, new T.Vector3()));
          const fx = (n) => FG.fretWireX(sp, n); const fz = (x, y) => FG.fretboardZ(sp, x, y);
          const half = sp.stringSpanNut / 2 + 0.004;
          rest.nut = P(sp.nutX, sp.neckCenterY, sp.stringZNut);
          rest.nutBass = P(sp.nutX, sp.neckCenterY + half, sp.stringZNut); rest.nutTreble = P(sp.nutX, sp.neckCenterY - half, sp.stringZNut);
          for (const n of [0.5, 1.5, 2.5, 4.5, 6.5, 11.5]) rest['f' + n] = P(fx(n), sp.neckCenterY, fz(fx(n), sp.neckCenterY));
          rest.pick = P(sp.pickupX, sp.neckCenterY, sp.stringZ); rest.pickHand = P(sp.pickupX - 0.08, sp.neckCenterY, sp.stringZ);
          rest.bridge = P(sp.bridgeX, sp.neckCenterY, sp.stringZ); rest.headEnd = P(sp.length / 2, sp.neckCenterY, sp.stringZNut); rest.bodyEnd = P(-sp.length / 2, sp.neckCenterY, sp.stringZ);
          rest.o = P(0, 0, 0); rest.ex = P(1, 0, 0); rest.ey = P(0, 1, 0); rest.ez = P(0, 0, 1);
        });
        rest.headFromNeck = r4(gc.headFromNeck); rest.eyeOffset = r4(gc.eyeOffset);
        gc.setGaze(held.gaze.pitch, held.gaze.turn); gc.setFirstPerson(true); M.step(ctx, 40);
        const live = {};
        for (const [name, frets] of [['F', [1, 1, 2, 3, 3, 1]], ['E', [0, 0, 1, 2, 2, 0]]]) {
          gc.triggerStrum('down', frets); M.step(ctx, 40); root.updateMatrixWorld(true);
          const inv = root.matrixWorld.clone().invert(); const R = (o) => r4(o.getWorldPosition(new T.Vector3()).applyMatrix4(inv));
          const la = hold.leftArm, ra = hold.rightArm; const pts = { lw: R(la.hand), rw: R(ra.hand), le: R(la.fore), re: R(ra.fore) };
          la.fingers.forEach((f, i) => { pts['lk' + i] = R(f.joints[0]); pts['lt' + i] = R(f.joints[f.joints.length - 1]); }); pts.lth = R(la.thumb.joints[la.thumb.joints.length - 1]);
          ra.fingers.forEach((f, i) => { pts['rk' + i] = R(f.joints[0]); pts['rt' + i] = R(f.joints[f.joints.length - 1]); }); pts.rth = R(ra.thumb.joints[ra.thumb.joints.length - 1]);
          pts.pickMesh = R(gc.pickMesh); pts.eye = r4(gc.eye.clone().applyMatrix4(inv));
          live[name] = pts;
        }
        const e = new T.Euler().setFromQuaternion(W.attitude, 'ZYX');
        out.push({ ch, g: gid, gaze: [held.gaze.pitch, held.gaze.turn], faceUp: +e.x.toFixed(3), rest, live, spec: { length: sp.length, nutX: sp.nutX, bridgeX: sp.bridgeX, pickupX: sp.pickupX, scale: sp.scaleLength, strings: sp.stringCount } });
      }
      return out;
    }, { ch, guitars });
    for (const r of rows) console.log(JSON.stringify(r));
  }
  console.error('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
