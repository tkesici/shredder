// Where the first-person arm mesh is cut: distance from the shoulder joint along the upper arm, by arm-weight threshold.
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const port = +process.argv[2];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 500 });
  const rows = await page.evaluate(async () => {
    const sh = window.__shredder; const T = sh.THREE; const out = [];
    for (const char of ['alex', 'chloe', 'devon', 'maya']) {
      const tpl = sh.assets.getCharacterSync(char).template; tpl.updateMatrixWorld(true);
      const find = (n) => { let b = null; tpl.traverse((o) => { if (o.isBone && o.name === n && !b) b = o; }); return b; };
      const S = find('LeftArm').getWorldPosition(new T.Vector3()), E = find('LeftForeArm').getWorldPosition(new T.Vector3()); const axis = E.clone().sub(S); const len = axis.length(); axis.normalize();
      const rec = { char, upper: +len.toFixed(3), meshes: [] };
      tpl.traverse((o) => {
        if (!o.isSkinnedMesh) return; const g = o.geometry; const si = g.attributes.skinIndex, sw = g.attributes.skinWeight; if (!si) return;
        const names = o.skeleton.bones.map((b) => b.name); const isArm = names.map((n) => /^(Left)(Arm|ForeArm|Hand)/.test(n)); const isSh = names.map((n) => n === 'LeftShoulder');
        const v = new T.Vector3(); const bins = {}; const thr = [0.45, 0.3, 0.2, 0.1, 0.02]; const minT = thr.map(() => Infinity); let n = 0; let shMax = 0; let cnt = thr.map(() => 0);
        for (let i = 0; i < si.count; i++) {
          let aw = 0, shw = 0; for (let k = 0; k < 4; k++) { const b = si.getComponent(i, k), w = sw.getComponent(i, k); if (isArm[b]) aw += w; if (isSh[b]) shw += w; }
          if (aw <= 0) continue; n++;
          o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); const t = v.sub(S).dot(axis);
          if (t > len * 1.2) continue; // forearm and hand
          thr.forEach((th, j) => { if (aw >= th) { cnt[j]++; if (t < minT[j]) minT[j] = t; } });
          if (aw >= 0.02 && aw < 0.45) shMax = Math.max(shMax, shw);
        }
        if (n) rec.meshes.push({ mesh: o.name, armVerts: n, cutAtMm: Object.fromEntries(thr.map((th, j) => [th, Math.round(minT[j] * 1000)])), upperVerts: Object.fromEntries(thr.map((th, j) => [th, cnt[j]])) });
      });
      out.push(rec);
    }
    return out;
  });
  for (const r of rows) { console.log(r.char, 'upper arm', r.upper); for (const m of r.meshes) console.log('   ', m.mesh.padEnd(14), 'arm verts', m.armVerts, 'nearest kept vertex to the shoulder joint along the arm (mm) by threshold', JSON.stringify(m.cutAtMm), 'upper-arm verts kept', JSON.stringify(m.upperVerts)); }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
