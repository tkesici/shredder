// job.cjs <port> <label>: thumbs, launch close-ups of the re-baked guitars, cymbals, minimal-tier filtering check.
const H = require('/tmp/claude-0/s/767637191183/scratchpad/wf/mat-review/t/h.cjs'); const fs = H.fs;
const [port, label] = process.argv.slice(2); const OUT = `${H.S}/wf/mat-3/out/${label}`; fs.mkdirSync(OUT, { recursive: true });
const log = { label, pics: {}, snaps: {} }; const save = () => fs.writeFileSync(`${OUT}/log.json`, JSON.stringify(log, null, 1));
(async () => {
  const b = await H.boot(`http://localhost:${port}/?thumbs`); const { page } = b; log.bootMs = b.bootMs;
  await page.waitForFunction(() => window.__guitarThumbs && Object.keys(window.__guitarThumbs).length === 7, null, { timeout: 240000 });
  const thumbs = await page.evaluate(() => window.__guitarThumbs);
  for (const [g, url] of Object.entries(thumbs)) fs.writeFileSync(`${OUT}/thumb_${g}.webp`, Buffer.from(url.split(',')[1], 'base64'));
  await page.evaluate(() => { const p = document.getElementById('guitarThumbStudio'); if (p) p.style.display = 'none'; });
  for (const g of ['ibanez', 'acoustic', 'classical']) {
    await b.epick(`[data-guitar="${g}"]`); await page.waitForTimeout(600);
    if (g === 'ibanez') await b.freeze();
    await page.evaluate(() => window.__shredder.stageScene.setPreviewMode('guitar'));
    await b.det(null, { steps: 30, noImage: true, stats: false });
    for (const [n, spin] of [['a', 0], ['b', 0.7]]) log.pics[`${g}_spin_${n}`] = await b.det(`${OUT}/${g}_spin_${n}.jpg`, { steps: 0, pre: `s.previewGuitarSpin = ${spin};` });
    await b.det(null, { steps: 0, noImage: true, stats: false, pre: 's.previewGuitarSpin = 0;' });
    for (const [n, pos, target, fov] of [['body', [-0.25, 0.1, 0.5], [-0.28, 0.0, 0.0], 34], ['head', [0.42, 0.05, 0.22], [0.42, 0.0, 0.0], 32]]) {
      const c = await b.guitarCam('preview', pos, target, fov); if (!c) continue;
      log.pics[`${g}_cu_${n}`] = await b.det(`${OUT}/${g}_cu_${n}.jpg`, { steps: 0, cam: c, pre: 's.previewGuitarSpin = 0;' });
    }
    save();
  }
  await page.evaluate(() => { const s = window.__shredder.stageScene; s.setPreviewMode('off'); s.__frozen = false; s.lastTimeMs = performance.now(); s.animFrameId = requestAnimationFrame(s.renderFrame); });
  await b.pick('[data-guitar="strat"]');
  await b.enter();
  await page.evaluate(() => { window.__spy.rec = true; window.__spy.label = 'stage'; });
  log.snaps.stage0 = await b.snap();
  await b.freeze();
  const W = (pos, target, fov) => ({ pos, target, fov, near: 0.05 });
  const box = await page.evaluate(() => { const { stageScene: s, THREE } = window.__shredder; let best = null; s.scene.updateMatrixWorld(true); s.scene.traverse((o) => { if (o.isMesh && o.material && o.material.side === THREE.DoubleSide && o.material.metalness > 0.9 && o.material.normalMap) { const bb = new THREE.Box3().setFromObject(o); const sz = bb.getSize(new THREE.Vector3()); if (sz.x < 5) best = [bb.min.toArray(), bb.max.toArray()]; } }); return best; });
  const yc = box ? (box[0][1] + box[1][1]) / 2 : 2.6; const zc = box ? (box[0][2] + box[1][2]) / 2 : -3.3; const x0 = box ? box[0][0] : -1.1; const x1 = box ? box[1][0] : 1.0;
  await page.evaluate(() => { const s = window.__shredder.stageScene; s.playerX = 0; s.playerZ = 1.85; s.lookYaw = 0; });
  log.pics.c_top = await b.det(`${OUT}/c_top.jpg`, { cam: W([0, yc + 2.2, zc + 1.0], [(x0 + x1) / 2, yc, zc], 42) });
  log.pics.c_right = await b.det(`${OUT}/c_right.jpg`, { cam: W([x1 + 0.1, yc + 0.55, zc + 1.3], [x1 - 0.3, yc, zc], 26) });
  log.pics.c_lead_eye = await b.det(`${OUT}/c_lead_eye.jpg`, { cam: W([0, 2.9, 1.2], [(x0 + x1) / 2, yc, zc], 22) });
  save();
  // Minimal tier: the two atlases must be re-filtered, with no shader linked and no GL error
  const aniso = () => page.evaluate(() => { const { stageScene: s } = window.__shredder; const out = {}; s.scene.traverse((o) => { const m = o.material; if (!m || Array.isArray(m)) return; if (m.name === 'GuitarDetail' && m.map) out.detail = m.map.anisotropy; if (m.map && m.map.image && m.map.image.width === 512 && m.map.image.height === 1024) out.pedal = m.map.anisotropy; }); return out; });
  log.anisoFull = await aniso(); log.snaps.beforeMin = await b.snap();
  await page.evaluate(() => { const s = window.__shredder.stageScene; s.engine.setQualityTier('minimal'); s.update(0.03); s.engine.render(s.camera, performance.now()); s.update(0.03); s.engine.render(s.camera, performance.now()); });
  log.anisoMin = await aniso(); log.snaps.afterMin = await b.snap();
  log.pics.min_pov = await b.det(`${OUT}/min_tps.jpg`, {});
  await page.evaluate(() => { const s = window.__shredder.stageScene; s.engine.setQualityTier('full'); s.update(0.03); s.engine.render(s.camera, performance.now()); });
  log.anisoBack = await aniso(); log.snaps.backFull = await b.snap();
  log.errors = b.errors; save(); console.log(JSON.stringify({ boot: b.bootMs, anisoFull: log.anisoFull, anisoMin: log.anisoMin, anisoBack: log.anisoBack, snaps: log.snaps, errors: b.errors.slice(0, 5) }));
  await b.browser.close();
})().catch((e) => { console.error('FAILED', e); log.fail = String(e); save(); process.exit(1); });
