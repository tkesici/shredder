const L = require('./gtr_lib.cjs');
(async () => { const { browser, page } = await L.open();
  for (const id of ['ibanez', 'sunburst']) { const r = await page.evaluate(async (id) => { const T = G.THREE; const n = await G.load(id); n.root.updateMatrixWorld(true); const v = new T.Vector3(); const m = {};
    n.root.traverse(o => { if (!o.isMesh || o.userData.x) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (v.x < -0.1 || v.x > 0.34 || Math.abs(v.y) > 0.02) continue; const k = Math.round(v.x * 100); m[k] = Math.min(m[k] ?? 9, v.z); } });
    return Object.keys(m).map(Number).sort((a, b) => a - b).map(k => `${k * 10}:${(m[k] * 1000).toFixed(0)}`).join(' '); }, id); console.log(id, r); }
  await browser.close(); })();
