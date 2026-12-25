// env.cjs <port> <outdir> — close-ups of chrome and lacquer under each venue's reflections (deterministic frames, grain off).
const { R, det, freezeAll } = require('../render-review/s2_lib.cjs');
const fs = require('fs');
const [port, out] = [+process.argv[2], process.argv[3]];
const Y = 1.25;
const CAMS = {
  lacquer: { rel: true, pos: [0.05, 1.12, 0.95], target: [-0.12, 1.02, 0.18], fov: 26 },
  lacquer_wide: { rel: true, pos: [0.5, 1.25, 1.5], target: [-0.05, 1.0, 0.15], fov: 30 },
  chrome_mic: { pos: [-0.6, Y + 1.25, 3.6], target: [-1.2, Y + 1.1, 2.7], fov: 24 },
  chrome_drums: { pos: [1.2, Y + 1.6, -1.2], target: [0.2, Y + 1.2, -3.2], fov: 26 },
};
(async () => {
  const { browser, page, errors } = await R.open(port, { spy: false, width: 960, height: 600 });
  await page.waitForFunction(() => performance.getEntriesByName('shredder:background-idle').length > 0, null, { timeout: 400000, polling: 500 });
  await page.click('[data-guitar="sunburst"]');
  await page.waitForFunction(() => !document.querySelector('.is-loading'), null, { timeout: 120000 });
  await page.click('#btnEnterStage');
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 120000 });
  await page.waitForTimeout(500);
  await freezeAll(page);
  const log = {};
  for (const venue of ['hall', 'club', 'festival']) {
    await page.evaluate((v) => document.querySelector(`[data-stage-venue="${v}"]`).click(), venue);
    await page.waitForFunction((v) => window.__shredder.stageScene.activeVenueId === v, venue, { timeout: 120000 });
    await det(page, null, { steps: 40, elapsed: 40, hype: 0.3, palette: 0, noImage: true, stats: false });
    for (const [name, cam] of Object.entries(CAMS)) {
      const r = await det(page, `${out}/${venue}_${name}.png`, { steps: 0, elapsed: 40, beat: 0, hype: 0.3, palette: 0, cam, fmt: 'image/png',
        pre: 's.engine.setFilmLook({ ...s.engine.post.look, grain: 0 }); s.guitarist.mixer.setTime(2); s.bassistMixer.setTime(2); s.drummerMixer.setTime(2);' });
      log[`${venue}_${name}`] = r.stats;
    }
  }
  fs.writeFileSync(`${out}/env.json`, JSON.stringify({ log, errors }, null, 1));
  console.log(JSON.stringify(log), errors);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
