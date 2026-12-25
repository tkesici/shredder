const L = require('./gtr_lib.cjs'); const fs = require('fs');
(async () => {
  const { browser, page } = await L.open();
  for (const id of L.ALL) {
    const res = await page.evaluate(async (id) => {
      await G.load(id); const out = {}; const seen = new Set();
      G.raw[id].traverse(o => { if (!o.isMesh) return; const m = o.material; if (seen.has(m)) return; seen.add(m);
        for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) { const t = m[k]; if (!t || !t.image) continue; const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d').drawImage(t.image, 0, 0, 512, 512); out[(m.name || 'mat').replace(/\W/g, '') + '_' + k] = c.toDataURL('image/jpeg', 0.85); } });
      return out; }, id);
    for (const k in res) fs.writeFileSync(`gtr/tex/${id}_${k}.jpg`, Buffer.from(res[k].split(',')[1], 'base64'));
  }
  await browser.close();
})();
