const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors, bootMs } = await openHarness(+process.argv[2] || 5181);
  console.log('bootMs', bootMs);
  const info = await page.evaluate(() => {
    const H = window.H; const T = H.THREE; const out = {};
    const f = (x) => +(+x).toFixed(4);
    for (const [id, g] of H.assets.allGuitars) {
      const o = {}; const s = g.spec;
      o.spec = {}; for (const k of Object.keys(s)) { const v = s[k]; if (typeof v === 'number') o.spec[k] = f(v); }
      g.root.updateMatrixWorld(true);
      o.meshes = [];
      g.root.traverse((m) => {
        if (!m.isMesh) return;
        const pos = m.geometry.attributes.position; const box = new T.Box3();
        const v = new T.Vector3();
        for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); box.expandByPoint(v); }
        const mats = (Array.isArray(m.material) ? m.material : [m.material]).map((x) => x.name || x.type);
        o.meshes.push({ name: m.name, verts: pos.count, tris: (m.geometry.index ? m.geometry.index.count : pos.count) / 3, min: box.min.toArray().map(f), max: box.max.toArray().map(f), mats, groups: m.geometry.groups.length });
      });
      out[id] = o;
    }
    return out;
  });
  for (const [id, o] of Object.entries(info)) {
    console.log('=====', id);
    console.log(JSON.stringify(o.spec));
    for (const m of o.meshes) console.log('  ', (m.name || '(noname)').padEnd(28), 'v', String(m.verts).padStart(6), 't', String(m.tris).padStart(6), 'min', JSON.stringify(m.min), 'max', JSON.stringify(m.max), m.mats.join('|'));
  }
  if (errors.length) console.log(errors);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
