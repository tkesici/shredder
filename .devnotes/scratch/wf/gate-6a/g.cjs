// gate-6a looks: g.cjs <port> <label> [parts L S D M]. Everything prepared on the launch screen, palette pinned, identical cameras.
const H = require('/tmp/claude-0/s/767637191183/scratchpad/wf/mat-review/t/h.cjs'); const fs = H.fs;
const [port, label, parts = 'LSDM'] = process.argv.slice(2); const OUT = `/tmp/claude-0/s/767637191183/scratchpad/wf/gate-6a/out/${label}`; fs.mkdirSync(OUT, { recursive: true });
const log = { label, pics: {}, notes: [] }; const save = () => fs.writeFileSync(`${OUT}/log_${parts}.json`, JSON.stringify(log, null, 1));
const GUITARS = ['strat', 'sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass']; const VENUES = ['hall', 'club', 'festival'];
const CHORD = "s.triggerGuitarHit('down', [0, 1, 0, 2, 3, -1]);";
(async () => {
  const b = await H.boot(`http://localhost:${port}/?quality=full`); const { page } = b; log.bootMs = b.bootMs; const t0 = Date.now();
  const det = async (name, o = {}) => { log.pics[name] = await b.det(`${OUT}/${name}.jpg`, o); };
  for (const g of GUITARS) await b.pick(`[data-guitar="${g}"]`);
  for (const v of ['club', 'festival', 'hall']) await b.pick(`[data-venue="${v}"]`);
  log.notes.push('prepared ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  const previewIs = (g) => page.waitForFunction((g) => { const sh = window.__shredder; const a = sh.assets.allGuitars.get(g); return a && !document.querySelector('.is-loading'); }, g, { timeout: 200000 });
  if (parts.includes('L')) {
    await page.screenshot({ path: `${OUT}/launch_page.jpg`, type: 'jpeg', quality: 90 });
    for (const g of GUITARS) {
      await b.pick(`[data-guitar="${g}"]`); await previewIs(g);
      await page.click('#btnPreviewGuitar'); await page.waitForTimeout(300);
      await det(`L_${g}_guitar`, { steps: 30 });
      for (const [n, pos, target, fov] of [['board', [0.2, 0.1, 0.3], [0.19, 0.0, 0.02], 30], ['body', [-0.3, 0.08, 0.62], [-0.3, 0.0, 0.0], 34], ['head', [0.44, 0.1, 0.26], [0.43, 0.0, 0.0], 30], ['graze', [-0.05, 0.35, 0.18], [-0.3, 0.0, 0.0], 30]]) {
        const c = await b.guitarCam('preview', pos, target, fov); if (c) await det(`L_${g}_cu_${n}`, { steps: 0, cam: c }); else log.notes.push(`no preview detail mesh ${g}`);
      }
      await page.click('#btnPreviewLook'); await page.waitForTimeout(300);
      await det(`L_${g}_look`, { steps: 30 });
    }
    await page.click('#btnPreviewGuitar'); await b.pick('[data-guitar="strat"]'); save();
  }
  await b.enter(); await b.freeze();
  const reset = () => page.evaluate(() => { const s = window.__shredder.stageScene; s.playerX = 0; s.playerZ = 1.85; s.lookYaw = 0; s.setMoveInput(0, 0, false); });
  const tier = (t) => page.evaluate((t) => { const s = window.__shredder.stageScene; s.engine.setQualityTier(t); s.update(0.03); return s.engine.qualityTier; }, t);
  const venue = async (v) => { await b.epick(`[data-stage-venue="${v}"]`); };
  const guitar = async (g) => { await b.epick(`[data-stage-guitar="${g}"]`); await page.waitForFunction((g) => { const sh = window.__shredder; return sh.stageScene.guitarist.guitarSpec === sh.assets.allGuitars.get(g).spec; }, g, { timeout: 200000 }); };
  const cam = async (c) => { await b.cam(c); };
  await reset();
  const doTier = async (t, venues, deck) => {
    log['tier_' + t] = await tier(t);
    for (const v of venues) {
      await venue(v);
      for (const g of GUITARS) {
        await cam(0); await guitar(g); await reset();
        await det(`S_${t}_${v}_${g}_tps`, { steps: 40, pre: CHORD });
        await cam(1); await det(`S_${t}_${v}_${g}_pov`, { steps: 30, pre: 's.lookPitch = s.povRestPitch;' + CHORD });
        if (v === 'hall') {
          await cam(0); await det(null, { steps: 20, noImage: true, stats: false, pre: CHORD });
          const c = await b.guitarCam('lead', [0.2, 0.12, 0.34], [0.19, 0.0, 0.02], 32); if (c) await det(`S_${t}_hand_${g}`, { steps: 0, cam: c });
          const c2 = await b.guitarCam('lead', [-0.25, 0.1, 0.6], [-0.25, 0.0, 0.0], 34); if (c2) await det(`S_${t}_body_${g}`, { steps: 0, cam: c2 });
        }
      }
      await cam(0); await guitar('strat'); await reset();
      if (deck) { await cam(2); await det(`S_${t}_${v}_front`, { steps: 30 }); await cam(3); await det(`S_${t}_${v}_arena`, { steps: 30 }); await cam(0); }
      save();
    }
  };
  if (parts.includes('S')) { await doTier('full', VENUES, true); await doTier('minimal', ['hall'], true); await tier('full'); await venue('hall'); }
  if (parts.includes('D')) {
    const W = (pos, target, fov) => ({ pos, target, fov, near: 0.05 });
    for (const t of ['full', 'minimal']) {
      await tier(t); await cam(0); await reset();
      await det(`D_${t}_pedal_top`, { cam: W([0, 2.35, 2.25], [0, 1.27, 2.72], 50) });
      await det(`D_${t}_pedal_cu`, { cam: W([0.62, 1.62, 2.28], [0.39, 1.29, 2.74], 32) });
      await det(`D_${t}_pedal_eye`, { cam: W([0, 2.87, 1.95], [0.3, 1.27, 2.74], 55) });
      await det(`D_${t}_pedal_side`, { cam: W([1.5, 1.42, 2.55], [0.6, 1.3, 2.72], 20) });
      await det(`D_${t}_wedge`, { cam: W([-1.1, 1.95, 3.5], [-2.0, 1.43, 4.8], 35) });
      await det(`D_${t}_mic`, { cam: W([-1.12, 2.82, 3.35], [-1.295, 2.78, 3.694], 16) });
      await det(`D_${t}_kit`, { cam: W([1.9, 3.5, -0.3], [0, 2.3, -3.35], 42) });
      await det(`D_${t}_cym`, { cam: W([0, 4.6, -1.6], [0, 2.6, -3.3], 42) });
      await det(`D_${t}_pa`, { cam: W([4.2, 6.2, 8.5], [7.5, 7.3, 4.6], 30) });
      await det(`D_${t}_truss`, { cam: W([-6.3, 6.9, 2.4], [-8.3, 8.2, 0.2], 30) });
    }
    await tier('full');
    await venue('festival');
    await det('D_fest_tower', { cam: W([4, 3.0, 9], [0, 6.5, 19], 55) });
    const tw = await page.evaluate(() => { const { stageScene: s, THREE } = window.__shredder; const r = []; s.scene.updateMatrixWorld(true); s.scene.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.geometry) { const bb = new THREE.Box3().setFromObject(o); if (bb.min.z > 15 && bb.max.z < 25 && Math.abs(bb.min.x) < 3) r.push([o.name, o.isInstancedMesh ? o.count : 1, bb.min.toArray().map((x) => +x.toFixed(3)), bb.max.toArray().map((x) => +x.toFixed(3))]); } }); return r; });
    log.towerMeshes = tw;
    await det('D_fest_tower_cu', { cam: W([1.6, 5.0, 16.0], [0, 6.0, 19], 40) });
    await venue('hall'); save();
  }
  if (parts.includes('M')) {
    for (const g of ['strat', 'acoustic', 'bass']) {
      await cam(0); await guitar(g); await reset(); await cam(1);
      await det(null, { steps: 30, noImage: true, stats: false, pre: 's.lookPitch = s.povRestPitch;' });
      for (let k = 0; k < 6; k++) await det(`M_pov_${g}_${k}`, { steps: 2, quality: 0.97, pre: (k % 3 === 0 ? CHORD : '') + 's.lookYaw += 0.004;' });
      await reset(); await cam(0);
      for (let k = 0; k < 4; k++) await det(`M_tps_${g}_${k}`, { steps: 2, quality: 0.97, pre: (k % 2 === 0 ? CHORD : '') });
    }
    save();
  }
  log.errors = b.errors; log.glErr = await page.evaluate(() => window.__shredder.stageScene.engine.renderer.getContext().getError());
  log.totalS = (Date.now() - t0) / 1000; save(); console.log('done', label, log.totalS, 'errors', JSON.stringify(b.errors.slice(0, 6)));
  await b.browser.close();
})().catch((e) => { console.log('FAIL', e.message); save(); process.exit(1); });
