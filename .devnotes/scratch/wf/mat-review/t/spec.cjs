// spec.cjs: GuitarGeometrySpec, mesh data and material setup of the seven guitars, candidate (5197) and trunk (5297), compared.
const { chromium } = require('playwright'); const fs = require('fs');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
(async () => {
  const browser = await chromium.launch({ args: GL }); const out = {};
  for (const [label, port] of [['cand', 5197], ['trunk', 5297]]) {
    const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
    await page.goto(`http://localhost:${port}/`);
    await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 300000 });
    out[label] = await page.evaluate(async () => {
      const { assets, THREE } = window.__shredder; const res = {};
      for (const id of ['strat', 'sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass']) {
        const g = await assets.getGuitar(id); const meshes = []; g.root.updateMatrixWorld(true);
        let detail = { verts: 0, idx: 0, sum: 0, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
        g.root.traverse((o) => {
          if (!o.isMesh) return; const p = o.geometry.attributes.position; let sum = 0, h = 0; const v = new THREE.Vector3();
          const isDetail = /^GuitarDetail/.test(o.name);
          for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); sum += Math.abs(v.x) + 2 * Math.abs(v.y) + 3 * Math.abs(v.z); h = (h * 31 + Math.round(v.x * 1e5) * 7 + Math.round(v.y * 1e5) * 13 + Math.round(v.z * 1e5)) | 0; if (isDetail) { detail.min = detail.min.map((m, k) => Math.min(m, v.getComponent(k))); detail.max = detail.max.map((m, k) => Math.max(m, v.getComponent(k))); } }
          if (isDetail) { detail.verts += p.count; detail.idx += o.geometry.index.count; detail.sum += sum; }
          const m = o.material; const tex = (t) => t ? { w: t.image && t.image.width, h: t.image && t.image.height, cs: t.colorSpace, aniso: t.anisotropy, flipY: t.flipY, wrap: [t.wrapS, t.wrapT], mips: t.generateMipmaps, min: t.minFilter } : null;
          meshes.push({ name: o.name, detail: isDetail, verts: p.count, idx: o.geometry.index ? o.geometry.index.count : 0, sum: +sum.toFixed(4), hash: h, mat: { type: m.type, name: m.name, color: m.color.getHexString(), rough: m.roughness, metal: m.metalness, env: m.envMapIntensity, ns: m.normalScale ? m.normalScale.x : null, cc: m.clearcoat, ccr: m.clearcoatRoughness, vc: m.vertexColors, side: m.side, map: tex(m.map), normalMap: tex(m.normalMap), roughnessMap: tex(m.roughnessMap), metalnessMap: tex(m.metalnessMap), aoMap: tex(m.aoMap), emissiveMap: tex(m.emissiveMap), sameORM: m.roughnessMap === m.metalnessMap } });
        });
        detail.sum = +detail.sum.toFixed(4); detail.min = detail.min.map((x) => +x.toFixed(5)); detail.max = detail.max.map((x) => +x.toFixed(5));
        res[id] = { spec: g.spec, meshes, detail };
      }
      return res;
    });
    await page.close();
  }
  fs.writeFileSync('../out/spec.json', JSON.stringify(out, null, 1));
  for (const id of Object.keys(out.cand)) {
    const a = out.cand[id], b = out.trunk[id];
    const specSame = JSON.stringify(a.spec) === JSON.stringify(b.spec);
    const scanA = a.meshes.filter((m) => !m.detail).map((m) => [m.verts, m.idx, m.sum, m.hash]), scanB = b.meshes.filter((m) => !m.detail).map((m) => [m.verts, m.idx, m.sum, m.hash]);
    console.log(id, 'spec identical', specSame, '| scan meshes identical', JSON.stringify(scanA) === JSON.stringify(scanB), `(${scanA.length} meshes)`, '| detail cand', JSON.stringify(a.detail), 'trunk', JSON.stringify(b.detail));
    if (!specSame) for (const k of Object.keys(a.spec)) if (JSON.stringify(a.spec[k]) !== JSON.stringify(b.spec[k])) console.log('   DIFF', k, JSON.stringify(a.spec[k]), JSON.stringify(b.spec[k]));
    for (const m of a.meshes) console.log('   cand', m.name, JSON.stringify(m.mat));
    for (const m of b.meshes) console.log('   trunk', m.name, JSON.stringify({ type: m.mat.type, rough: m.mat.rough, metal: m.mat.metal, env: m.mat.env, ns: m.mat.ns, cc: m.mat.cc, ccr: m.mat.ccr, vc: m.mat.vc, map: m.mat.map && [m.mat.map.w, m.mat.map.cs], rm: m.mat.roughnessMap && [m.mat.roughnessMap.w, m.mat.roughnessMap.cs] }));
  }
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
