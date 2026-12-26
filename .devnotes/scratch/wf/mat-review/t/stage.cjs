// stage.cjs <port> <label> <parts>: everything prepared on the launch screen, then the stage. Parts: V views, D deck/drums/rig, G guitars, M motion, R rounds.
const H = require('./h.cjs'); const fs = H.fs;
const [port, label, parts = 'VDGMR'] = process.argv.slice(2); const OUT = `${H.S}/wf/mat-review/out/stage_${label}`; fs.mkdirSync(OUT, { recursive: true });
const logFile = `${OUT}/log_${parts}.json`; const log = { label, parts, snaps: {}, pics: {}, errors: null }; const save = () => fs.writeFileSync(logFile, JSON.stringify(log, null, 1));
const GUITARS = ['strat', 'sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass']; const VENUES = ['club', 'festival', 'hall'];
(async () => {
  const b = await H.boot(`http://localhost:${port}/`); const { page } = b; log.bootMs = b.bootMs;
  for (const g of GUITARS) await b.pick(`[data-guitar="${g}"]`);
  for (const v of VENUES) await b.pick(`[data-venue="${v}"]`);
  await b.pick('[data-guitar="strat"]');
  log.snaps.launch = await b.snap();
  await b.lab('enter'); await b.enter();
  await page.evaluate(() => { window.__spy.rec = true; window.__spy.label = 'stage'; });
  log.snaps.stage0 = await b.snap(); console.log('stage0', JSON.stringify(log.snaps.stage0));
  await b.freeze();
  const reset = () => page.evaluate(() => { const s = window.__shredder.stageScene; s.playerX = 0; s.playerZ = 1.85; s.lookYaw = 0; s.setMoveInput(0, 0, false); });
  const det = async (name, o = {}) => { log.pics[name] = await b.det(`${OUT}/${name}.jpg`, o); };
  const tier = (t) => page.evaluate((t) => { const s = window.__shredder.stageScene; s.engine.setQualityTier(t); s.update(0.03); return s.engine.qualityTier; }, t);
  const venue = (v) => b.epick(`[data-stage-venue="${v}"]`); const guitar = (g) => b.epick(`[data-stage-guitar="${g}"]`);
  await reset();
  await b.det(null, { steps: 30, pre: "s.triggerGuitarHit('down', [0, 1, 0, 2, 3, -1]); ", stats: false, noImage: true });
  if (parts.includes('V')) {
    for (const t of ['full', 'reduced', 'minimal']) {
      await b.lab('tier ' + t); log['tier_' + t] = await tier(t);
      for (const v of ['hall', 'club', 'festival']) { await b.lab(`${t} venue ${v}`); await venue(v); for (const c of [0, 1, 2, 3]) { await b.lab(`${t} ${v} cam ${c}`); await b.cam(c); await det(`${t}_${v}_${c}`); } }
      save();
    }
    await tier('full'); await venue('hall'); await b.cam(0);
  }
  if (parts.includes('D')) {
    await b.lab('closeups'); await b.cam(0); await reset();
    const W = (pos, target, fov) => ({ pos, target, fov, near: 0.05 }); const rel = (pos, target, fov) => ({ pos, target, fov, rel: true, near: 0.05 });
    await det('d_pedal_top', { cam: W([0, 2.35, 2.25], [0, 1.27, 2.72], 50) });
    await det('d_pedal_cu', { cam: W([0.62, 1.62, 2.28], [0.39, 1.29, 2.74], 32) });
    await det('d_pedal_eye', { cam: W([0, 2.87, 1.95], [0.3, 1.27, 2.74], 55) });
    await det('d_pedal_side', { cam: W([1.5, 1.42, 2.55], [0.6, 1.3, 2.72], 20) });
    await det('d_wedge', { cam: W([-1.1, 1.95, 3.5], [-2.0, 1.43, 4.8], 35) });
    await det('d_wedge_back', { cam: W([-1.3, 1.75, 5.9], [-2.0, 1.43, 4.85], 35) });
    await det('d_mic', { cam: W([-1.12, 2.82, 3.35], [-1.295, 2.78, 3.694], 16) });
    await det('d_micstand', { cam: W([-0.5, 2.3, 2.3], [-1.33, 2.1, 3.5], 40) });
    await det('d_amp', { cam: W([-4.3, 1.95, -1.45], [-4.8, 1.65, -2.85], 34) });
    await det('d_strap_front', { cam: rel([0.3, 1.45, 0.75], [0.05, 1.33, 0.1], 24) });
    await det('d_strap_back', { cam: rel([-0.25, 1.55, -0.8], [0, 1.36, 0], 28) });
    const cym = await page.evaluate(() => { const { stageScene: s, THREE } = window.__shredder; const out = []; s.scene.updateMatrixWorld(true); s.scene.traverse((o) => { if (o.isMesh && o.material && o.material.side === THREE.DoubleSide && o.material.metalness > 0.9 && o.material.normalMap) { const bb = new THREE.Box3().setFromObject(o); const c = bb.getCenter(new THREE.Vector3()); const sz = bb.getSize(new THREE.Vector3()); out.push([c.x, c.y, c.z, sz.x].map((x) => +x.toFixed(3))); } }); return out; });
    log.cymbals = cym; const big = cym.slice().sort((a, b) => b[3] - a[3])[0];
    await det('k_kit', { cam: W([1.9, 3.5, -0.3], [0, 2.3, -3.35], 42) });
    await det('k_kit_front', { cam: W([0, 2.6, 0.4], [0, 2.2, -3.35], 40) });
    if (big) { await det('k_cymbal', { cam: W([big[0] + 0.3, big[1] + 0.5, big[2] + 0.8], [big[0], big[1], big[2]], 30) }); await det('k_cymbal_low', { cam: W([big[0] - 0.4, big[1] + 0.16, big[2] + 1.3], [big[0], big[1], big[2]], 22) }); }
    await det('k_shell', { cam: W([0.5, 2.25, -1.7], [0, 1.95, -3.2], 30) });
    await det('r_pa', { cam: W([4.2, 6.2, 8.5], [7.5, 7.3, 4.6], 30) });
    await det('r_truss_front', { cam: W([0, 3.0, 6.5], [0, 8.25, 4.2], 45) });
    await det('r_truss_cu', { cam: W([-6.3, 6.9, 2.4], [-8.3, 8.2, 0.2], 30) });
    await det('r_pa_far', { cam: W([0, 3.2, 16], [7.5, 7.3, 4.6], 14) });
    await venue('festival'); await det('r_fest_tower', { cam: W([4, 3.0, 9], [0, 6.5, 19], 55) }); await det('r_fest_truss', { cam: W([0, 3.0, 6.5], [0, 8.25, 4.2], 45) }); await det('d_fest_pedal_eye', { cam: W([0, 2.87, 1.95], [0.3, 1.27, 2.74], 55) });
    await venue('club'); await det('r_club_truss', { cam: W([0, 2.8, 6.0], [0, 6.45, 4.2], 50) }); await det('r_club_pa', { cam: W([4.2, 4.6, 8.0], [7.5, 5.5, 4.6], 32) }); await det('d_club_pedal_eye', { cam: W([0, 2.87, 1.95], [0.3, 1.27, 2.74], 55) });
    await venue('hall'); save();
  }
  if (parts.includes('G')) {
    for (const g of GUITARS) {
      await b.lab('guitar ' + g); await b.cam(0); await guitar(g); await reset(); await b.cam(1);
      await det(`g_${g}_pov_rest`, { pre: 's.lookPitch = s.povRestPitch;' });
      log.pics[`g_${g}_pov_rest`].rest = await page.evaluate(() => +window.__shredder.stageScene.povRestPitch.toFixed(3));
      await det(`g_${g}_pov_down`, { steps: 14, pre: 's.lookPitch = s.povRestPitch - 0.26;' });
      await det(`g_${g}_pov_level`, { steps: 14, pre: 's.lookPitch = -0.2;' });
      await det(`g_${g}_pov_strum`, { steps: 3, pre: "s.lookPitch = s.povRestPitch; for (let i = 0; i < 20; i++) s.update(1 / 30); s.triggerGuitarHit('down', [0, 1, 0, 2, 3, -1]);" });
      await b.cam(2); await det(`g_${g}_front`);
      await b.cam(0); await b.det(null, { steps: 20, noImage: true, stats: false });
      for (const [n, pos, target, fov] of [['board', [0.2, 0.1, 0.3], [0.19, 0.0, 0.02], 30], ['body', [-0.3, 0.08, 0.62], [-0.3, 0.0, 0.0], 34], ['head', [0.44, 0.1, 0.26], [0.43, 0.0, 0.0], 30]]) { const c = await b.guitarCam('lead', pos, target, fov); if (c) await det(`g_${g}_cu_${n}`, { steps: 0, cam: c }); }
      save();
    }
    await b.cam(0); await guitar('strat');
  }
  if (parts.includes('M')) {
    await b.lab('motion');
    const seq = async (name, n, pre, o = {}) => { for (let k = 0; k < n; k++) await det(`m_${name}_${k}`, { steps: 1, quality: 0.97, pre, ...o }); };
    for (const g of ['strat', 'acoustic', 'bass']) {
      await b.cam(0); await guitar(g); await reset(); await b.cam(1); await b.det(null, { steps: 30, noImage: true, stats: false, pre: 's.lookPitch = s.povRestPitch;' });
      await seq(`pov_${g}`, 8, 's.lookYaw += 0.006; s.setMoveInput(1, 0, false);'); await reset();
    }
    await b.cam(0); await guitar('strat'); await reset(); await b.det(null, { steps: 30, noImage: true, stats: false });
    await seq('tps', 8, 's.lookYaw += 0.006; s.setMoveInput(1, 0, false);'); await reset();
    await b.cam(2); await b.det(null, { steps: 30, noImage: true, stats: false }); await seq('front', 6, 's.setMoveInput(1, 0, false);'); await reset();
    await b.cam(3); await b.det(null, { steps: 30, noImage: true, stats: false }); await seq('arena', 6, 's.setMoveInput(1, 0, false);'); await reset();
    await b.cam(0); await b.det(null, { steps: 20, noImage: true, stats: false });
    const cym = await page.evaluate(() => { const { stageScene: s, THREE } = window.__shredder; let best = null; s.scene.updateMatrixWorld(true); s.scene.traverse((o) => { if (o.isMesh && o.material && o.material.side === THREE.DoubleSide && o.material.metalness > 0.9 && o.material.normalMap) { const bb = new THREE.Box3().setFromObject(o); const c = bb.getCenter(new THREE.Vector3()); const sz = bb.getSize(new THREE.Vector3()); if (!best || sz.x > best[3]) best = [c.x, c.y, c.z, sz.x]; } }); return best; });
    if (cym) for (let k = 0; k < 6; k++) await det(`m_cymbal_${k}`, { steps: 1, quality: 0.97, cam: { pos: [cym[0] - 0.4 + k * 0.012, cym[1] + 0.3, cym[2] + 1.6], target: [cym[0], cym[1], cym[2]], fov: 24, near: 0.05 } });
    for (let k = 0; k < 6; k++) await det(`m_wedge_${k}`, { steps: 1, quality: 0.97, cam: { pos: [-1.2 + k * 0.01, 2.9, 1.9], target: [-2.0, 1.43, 4.8], fov: 30, near: 0.05 } });
    for (let k = 0; k < 6; k++) await det(`m_pa_${k}`, { steps: 1, quality: 0.97, cam: { pos: [k * 0.02, 3.2, 16], target: [7.5, 7.3, 4.6], fov: 14, near: 0.05 } });
    save();
  }
  if (parts.includes('C')) {
    await b.lab('cymbals'); await b.cam(0); await reset();
    const W = (pos, target, fov) => ({ pos, target, fov, near: 0.05 });
    const box = await page.evaluate(() => { const { stageScene: s, THREE } = window.__shredder; let best = null; s.scene.updateMatrixWorld(true); s.scene.traverse((o) => { if (o.isMesh && o.material && o.material.side === THREE.DoubleSide && o.material.metalness > 0.9 && o.material.normalMap) { const bb = new THREE.Box3().setFromObject(o); const sz = bb.getSize(new THREE.Vector3()); if (sz.x < 5) best = [bb.min.toArray(), bb.max.toArray()]; } }); return best; });
    log.cymBox = box; const yc = box ? (box[0][1] + box[1][1]) / 2 : 2.6; const zc = box ? (box[0][2] + box[1][2]) / 2 : -3.3; const x0 = box ? box[0][0] : -1.1; const x1 = box ? box[1][0] : 1.0;
    await det('c_top', { cam: W([0, yc + 2.2, zc + 1.0], [(x0 + x1) / 2, yc, zc], 42) });
    await det('c_right', { cam: W([x1 + 0.1, yc + 0.55, zc + 1.3], [x1 - 0.3, yc, zc], 26) });
    await det('c_left', { cam: W([x0 - 0.1, yc + 0.55, zc + 1.3], [x0 + 0.3, yc, zc], 26) });
    await det('c_lead_eye', { cam: W([0, 2.9, 1.2], [(x0 + x1) / 2, yc, zc], 22) });
    for (let k = 0; k < 6; k++) await det(`mc_right_${k}`, { steps: 1, quality: 0.97, cam: W([x1 + 0.1 + k * 0.012, yc + 0.55, zc + 1.3], [x1 - 0.3, yc, zc], 26) });
    for (let k = 0; k < 6; k++) await det(`mc_eye_${k}`, { steps: 1, quality: 0.97, cam: W([k * 0.015, 2.9, 1.2], [(x0 + x1) / 2, yc, zc], 22) });
    for (const v of ['club', 'festival']) { await venue(v); await det(`c_right_${v}`, { cam: W([x1 + 0.1, yc + 0.55, zc + 1.3], [x1 - 0.3, yc, zc], 26) }); }
    await venue('hall'); save();
  }
  if (parts.includes('R')) {
    const step = () => page.evaluate(() => { const s = window.__shredder.stageScene; s.update(1 / 30); s.cullCrowd(); s.engine.render(s.camera, performance.now()); });
    await b.cam(0);
    for (let round = 1; round <= 3; round++) {
      await b.lab('stage round ' + round);
      for (const g of GUITARS) { await guitar(g); await step(); }
      for (const v of VENUES) { await venue(v); await step(); }
      log.snaps['stageRound' + round] = await b.snap(); console.log('round' + round, JSON.stringify(log.snaps['stageRound' + round])); save();
    }
    await b.lab('cams'); for (let k = 0; k < 20; k++) { await b.cam((k + 1) % 4); await step(); await step(); }
    log.snaps.after20cams = await b.snap();
  }
  log.snaps.end = await b.snap();
  log.glAfterStage = await page.evaluate(() => { const m = {}; for (const [l, k, busy] of window.__spy.log) { const key = `${l} | ${k} | busy=${busy}`; m[key] = (m[key] || 0) + 1; } return m; });
  log.errors = b.errors; save(); console.log('gl after stage', JSON.stringify(log.glAfterStage)); console.log('end', JSON.stringify(log.snaps.end)); console.log('errors', JSON.stringify(b.errors.slice(0, 8)), 'boot', b.bootMs);
  await b.browser.close();
})().catch((e) => { console.error('FAILED', e); log.fail = String(e); save(); process.exit(1); });
