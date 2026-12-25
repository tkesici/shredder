// looks.cjs <port> <outdir> — pictures from identical cameras on any build: launch screen (both preview modes, page
// screenshots with DOM), then 3 venues x 4 cameras as deterministic frames (grain off), with stats. Compare with cmp.py.
const { R, det, freezeAll } = require('../render-review/s2_lib.cjs');
const fs = require('fs');
const [port, out] = [+process.argv[2], process.argv[3]];
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port, { spy: false, width: 960, height: 600 });
  const log = { port, bootMs, stats: {} };
  const idle = () => page.waitForFunction(() => performance.getEntriesByName('shredder:background-idle').length > 0 || (!('bootReportEnabled' in window) && performance.getEntriesByName('shredder:reveal').length === 0 && [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled)), null, { timeout: 400000, polling: 500 });
  await idle();
  await page.waitForTimeout(1500);
  await R.L.shot(page, `${out}/launch_look.jpg`);
  await page.click('#btnPreviewGuitar'); await page.waitForTimeout(2500);
  await R.L.shot(page, `${out}/launch_guitar.jpg`);
  await page.click('#btnPreviewLook'); await page.waitForTimeout(500);
  await page.click('#btnEnterStage');
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 120000 });
  await page.waitForTimeout(500);
  await freezeAll(page);
  await page.evaluate(() => { const e = window.__shredder.stageScene.engine; if (e.setFilmLook) window.__noGrain = () => e.setFilmLook({ ...e.post.look, grain: 0 }); else window.__noGrain = () => {}; });
  for (const venue of ['hall', 'club', 'festival']) {
    await page.evaluate((v) => document.querySelector(`[data-stage-venue="${v}"]`).click(), venue);
    await page.waitForFunction((v) => window.__shredder.stageScene.activeVenueId === v, venue, { timeout: 120000 });
    for (const cam of [0, 1, 2, 3]) {
      await R.clickCam(page, cam);
      await det(page, null, { steps: 80, elapsed: 40, hype: 0.3, palette: 0, noImage: true, stats: false });
      const r = await det(page, `${out}/${venue}_${cam}.jpg`, { steps: 0, elapsed: 40, beat: 0, hype: 0.3, palette: 0, pre: 'window.__noGrain();' });
      log.stats[`${venue}_${cam}`] = { ...r.stats, calls: r.info.calls, tris: r.info.tris, err: r.info.glError, crowd: await page.evaluate(() => window.__shredder.stageScene.crowd.root.visible) };
    }
  }
  log.errors = errors;
  fs.writeFileSync(`${out}/looks.json`, JSON.stringify(log, null, 1));
  console.log(JSON.stringify(log));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
