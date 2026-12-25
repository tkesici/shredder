// usage: node gtr_slice.cjs id x1,x2,...  -> for each x: per mesh z-histogram (1mm) of verts within |x-xi|<4mm and |y|<0.02, plus y extents
const L = require('./gtr_lib.cjs');
(async () => {
  const { browser, page } = await L.open();
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i += 2) {
    const r = await page.evaluate(async ({ id, xs }) => {
      const T = G.THREE; const n = await G.load(id); n.root.updateMatrixWorld(true); const v = new T.Vector3(); const out = [];
      for (const x of xs) n.root.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position; const h = {}; let ymin = 9, ymax = -9;
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (Math.abs(v.x - x) > 0.004) continue; ymin = Math.min(ymin, v.y); ymax = Math.max(ymax, v.y); if (Math.abs(v.y) < 0.02) { const k = Math.round(v.z * 1000); h[k] = (h[k] || 0) + 1; } }
        const ks = Object.keys(h).map(Number).sort((a, b) => a - b); if (ks.length) out.push(`${id} x=${x} ${o.name} y[${(ymin * 1000).toFixed(0)},${(ymax * 1000).toFixed(0)}] z: ` + ks.map(k => `${k}:${h[k]}`).join(' ')); });
      return out; }, { id: a[i], xs: a[i + 1].split(',').map(Number) });
    console.log(r.join('\n'));
  }
  await browser.close();
})();
