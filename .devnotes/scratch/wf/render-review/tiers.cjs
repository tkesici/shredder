// tiers.cjs <outdir> — one page (trunk, 5192): tier pictures on identical state, effect on/off, walking shadow lag, flicker frames.
const R = require('./rv.cjs');
const fs = require('fs');
const out = process.argv[2];
const CAMS = ['tps', 'pov', 'front'];
const save = (file, data) => { fs.mkdirSync(require('path').dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64')); };
// Renders the game camera with both shadow maps forced fresh; returns PNG
const shotPng = (page, pre) => page.evaluate((pre) => {
  const s = window.__shredder.stageScene; const rig = s.lightRig;
  if (pre) new Function('s', pre)(s);
  s.update(0);
  rig.key.shadow.needsUpdate = true; rig.followSpot.shadow.needsUpdate = true;
  s.cullCrowd(); s.engine.render(s.camera, performance.now());
  return s.engine.renderer.domElement.toDataURL('image/png');
}, pre || '');
(async () => {
  const { browser, page, errors, bootMs } = await R.open(5192);
  const log = { bootMs, calls: {} };
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  await page.evaluate(() => { window.__shredder.stageScene.elapsed = 40; });
  for (const cam of [0, 1, 2]) {
    await R.clickCam(page, cam);
    await R.stepRender(page, null, { steps: 100 });
    for (const tier of ['full', 'reduced', 'minimal']) {
      save(`${out}/t_${CAMS[cam]}_${tier}.png`, await shotPng(page, `s.engine.setQualityTier('${tier}')`));
      log.calls[`${CAMS[cam]}_${tier}`] = await page.evaluate(() => { const i = window.__shredder.stageScene.engine.renderer.info.render; return [i.calls, i.triangles]; });
    }
    await page.evaluate(() => window.__shredder.stageScene.engine.setQualityTier('full'));
    if (cam !== 0) {
      const look = `const L0 = s.engine.post.look; s.__look = s.__look || L0;`;
      save(`${out}/x_${CAMS[cam]}_noao.png`, await shotPng(page, `${look} s.engine.setFilmLook({ ...s.__look, ambientOcclusion: 0 })`));
      save(`${out}/x_${CAMS[cam]}_nobloom.png`, await shotPng(page, `s.engine.setFilmLook({ ...s.__look, bloom: 0 })`));
      save(`${out}/x_${CAMS[cam]}_plain.png`, await shotPng(page, `s.engine.setFilmLook({ ...s.__look, vignette: 0, grain: 0, saturation: 1, contrast: 1, shadowTint: 0xffffff, highlightTint: 0xffffff })`));
      save(`${out}/x_${CAMS[cam]}_nohaze.png`, await shotPng(page, `s.engine.setFilmLook(s.__look); s.lightRig.haze.visible = false`));
      await page.evaluate(() => { const s = window.__shredder.stageScene; s.lightRig.haze.visible = true; s.engine.setFilmLook(s.__look); });
    }
  }
  // Flicker: three consecutive real frames (front cam, full tier), 1/60 s apart
  for (let i = 0; i < 3; i++) {
    const d = await page.evaluate(() => { const s = window.__shredder.stageScene; s.update(1 / 60); s.cullCrowd(); s.engine.render(s.camera, performance.now()); return s.engine.renderer.domElement.toDataURL('image/png'); });
    save(`${out}/f_front_${i}.png`, d);
  }
  // Walking: sprint sideways, frames rendered at the tier's own shadow cadence from a fixed camera; last frame stale vs fresh
  for (const tier of ['minimal', 'full']) {
    const res = await page.evaluate((tier) => {
      const { stageScene: s, THREE } = window.__shredder; const rig = s.lightRig; const r = s.engine.renderer;
      s.engine.setQualityTier(tier);
      s.playerX = -3; s.playerZ = 1.6; s.velocityX = 0; s.velocityZ = 0;
      s.setMoveInput(-1, 0, true);
      const cam = new THREE.PerspectiveCamera(30, r.domElement.width / r.domElement.height, 0.1, 80);
      const frames = []; const pattern = [];
      let stale = null;
      for (let i = 0; i < 26; i++) {
        s.update(1 / 30);
        const upd = [rig.followSpot.shadow.needsUpdate, rig.key.shadow.needsUpdate];
        cam.position.set(s.playerX + 0.5, 1.25 + 3.2, s.playerZ + 4.2); cam.lookAt(s.playerX, 1.25 + 0.2, s.playerZ - 0.6); cam.updateMatrixWorld(true);
        s.engine.render(cam, performance.now());
        pattern.push((upd[0] ? 'H' : '-') + (upd[1] ? 'S' : '-') + ':' + r.info.render.calls);
        if (i >= 20 && !upd[0] && !upd[1] && !stale) {
          stale = r.domElement.toDataURL('image/png');
          rig.key.shadow.needsUpdate = true; rig.followSpot.shadow.needsUpdate = true;
          s.engine.render(cam, performance.now());
          frames.push(stale, r.domElement.toDataURL('image/png'));
          break;
        }
      }
      s.setMoveInput(0, 0, false);
      return { frames, pattern, x: s.playerX, vx: s.velocityX };
    }, tier);
    log['walk_' + tier] = { pattern: res.pattern, x: res.x, vx: res.vx, frames: res.frames.length };
    if (res.frames.length === 2) { save(`${out}/w_${tier}_stale.png`, res.frames[0]); save(`${out}/w_${tier}_fresh.png`, res.frames[1]); }
  }
  log.errors = errors;
  log.gl = await R.glState(page);
  fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log(JSON.stringify({ bootMs, calls: log.calls, walk_minimal: log.walk_minimal, walk_full: log.walk_full, errors, events: log.gl.events.length, programs: log.gl.programs }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
