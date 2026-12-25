// usage: node probe.cjs <port> <outDir> <quality|-> <venue> <names,comma> [guitar=strat] [tiers=full,reduced,minimal|-]
// Free-camera stills (viewdefs) of one venue. `pov` in the name list adds two first-person screenshots (level and looking down).
// With a tier list (new builds only) the same views are repeated per tier into <outDir>/<tier>/ in one session.
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/rl.cjs');
const VIEWS = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/viewdefs.cjs');
(async () => {
  const [port, out, quality, venue = 'hall', names = 'front_lead', guitar = 'strat', tiers = '-'] = process.argv.slice(2);
  const { browser, page, errors, bootMs } = await R.open(+port, { quality: quality && quality !== '-' ? quality : null });
  await R.enterStage(page, { char: 'alex', guitar, venue, cam: 2, settleMs: 2500 });
  const list = names.split(',');
  const pass = async (dir) => {
    for (const name of list) {
      if (name === 'pov') {
        await R.setCam(page, 1, 1500);
        await R.shot(page, `${dir}/pov_level.jpg`);
        await page.evaluate(() => { window.__shredder.stageScene.lookPitch = -0.5; });
        await page.waitForTimeout(1500);
        await R.shot(page, `${dir}/pov_down.jpg`);
        await page.evaluate(() => { window.__shredder.stageScene.lookPitch = -0.05; });
        await R.setCam(page, 2, 1200);
        continue;
      }
      if (name === 'povshadow') {
        // What the first-person rig would look like if its arms cast shadows too (they do not: PovViewmodel switches that off)
        await page.evaluate(() => window.__shredder.stageScene.povViewmodel.root.traverse((o) => { if (o.isMesh && o.visible) o.castShadow = true; }));
        await R.setCam(page, 1, 1500);
        await R.shot(page, `${dir}/povshadow_level.jpg`);
        await page.evaluate(() => { window.__shredder.stageScene.lookPitch = -0.5; });
        await page.waitForTimeout(1500);
        await R.shot(page, `${dir}/povshadow_down.jpg`);
        await page.evaluate(() => { window.__shredder.stageScene.lookPitch = -0.05; });
        await R.setCam(page, 2, 1200);
        continue;
      }
      if (/^hud[0-3]$/.test(name)) {
        await R.setCam(page, +name[3], 2400);
        await R.shot(page, `${dir}/${name}.jpg`);
        continue;
      }
      if (!VIEWS[name]) { console.error('unknown view', name); continue; }
      await R.view(page, `${dir}/${name}.jpg`, VIEWS[name]);
    }
  };
  if (tiers === '-') await pass(out);
  else {
    for (const tier of tiers.split(',')) {
      await page.evaluate((t) => window.__shredder.stageScene.engine.setQualityTier(t), tier);
      await page.waitForTimeout(2200);
      await pass(`${out}/${tier}`);
    }
  }
  console.log(JSON.stringify({ bootMs, inv: await R.inventory(page), errors: errors.filter((e) => !/ReadPixels/.test(e)) }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
