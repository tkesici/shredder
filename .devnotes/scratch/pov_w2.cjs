const { chromium } = require('playwright');
const ready = (page) => page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 300000 });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 480, height: 360 } });
  await page.goto('http://localhost:5173/'); await ready(page);
  const r = await page.evaluate(async () => {
    const { assets, THREE } = window.__shredder; const res = [];
    const ch = await assets.getCharacter('maya'); const t = ch.template; t.updateMatrixWorld(true);
    t.traverse(m => { if (!m.isMesh) return; if (!m.isSkinnedMesh) { res.push('STATIC parent=' + (m.parent && m.parent.name) + ' tris=' + (m.geometry.index ? m.geometry.index.count / 3 : 0)); return; }
      const bones = m.skeleton.bones; const g = m.geometry; const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pos = g.attributes.position;
      const A = bones.findIndex(b => b.name === 'LeftArm'), F = bones.findIndex(b => b.name === 'LeftForeArm'); if (A < 0) { res.push(m.name + ' noarm'); return; }
      const jp = (i) => new THREE.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[i].clone().invert());
      const a = jp(A), f = jp(F); const ax = f.clone().sub(a); const L = ax.length(); ax.normalize(); const hist = {};
      for (let v = 0; v < pos.count; v++) {
        const p = new THREE.Vector3().fromBufferAttribute(pos, v).sub(a); const tt = p.dot(ax) / L; const rad = p.addScaledVector(ax, -tt * L).length() / L;
        if (tt < 0.1 || tt > 1.3 || rad > 0.5) continue;
        const ws = {}; for (let k = 0; k < 4; k++) { const w = sw.getComponent(v, k); if (w > 0.05) ws[bones[si.getComponent(v, k)].name] = +w.toFixed(1); }
        const key = tt.toFixed(1) + ' ' + JSON.stringify(ws); hist[key] = (hist[key] || 0) + 1;
      }
      res.push(m.name + ' bones=' + bones.filter(b => /Left.*Arm|LeftShoulder/.test(b.name)).map(b => b.name).join(',') + '\n' + Object.entries(hist).sort().map(e => e.join(' x')).join('\n')); });
    return res.join('\n');
  });
  console.log(r.slice(0, 7000));
  await browser.close();
})();
