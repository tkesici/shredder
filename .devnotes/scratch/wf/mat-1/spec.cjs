// spec.cjs <port> <out.json>: GuitarGeometrySpec of all seven guitars + position hash of their procedural detail
const { chromium } = require('playwright'); const fs = require('fs');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
(async () => {
  const b = await chromium.launch({ args: GL }); const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  await p.goto(`http://localhost:${process.argv[2]}/`);
  await p.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 300000 });
  const out = await p.evaluate(async () => {
    const { assets } = window.__shredder; const res = {};
    for (const id of ['strat', 'sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass']) {
      const g = await assets.getGuitar(id); const spec = {};
      for (const [k, v] of Object.entries(g.spec)) spec[k] = v && v.isVector3 ? v.toArray() : ArrayBuffer.isView(v) ? Array.from(v) : v;
      const detail = { verts: 0, indices: 0, sum: 0 }; let scan = 0; let scanVerts = 0;
      g.root.traverse((o) => { if (!o.isMesh) return; const a = o.geometry.attributes.position; let h = 0; let vs = 0;
        for (let i = 0; i < a.count; i++) { let v = 17; for (let c = 0; c < 3; c++) v = (Math.imul(v, 31) + Math.round(a.getComponent(i, c) * 1e6)) | 0; vs = (vs + v) | 0; h = (Math.imul(h, 31) + v) | 0; }
        if (/GuitarDetail/.test(o.name)) { detail.verts += a.count; detail.indices += o.geometry.index.count; detail.sum = (detail.sum + vs) | 0; } else { scan = (scan * 33 + h) | 0; scanVerts += a.count; } });
      res[id] = { spec, detail, scan, scanVerts };
    }
    return res;
  });
  fs.writeFileSync(process.argv[3], JSON.stringify(out)); console.log('ok', Object.keys(out).join(','));
  await b.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
