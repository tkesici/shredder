const L = require('./gtr_lib.cjs');
(async () => {
  const { browser, page } = await L.open();
  for (const id of L.ALL) {
    const info = await page.evaluate(async (id) => {
      const n = await G.load(id); const T = G.THREE; const out = { id, ms: n.ms, meshes: [], spec: n.spec };
      n.root.updateMatrixWorld(true);
      n.root.traverse(o => { if (!o.isMesh) return; const b = new T.Box3().setFromObject(o); const m = o.material;
        const tex = (t) => t ? `${t.image?.width}x${t.image?.height}/${t.colorSpace}` : '-';
        out.meshes.push({ name: o.name, verts: o.geometry.attributes.position.count, tris: (o.geometry.index?.count ?? 0) / 3, attrs: Object.keys(o.geometry.attributes).join(','),
          box: [b.min.toArray().map(v => +v.toFixed(3)), b.max.toArray().map(v => +v.toFixed(3))],
          mat: { name: m.name, type: m.type, color: m.color?.getHexString(), rough: m.roughness, metal: m.metalness, map: tex(m.map), normal: tex(m.normalMap), rm: tex(m.roughnessMap), mm: tex(m.metalnessMap), ao: tex(m.aoMap), emis: tex(m.emissiveMap), transparent: m.transparent, side: m.side, vc: m.vertexColors } }); });
      return out; }, id);
    console.log(JSON.stringify(info));
  }
  await browser.close();
})();
