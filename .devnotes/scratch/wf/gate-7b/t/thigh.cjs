// Issue #4: how far the legs enter the guitar while walking and running (harness, skinned vertices against the guitar mesh).
// usage: node thigh.cjs PORT chars guitars
const { openHarness } = require('./h.cjs');
(async () => {
  const port = +process.argv[2] || 5184; const chars = (process.argv[3] || 'alex,devon,chloe,maya').split(','); const guitars = (process.argv[4] || 'strat,sunburst,ibanez,acoustic,12string,classical,bass').split(',');
  const { browser, page, errors } = await openHarness(port, { chars });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  let worstAll = 0;
  for (const ch of chars) {
    const res = await page.evaluate(({ ch, guitars }) => {
      const H = window.H, M = window.M, G = window.G, T = H.THREE; const ctx = M.make(ch, guitars[0]); const gc = ctx.gc; const out = [];
      const legs = []; gc.model.traverse((m) => { if (!m.isSkinnedMesh) return; const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; const isLeg = m.skeleton.bones.map((b) => /(Left|Right)(UpLeg|Leg)$/.test(b.name)); const idx = []; for (let i = 0; i < si.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (isLeg[si.getComponent(i, k)]) w += sw.getComponent(i, k); if (w >= 0.5) idx.push(i); } if (idx.length) legs.push({ m, idx }); });
      const v = new T.Vector3(); const inv = new T.Matrix4();
      for (const g of guitars) {
        if (g !== ctx.guitarId) M.setGuitar(ctx, g); const s = ctx.spec;
        const caster = G.buildColumnCaster(gc.guitarMount, { x0: -s.length / 2 - 0.01, x1: s.fretboardEndX + 0.03, y0: -s.lowerBoutY - 0.01, y1: s.upperBoutY + 0.01, cell: 0.004 });
        const rec = { guitar: g };
        for (const [mode, speed, sprint] of [['walk', 0.5, false], ['walkFast', 0.64, false], ['run', 1, true]]) {
          M.step(ctx, 30, speed, sprint); let worst = 0, frames = 0, bad = 0, where = null;
          for (let f = 0; f < 80; f++) { M.step(ctx, 1, speed, sprint); if (f % 2) continue; frames++; gc.root.updateMatrixWorld(true); inv.copy(gc.guitarMount.matrixWorld).invert(); let frameWorst = 0;
            for (const { m, idx } of legs) { m.skeleton.update(); for (const i of idx) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).applyMatrix4(inv); if (v.x < -s.length / 2 || v.x > s.fretboardEndX + 0.03 || v.y < -s.lowerBoutY || v.y > s.upperBoutY) continue; const zs = caster.cast(v.x, v.y); if (zs.length < 2) continue; const back = zs[0], front = zs[zs.length - 1]; if (v.z > back && v.z < front) { const d = Math.min(v.z - back, front - v.z); if (d > frameWorst) { frameWorst = d; if (d > worst) where = [+v.x.toFixed(3), +v.y.toFixed(3)]; } } } }
            if (frameWorst > 0.001) bad++; worst = Math.max(worst, frameWorst); }
          rec[mode] = { worstMm: +(worst * 1000).toFixed(1), framesOver1mm: bad, frames, where };
          M.step(ctx, 30, 0, false);
        }
        out.push(rec);
      }
      return out;
    }, { ch, guitars });
    for (const r of res) { worstAll = Math.max(worstAll, r.walk.worstMm, r.walkFast.worstMm, r.run.worstMm); console.log(ch, JSON.stringify(r)); }
  }
  console.log('worst mm over all:', worstAll, 'errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
