const { chromium } = require('playwright');
const ready = (page) => page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 300000 });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 480, height: 360 } });
  await page.goto('http://localhost:5173/'); await ready(page);
  const r = await page.evaluate(async () => {
    const { assets, THREE } = window.__shredder; const out = {};
    const list = []; for (const id of ['alex','devon','chloe','maya']) list.push(Object.assign({cid:id}, await assets.getCharacter(id)));
    out.keys = Object.keys(assets);
    for (const ch of list) {
      const t = ch.template; t.updateMatrixWorld(true); const res = [];
      t.traverse(m => { if (!m.isSkinnedMesh) { if (m.isMesh) res.push('STATIC ' + m.name); return; } if (!/body|top|suit|skin|arm|human/i.test(m.name)) { res.push('skip '+m.name); return; }
        const bones = m.skeleton.bones; const g = m.geometry; const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pos = g.attributes.position;
        const info = { name: m.name, verts: pos.count, bind: m.bindMatrix.elements.slice(12, 15).map(v => +v.toFixed(2)) };
        for (const side of ['Left', 'Right']) {
          const A = bones.findIndex(b => b.name === side + 'Arm'), F = bones.findIndex(b => b.name === side + 'ForeArm');
          if (A < 0) continue;
          // bind-pose joint positions in mesh geometry space via boneInverses
          const jp = (i) => new THREE.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[i].clone().invert());
          const a = jp(A), f = jp(F); const ax = f.clone().sub(a); const L = ax.length(); ax.normalize();
          const hist = {}; let bad = 0;
          for (let v = 0; v < pos.count; v++) {
            let wA = 0, wF = 0; for (let k = 0; k < 4; k++) { const b = si.getComponent(v, k), w = sw.getComponent(v, k); if (b === A) wA += w; else if (bones[b].name.startsWith(side + 'ForeArm') || bones[b].name.startsWith(side + 'Hand')) wF += w; }
            if (wA + wF < 0.45) continue;
            const p = new THREE.Vector3().fromBufferAttribute(pos, v); const tt = p.sub(a).dot(ax) / L;
            if (tt < 0.75 && wF > 0.3) { bad++; const key = tt.toFixed(1); hist[key] = (hist[key] || 0) + 1; }
          }
          info[side] = { L: +L.toFixed(3), bad, hist };
        }
        if ((info.Left&&info.Left.bad)||(info.Right&&info.Right.bad)) res.push(JSON.stringify(info)); });
      out[ch.cid] = res;
    }
    return out;
  });
  console.log(JSON.stringify(r, null, 1).slice(0, 6000));
  await browser.close();
})();
