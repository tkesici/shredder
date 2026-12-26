// gap.cjs PORT chars guitars — gate-4b: how far the guitar's back is from the torso and the legs (harness; skinned vertices against the
// guitar's own mesh along guitar Z), standing, walking, running; and where the guitar is from the hips. Negative gap = skin inside.
const { openHarness } = require('./h.cjs');
(async () => {
  const port = +process.argv[2]; const chars = (process.argv[3] || 'alex,devon,chloe,maya').split(','); const guitars = (process.argv[4] || 'strat,acoustic,classical,bass').split(',');
  const { browser, page, errors } = await openHarness(port, { chars });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  for (const ch of chars) {
    const res = await page.evaluate(({ ch, guitars }) => {
      const H = window.H, M = window.M, G = window.G, T = H.THREE; const ctx = M.make(ch, guitars[0]); const gc = ctx.gc; const out = [];
      const groups = { torso: /(Hips|Spine|Spine1|Spine2)$/, legs: /(Left|Right)(UpLeg|Leg)$/ }; const sets = {};
      for (const [name, re] of Object.entries(groups)) { const list = []; gc.model.traverse((m) => { if (!m.isSkinnedMesh) return; const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; const hit = m.skeleton.bones.map((b) => re.test(b.name)); const idx = []; for (let i = 0; i < si.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (hit[si.getComponent(i, k)]) w += sw.getComponent(i, k); if (w >= 0.5) idx.push(i); } if (idx.length) list.push({ m, idx }); }); sets[name] = list; }
      let hips = null; gc.model.traverse((o) => { if (o.name === 'Hips') hips = o; });
      const v = new T.Vector3(); const inv = new T.Matrix4(); const p = new T.Vector3();
      for (const g of guitars) {
        if (g !== ctx.guitarId) M.setGuitar(ctx, g); const s = ctx.spec;
        const caster = G.buildColumnCaster(gc.guitarMount, { x0: -s.length / 2 - 0.01, x1: s.fretboardEndX + 0.03, y0: -s.lowerBoutY - 0.01, y1: s.upperBoutY + 0.01, cell: 0.004 });
        const gs = new T.Vector3().setFromMatrixScale(gc.guitarMount.matrixWorld).x; const rec = { guitar: g };
        for (const [mode, speed, sprint] of [['stand', 0, false], ['walk', 0.5, false], ['run', 1, true]]) {
          M.step(ctx, 40, speed, sprint); const acc = { torso: [], legs: [] }; const fwd = []; const up = []; const side = [];
          for (let f = 0; f < 60; f++) { M.step(ctx, 1, speed, sprint); if (f % 2) continue; gc.root.updateMatrixWorld(true); inv.copy(gc.guitarMount.matrixWorld).invert();
            for (const name of ['torso', 'legs']) { let min = Infinity;
              for (const { m, idx } of sets[name]) { m.skeleton.update(); for (const i of idx) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).applyMatrix4(inv); if (v.x < -s.length / 2 || v.x > s.fretboardEndX + 0.03 || v.y < -s.lowerBoutY || v.y > s.upperBoutY) continue; const zs = caster.cast(v.x, v.y); if (zs.length < 2) continue; const d = zs[0] - v.z; if (v.z < zs[zs.length - 1] && d < min) min = d; } }
              acc[name].push(min * gs * 1000); }
            gc.guitarMount.getWorldPosition(p); gc.root.worldToLocal(p); const h = hips.getWorldPosition(new T.Vector3()); gc.root.worldToLocal(h); fwd.push((p.z - h.z) * 1000); up.push((p.y - h.y) * 1000); side.push((p.x - h.x) * 1000); }
          const st = (a) => { const b = a.filter(Number.isFinite); if (!b.length) return null; return { min: +Math.min(...b).toFixed(1), mean: +(b.reduce((x, y) => x + y, 0) / b.length).toFixed(1), max: +Math.max(...b).toFixed(1) }; };
          rec[mode] = { torsoGapMm: st(acc.torso), legGapMm: st(acc.legs), mountFwdOfHipsMm: st(fwd), mountAboveHipsMm: st(up), mountSideOfHipsMm: st(side) };
          M.step(ctx, 30, 0, false);
        }
        out.push(rec);
      }
      return out;
    }, { ch, guitars });
    for (const r of res) console.log(ch, JSON.stringify(r));
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
