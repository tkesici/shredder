// usage: node gtr_shot.cjs <outDir> [ids] [--markers] [--views front,back,edge,q]  -> <outDir>/<id>_<sheet>.jpg
const L = require('./gtr_lib.cjs'); const fs = require('fs');
const out = process.argv[2]; const ids = (process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3].split(',') : L.ALL);
const markers = process.argv.includes('--markers');
const vi = process.argv.indexOf('--views'); const views = vi > 0 ? process.argv[vi + 1].split(',') : ['front', 'back', 'edge', 'q', 'neck', 'body'];
fs.mkdirSync(out, { recursive: true });
(async () => {
  const { browser, page } = await L.open();
  for (const id of ids) {
    const res = await page.evaluate(async ({ id, views, markers }) => {
      const T = G.THREE; const n = await G.load(id); const s = n.spec;
      const scene = new T.Scene(); scene.background = new T.Color(0x2a2c33); scene.environment = G.env;
      const key = new T.DirectionalLight(0xffffff, 2.2); key.position.set(0.5, 1.2, 2); scene.add(key);
      scene.add(n.root);
      if (markers) {
        const mk = (p, c, r = 0.004) => { const m = new T.Mesh(new T.SphereGeometry(r, 10, 8), new T.MeshBasicMaterial({ color: c, depthTest: true })); m.position.copy(p); scene.add(m); };
        const V = (x, y, z) => new T.Vector3(x, y, z);
        const ln = (a, b, c) => { const g = new T.BufferGeometry().setFromPoints([a, b]); scene.add(new T.Line(g, new T.LineBasicMaterial({ color: c }))); };
        const fz = (x) => s.fretboardZNut !== undefined ? T.MathUtils.mapLinear(x, s.nutX, s.fret12X, s.fretboardZNut, s.fretboardZ12) : s.frontZ;
        const hw = (x) => s.neckHalfWidthNut !== undefined ? T.MathUtils.mapLinear(x, s.nutX, s.fret12X, s.neckHalfWidthNut, s.neckHalfWidth12) : 0.022;
        const cy = s.neckCenterY ?? 0;
        for (const [x, c] of [[s.nutX, 0xff0000], [s.fret12X, 0x00ff00]]) { mk(V(x, cy, fz(x)), c); mk(V(x, cy + hw(x), fz(x)), c, 0.003); mk(V(x, cy - hw(x), fz(x)), c, 0.003); mk(V(x, cy, s.neckBackZ), c); }
        mk(V(s.pickupX, cy, s.frontZ), 0x00ffff); mk(V(s.bridgeX, cy, s.stringZ ?? s.frontZ), 0xff00ff);
        if (s.bodyBackZ !== undefined) mk(V(s.pickupX, cy, s.bodyBackZ), 0x0000ff);
        mk(V(s.pickupX, s.upperBoutY, 0), 0xffff00); mk(V(s.pickupX, -s.lowerBoutY, 0), 0xffff00);
        mk(s.upperStrapPin, 0xffffff, 0.005); mk(s.tailStrapPin, 0xffffff, 0.005);
        if (s.upperStrapPinNormal) { ln(s.upperStrapPin, s.upperStrapPin.clone().addScaledVector(s.upperStrapPinNormal, 0.05), 0xffffff); ln(s.tailStrapPin, s.tailStrapPin.clone().addScaledVector(s.tailStrapPinNormal, 0.05), 0xffffff); }
      }
      const r = G.renderer; const shots = {};
      const cams = {
        front: () => { const c = new T.OrthographicCamera(-0.6, 0.6, 0.225, -0.225, 0.01, 10); c.position.set(0, 0, 2); return [c, 1280, 480]; },
        back: () => { const c = new T.OrthographicCamera(-0.6, 0.6, 0.225, -0.225, 0.01, 10); c.position.set(0, 0, -2); c.lookAt(0, 0, 0); return [c, 1280, 480]; },
        edge: () => { const c = new T.OrthographicCamera(-0.6, 0.6, 0.12, -0.12, 0.01, 10); c.up.set(0, 0, 1); c.position.set(0, -2, 0); c.lookAt(0, 0, 0); return [c, 1280, 256]; },
        edgetop: () => { const c = new T.OrthographicCamera(-0.6, 0.6, 0.12, -0.12, 0.01, 10); c.up.set(0, 0, 1); c.position.set(0, 2, 0); c.lookAt(0, 0, 0); return [c, 1280, 256]; },
        q: () => { const c = new T.PerspectiveCamera(30, 1280 / 720, 0.02, 20); c.position.set(0.75, -0.55, 1.35); c.lookAt(0, 0, 0); return [c, 1280, 720]; },
        neck: () => { const c = new T.PerspectiveCamera(22, 1280 / 600, 0.02, 20); c.position.set(s.nutX + 0.25, -0.22, 0.42); c.lookAt((s.nutX + s.fret12X) / 2, 0, 0.02); return [c, 1280, 600]; },
        body: () => { const c = new T.PerspectiveCamera(24, 1280 / 720, 0.02, 20); c.position.set(s.fret12X + 0.1, -0.35, 0.6); c.lookAt(s.pickupX, 0, 0.02); return [c, 1280, 720]; },
        nutedge: () => { const c = new T.OrthographicCamera(-0.16, 0.16, 0.06, -0.06, 0.01, 10); c.up.set(0, 0, 1); c.position.set(s.nutX - 0.1, -2, 0.01); c.lookAt(s.nutX - 0.1, 0, 0.01); return [c, 1280, 480]; },
        bridgeedge: () => { const c = new T.OrthographicCamera(-0.16, 0.16, 0.06, -0.06, 0.01, 10); c.up.set(0, 0, 1); c.position.set(s.bridgeX + 0.08, -2, 0.02); c.lookAt(s.bridgeX + 0.08, 0, 0.02); return [c, 1280, 480]; },
        head: () => { const c = new T.PerspectiveCamera(20, 1280 / 720, 0.02, 20); c.position.set(s.nutX + 0.05, -0.1, 0.5); c.lookAt(s.nutX + 0.03, 0, 0.02); return [c, 1280, 720]; },
        bridge: () => { const c = new T.PerspectiveCamera(20, 1280 / 720, 0.02, 20); c.position.set(s.bridgeX + 0.1, -0.2, 0.45); c.lookAt(s.bridgeX + 0.03, 0, 0.02); return [c, 1280, 720]; },
      };
      for (const v of views) { const [c, w, h] = cams[v](); r.setSize(w, h); if (c.isPerspectiveCamera) { c.aspect = w / h; } c.updateProjectionMatrix(); c.updateMatrixWorld(true); r.render(scene, c); shots[v] = r.domElement.toDataURL('image/jpeg', 0.92); }
      let draws = 0, tris = 0; n.root.traverse(o => { if (o.isMesh) { draws++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
      return { shots, ms: n.ms, spec: s, draws, tris };
    }, { id, views, markers });
    for (const v of views) fs.writeFileSync(`${out}/${id}_${v}.jpg`, Buffer.from(res.shots[v].split(',')[1], 'base64'));
    console.log(id, 'ms', res.ms.toFixed(1), 'draws', res.draws, 'tris', res.tris, JSON.stringify(res.spec, (k, v) => typeof v === 'number' ? +v.toFixed(4) : v));
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
