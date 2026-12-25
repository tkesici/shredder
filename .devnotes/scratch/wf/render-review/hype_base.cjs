// hype_base.cjs <outdir> — baseline (5173): same stress state (hype 1, downbeat) for the four cameras, plus calm frames.
const R = require('./rv.cjs');
const fs = require('fs');
const out = process.argv[2];
const CAMS = ['tps', 'pov', 'front', 'arena'];
const save = (file, data) => { fs.mkdirSync(require('path').dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64')); };
const shot = (page, { beat = 0, hype = 0.3, fmt = 'image/png' } = {}) => page.evaluate(({ beat, hype, fmt }) => {
  const s = window.__shredder.stageScene;
  s.hype = hype; s.beatPulse = beat; s.update(0); s.cullCrowd(); s.engine.render(s.camera, performance.now());
  return s.engine.renderer.domElement.toDataURL(fmt, 0.92);
}, { beat, hype, fmt });
(async () => {
  const { browser, page, errors, bootMs } = await R.open(5173);
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  await page.evaluate(() => { window.__shredder.stageScene.elapsed = 40; });
  for (const cam of [0, 1, 2, 3]) {
    await R.clickCam(page, cam);
    await R.stepRender(page, null, { steps: 100 });
    if (cam < 3) save(`${out}/t_${CAMS[cam]}_base.png`, await shot(page));
    save(`${out}/h_${CAMS[cam]}_base.jpg`, await shot(page, { beat: 1, hype: 1, fmt: 'image/jpeg' }));
  }
  console.log(JSON.stringify({ bootMs, errors }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
