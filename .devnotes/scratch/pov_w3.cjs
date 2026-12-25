const { chromium } = require('playwright');
const ready = (page) => page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 300000 });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 480, height: 360 } });
  await page.goto('http://localhost:5173/'); await ready(page);
  const r = await page.evaluate(async () => {
    const { assets } = window.__shredder; const res = [];
    for (const id of ['alex', 'devon', 'chloe', 'maya']) { const ch = await assets.getCharacter(id);
      ch.template.traverse(m => { if (!m.isSkinnedMesh || !m.geometry.index) return; const bones = m.skeleton.bones; const g = m.geometry; const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, ix = g.index;
        const up = bones.map(b => /^(Left|Right)Arm/.test(b.name)), lo = bones.map(b => /^(Left|Right)(ForeArm|Hand)/.test(b.name));
        const wU = new Float32Array(si.count), wL = new Float32Array(si.count);
        for (let v = 0; v < si.count; v++) for (let k = 0; k < 4; k++) { const b = si.getComponent(v, k), w = sw.getComponent(v, k); if (up[b]) wU[v] += w; if (lo[b]) wL[v] += w; }
        let arm = 0; const hist = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2); if (wU[a] + wL[a] < 0.45 || wU[b] + wL[b] < 0.45 || wU[c] + wL[c] < 0.45) continue; arm++;
          const d = Math.max(wL[a], wL[b], wL[c]) - Math.min(wL[a], wL[b], wL[c]); hist[Math.min(10, Math.floor(d * 10))]++; }
        if (arm) res.push(id + ' ' + m.name + ' armTris=' + arm + ' spreadHist=' + hist.join(',')); }); }
    return res.join('\n');
  });
  console.log(r);
  await browser.close();
})();
