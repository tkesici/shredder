const L = require('./gtr_lib.cjs');
const ids = process.argv[2] ? process.argv[2].split(',') : L.ALL;
(async () => {
  const { browser, page } = await L.open();
  for (const id of ids) {
    const rows = await page.evaluate(async (id) => {
      const T = G.THREE; const n = await G.load(id); n.root.updateMatrixWorld(true);
      const N = Math.round(n.spec.length / 0.01); const minX = -n.spec.length / 2;
      const S = Array.from({ length: N }, () => ({ ymin: 9, ymax: -9, zmin: 9, zmax: -9, zc: -9, zcb: 9, n: 0 }));
      const v = new T.Vector3();
      n.root.traverse(o => { if (!o.isMesh || o.userData.procedural) return; const p = o.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); const k = Math.min(N - 1, Math.max(0, Math.floor((v.x - minX) / 0.01))); const s = S[k];
          s.n++; s.ymin = Math.min(s.ymin, v.y); s.ymax = Math.max(s.ymax, v.y); s.zmin = Math.min(s.zmin, v.z); s.zmax = Math.max(s.zmax, v.z); if (Math.abs(v.y) < 0.012) { s.zc = Math.max(s.zc, v.z); s.zcb = Math.min(s.zcb, v.z); } } });
      return S.map((s, k) => [(minX + k * 0.01 + 0.005), s.ymin, s.ymax, s.zmin, s.zmax, s.zcb, s.zc, s.n]);
    }, id);
    console.log('== ' + id + '   x  ymin ymax | zmin zmax | zcenterBack zcenterFront | n');
    for (const r of rows) console.log(r.slice(0, 7).map(x => (x * 1000).toFixed(0).padStart(5)).join(' '), String(r[7]).padStart(5));
  }
  await browser.close();
})();
