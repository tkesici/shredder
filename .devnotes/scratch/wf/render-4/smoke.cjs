// smoke.cjs <port> <outdir> — launch screen, then the stage with its HUD in three tiers' worth of views on the live loop; page errors.
const L = require('../../tools/lib.cjs');
const [port, out] = [+process.argv[2], process.argv[3]];
(async () => {
  const { browser, page, errors, bootMs } = await L.open(port);
  require('fs').mkdirSync(out, { recursive: true });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/launch.jpg`, type: 'jpeg', quality: 88 });
  await L.enterStage(page, { char: 'alex', guitar: 'strat', venue: 'festival', cam: 0, settleMs: 2500 });
  await page.screenshot({ path: `${out}/festival_tps_hud.jpg`, type: 'jpeg', quality: 88 });
  const info = await page.evaluate(() => { const s = window.__shredder.stageScene; const r = s.engine.renderer; return { programs: r.info.programs.length, tier: s.engine.qualityTier, glError: r.getContext().getError(), mem: { ...r.info.memory } }; });
  await page.evaluate(() => document.querySelector('[data-cam="3"]').click()); await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/festival_arena_hud.jpg`, type: 'jpeg', quality: 88 });
  console.log(port, 'boot', bootMs, JSON.stringify(info), 'errors', JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
