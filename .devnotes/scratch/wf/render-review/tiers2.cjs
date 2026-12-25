// tiers2.cjs <outdir> — like tiers.cjs but with beat/hype pinned inside the same task as the render.
const R = require('./rv.cjs');
const fs = require('fs');
const out = process.argv[2];
const CAMS = ['tps', 'pov', 'front', 'arena'];
const save = (file, data) => { fs.mkdirSync(require('path').dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64')); };
const shot = (page, pre, { beat = 0, hype = 0.3, fmt = 'image/png', dt = 0 } = {}) => page.evaluate(({ pre, beat, hype, fmt, dt }) => {
  const s = window.__shredder.stageScene; const rig = s.lightRig;
  if (pre) new Function('s', pre)(s);
  s.hype = hype; s.beatPulse = beat + dt * 3.8;
  s.update(dt);
  rig.key.shadow.needsUpdate = true; rig.followSpot.shadow.needsUpdate = true;
  s.cullCrowd(); s.engine.render(s.camera, performance.now());
  return s.engine.renderer.domElement.toDataURL(fmt, 0.92);
}, { pre: pre || '', beat, hype, fmt, dt });
(async () => {
  const { browser, page, errors, bootMs } = await R.open(5192);
  const log = { bootMs };
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  await page.evaluate(() => { const s = window.__shredder.stageScene; s.elapsed = 40; s.__look = s.engine.post.look; });
  for (const cam of [0, 1, 2, 3]) {
    await R.clickCam(page, cam);
    await R.stepRender(page, null, { steps: 100 });
    if (cam < 3) for (const tier of ['full', 'reduced', 'minimal']) save(`${out}/t_${CAMS[cam]}_${tier}.png`, await shot(page, `s.engine.setQualityTier('${tier}')`));
    await page.evaluate(() => window.__shredder.stageScene.engine.setQualityTier('full'));
    if (cam === 1 || cam === 2) {
      save(`${out}/x_${CAMS[cam]}_noao.png`, await shot(page, `s.engine.setFilmLook({ ...s.__look, ambientOcclusion: 0 })`));
      save(`${out}/x_${CAMS[cam]}_nobloom.png`, await shot(page, `s.engine.setFilmLook({ ...s.__look, bloom: 0 })`));
      save(`${out}/x_${CAMS[cam]}_plain.png`, await shot(page, `s.engine.setFilmLook({ ...s.__look, vignette: 0, grain: 0, saturation: 1, contrast: 1, shadowTint: 0xffffff, highlightTint: 0xffffff })`));
      save(`${out}/x_${CAMS[cam]}_nohaze.png`, await shot(page, `s.engine.setFilmLook(s.__look); s.lightRig.haze.visible = false`));
      await page.evaluate(() => { const s = window.__shredder.stageScene; s.lightRig.haze.visible = true; s.engine.setFilmLook(s.__look); });
    }
    // Stress: full hype on a downbeat
    save(`${out}/h_${CAMS[cam]}_full.jpg`, await shot(page, '', { beat: 1, hype: 1, fmt: 'image/jpeg' }));
    if (cam >= 2) save(`${out}/h_${CAMS[cam]}_minimal.jpg`, await shot(page, `s.engine.setQualityTier('minimal')`, { beat: 1, hype: 1, fmt: 'image/jpeg' }));
    await page.evaluate(() => window.__shredder.stageScene.engine.setQualityTier('full'));
    if (cam === 1 || cam === 2) for (let i = 0; i < 3; i++) save(`${out}/f_${CAMS[cam]}_${i}.png`, await shot(page, '', { dt: 1 / 60 }));
  }
  log.errors = errors;
  fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log(JSON.stringify(log));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
