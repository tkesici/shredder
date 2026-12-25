// Head geometry of the four rigs and the first-person sight geometry of the strapped guitar (harness).
const { openHarness } = require('./h.cjs');
(async () => {
  const port = +process.argv[2] || 5184; const chars = (process.argv[3] || 'alex,devon,chloe,maya').split(',');
  const { browser, page } = await openHarness(port, { chars });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  for (const ch of chars) {
    const out = await page.evaluate(({ ch }) => {
      const H = window.H, M = window.M, T = H.THREE, FG = H.FG; const ctx = M.make(ch, 'strat'); const gc = ctx.gc; const model = gc.model; M.step(ctx, 10);
      const head = model.getObjectByName('Head'); const neck = model.getObjectByName('Neck'); const top = model.getObjectByName('HeadTop_End');
      const rootInv = new T.Matrix4().copy(gc.root.matrixWorld).invert(); const P = (o) => o.getWorldPosition(new T.Vector3()).applyMatrix4(rootInv);
      const hp = P(head); const res = { head: hp.toArray().map((v) => +v.toFixed(3)), neck: neck ? P(neck).toArray().map((v) => +v.toFixed(3)) : null, top: top ? P(top).toArray().map((v) => +v.toFixed(3)) : null, meshes: [] };
      // head-weighted vertices: bbox relative to the head bone, in character space
      const box = { min: [9, 9, 9], max: [-9, -9, -9] }; const v = new T.Vector3(); let n = 0; const names = new Set();
      model.traverse((m) => { if (!m.isSkinnedMesh) return; const bones = m.skeleton.bones; const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; m.skeleton.update();
        const isHead = bones.map((b) => { let p = b; while (p) { if (p === head) return true; p = p.parent; } return false; });
        res.meshes.push(m.name + ':' + si.count + (m.material.side === 2 ? ':double' : '') + (m.material.transparent ? ':transp' : ''));
        for (let i = 0; i < si.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (isHead[si.getComponent(i, k)]) w += sw.getComponent(i, k); if (w < 0.5) continue; m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).applyMatrix4(rootInv).sub(hp); n++; names.add(m.name); for (let k = 0; k < 3; k++) { box.min[k] = Math.min(box.min[k], v.getComponent(k)); box.max[k] = Math.max(box.max[k], v.getComponent(k)); } } });
      res.headVerts = n; res.headMeshes = [...names]; res.headBox = { min: box.min.map((x) => +x.toFixed(3)), max: box.max.map((x) => +x.toFixed(3)) };
      // sight geometry in character space
      const s = ctx.spec; const mount = gc.guitarMount; const G = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(mount.matrixWorld).applyMatrix4(rootInv);
      const eye = hp.clone().add(new T.Vector3(0, (box.max[1]) * 0.45, box.max[2] + 0.02));
      const nut = G(s.nutX, s.neckCenterY, FG.fretboardZ(s, s.nutX, s.neckCenterY)); const f3 = G(FG.fretWireX(s, 2.5), s.neckCenterY, FG.fretboardZ(s, FG.fretWireX(s, 2.5), s.neckCenterY)); const bridge = G(s.bridgeX, s.neckCenterY, s.stringZBridge); const pick = G(s.pickupX, s.neckCenterY, s.stringZ);
      const normal = new T.Vector3(0, 0, 1).transformDirection(mount.matrixWorld).transformDirection(rootInv);
      const sight = f3.clone().sub(eye); const dist = sight.length(); sight.normalize();
      res.eye = eye.toArray().map((x) => +x.toFixed(3)); res.nut = nut.toArray().map((x) => +x.toFixed(3)); res.f3 = f3.toArray().map((x) => +x.toFixed(3)); res.bridge = bridge.toArray().map((x) => +x.toFixed(3)); res.pick = pick.toArray().map((x) => +x.toFixed(3));
      res.normal = normal.toArray().map((x) => +x.toFixed(3)); res.eyeToNut = +eye.distanceTo(nut).toFixed(3); res.eyeToF3 = +dist.toFixed(3); res.eyeToBridge = +eye.distanceTo(bridge).toFixed(3);
      res.sightAngleDeg = +(Math.asin(-sight.dot(normal)) * 180 / Math.PI).toFixed(1);
      res.gazeToF3 = { pitch: +(Math.asin(sight.y) * 180 / Math.PI).toFixed(1), yawLeft: +(Math.atan2(sight.x, sight.z) * 180 / Math.PI).toFixed(1) }; const sp = pick.clone().sub(eye).normalize(); res.gazeToPick = { pitch: +(Math.asin(sp.y) * 180 / Math.PI).toFixed(1), yawLeft: +(Math.atan2(sp.x, sp.z) * 180 / Math.PI).toFixed(1) };
      return res;
    }, { ch });
    console.log(ch, JSON.stringify(out));
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
