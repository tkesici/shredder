const { boot } = require('./hold_lib.cjs');
const chars = (process.argv[2] || 'alex').split(','); const guitar = process.argv[3] || 'strat';
(async () => {
  const { browser, page, errs, wait } = await boot();
  for (const c of chars) {
    await page.click(`[data-char="${c}"]`); await page.click('#btnEnterStage').catch(() => {});
    await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), guitar);
    await page.waitForTimeout(1200);
    const r = await page.evaluate(async (c) => {
      const { stageScene: s, THREE, assets } = window.__shredder;
      const mod = await import('/src/game/GuitarStrap.ts');
      const SU = await import('/node_modules/three/examples/jsm/utils/SkeletonUtils.js').catch(() => null);
      const out = {};
      // build time on a fresh object (no cache key)
      const tpl = assets.getCharacterSync(c).template; const key = tpl.userData.__torsoKey; delete tpl.userData.__torsoKey;
      const fake = Object.create(tpl); // different identity for the WeakMap
      const t0 = performance.now(); const builds = [];
      for (let i = 0; i < 5; i++) { const o = Object.create(tpl); const a = performance.now(); mod.buildTorsoSurfaceMap(o); builds.push(+(performance.now() - a).toFixed(1)); }
      tpl.userData.__torsoKey = key; out.buildMs = builds;
      const g = s.guitarist; const strap = g.strapRig;
      out.samples = strap.cloud.sampleCount; out.verts = strap.cloud.vertexCount; out.slots = strap.cloud.slotBones.length;
      // per-frame cost
      const N = 300; let a = performance.now(); for (let i = 0; i < N; i++) strap.update(g.root, g.model, g.guitarMount, g.guitarSpec); out.updateMs = +((performance.now() - a) / N).toFixed(4);
      // jitter: deterministic walk + idle + strum
      const spine = g.model.getObjectByName('Spine2'); const pa = strap.band.geometry.attributes.position; const NS = pa.count / 8;
      const run = (frames, move, strumEvery) => {
        const hist = []; const inv = new THREE.Matrix4(); const v = new THREE.Vector3();
        for (let f = 0; f < frames; f++) {
          if (strumEvery && f % strumEvery === 0) g.triggerStrum(f % (2 * strumEvery) ? 'up' : 'down', 0.3, 1);
          g.update(1 / 60, move, false, 0, 0.5);
          g.root.updateMatrixWorld(true); inv.copy(spine.matrixWorld).invert();
          const fr = new Float32Array(NS * 3);
          for (let i = 0; i < NS; i++) { v.fromBufferAttribute(pa, i * 8 + 2).add(new THREE.Vector3().fromBufferAttribute(pa, i * 8 + 3)).multiplyScalar(0.5).applyMatrix4(g.root.matrixWorld).applyMatrix4(inv); fr[i * 3] = v.x; fr[i * 3 + 1] = v.y; fr[i * 3 + 2] = v.z; }
          hist.push(fr);
        }
        const sc = new THREE.Vector3().setFromMatrixScale(spine.matrixWorld).x;
        // distance from each station to the previous frame's centre polyline (normal motion, ignores sliding)
        const distTo = (fr, i, prev) => { let best = 1e9; const px = fr[i*3], py = fr[i*3+1], pz = fr[i*3+2];
          for (let j = Math.max(0, i - 6); j < Math.min(NS - 1, i + 6); j++) { const ax = prev[j*3], ay = prev[j*3+1], az = prev[j*3+2], bx = prev[j*3+3]-ax, by = prev[j*3+4]-ay, bz = prev[j*3+5]-az; const L = bx*bx+by*by+bz*bz; let t = L > 0 ? ((px-ax)*bx+(py-ay)*by+(pz-az)*bz)/L : 0; t = Math.max(0, Math.min(1, t)); best = Math.min(best, Math.hypot(px-ax-bx*t, py-ay-by*t, pz-az-bz*t)); } return best * sc; };
        const per = []; let worst = 0, at = null; const perStation = new Float32Array(NS);
        for (let f = 20; f < frames; f++) { let m = 0; for (let i = 1; i < NS - 1; i++) { const d = distTo(hist[f], i, hist[f-1]); if (d > m) m = d; if (d > perStation[i]) perStation[i] = d; if (d > worst) { worst = d; at = [f, i]; } } per.push(m); }
        const sorted = per.slice().sort((x, y) => x - y);
        return { maxMm: +(worst * 1000).toFixed(2), at, medMm: +(sorted[sorted.length >> 1] * 1000).toFixed(2), p95Mm: +(sorted[Math.floor(sorted.length * 0.95)] * 1000).toFixed(2), perStation: Array.from(perStation, x => +(x * 1000).toFixed(1)).join(' ') };
      };
      out.idle = run(240, 0, 0); out.walk = run(300, 0.5, 0); out.strum = run(240, 0, 20);
      a = performance.now(); for (let i = 0; i < 200; i++) g.update(1 / 60, 0.5, false, 0, 0.5); out.leadUpdateMs = +((performance.now() - a) / 200).toFixed(4);
      return out;
    }, c);
    console.log(c, JSON.stringify(r));
    if (chars.indexOf(c) < chars.length - 1) { await page.reload(); await wait(); }
  }
  if (errs.length) console.log(errs.slice(0, 10).join('\n'));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
