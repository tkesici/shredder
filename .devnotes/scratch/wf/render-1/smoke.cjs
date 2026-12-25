// usage: node smoke.cjs <port> <outDir> [quality]  -> boot, launch (both previews), hall x 4 cams; prints errors + inventory
const { chromium } = require('playwright');
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/rl.cjs');
const fs = require('fs');
(async () => {
  const port = +process.argv[2]; const out = process.argv[3]; const quality = process.argv[4] && process.argv[4] !== '-' ? process.argv[4] : null;
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: R.GL_ARGS });
  const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ' ' + m.text().slice(0, 400)); });
  const t0 = Date.now();
  await page.goto(`http://localhost:${port}/` + (quality ? `?quality=${quality}` : ''));
  await page.waitForTimeout(5000); await R.shot(page, `${out}/boot_5s.jpg`);
  await page.waitForTimeout(6000); await R.shot(page, `${out}/boot_11s.jpg`);
  await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 300000 });
  const bootMs = Date.now() - t0;
  await page.waitForTimeout(1500); await R.shot(page, `${out}/launch_look.jpg`);
  await page.click('#btnPreviewGuitar'); await page.waitForTimeout(1500); await R.shot(page, `${out}/launch_guitar.jpg`);
  await page.click('#btnPreviewLook');
  const atLaunch = await R.inventory(page);
  await R.enterStage(page, { char: 'alex', guitar: 'strat', venue: 'hall', cam: 0, settleMs: 2500 });
  for (const [name, cam] of [['tps', 0], ['pov', 1], ['front', 2], ['arena', 3]]) {
    await R.setCam(page, cam, 2500);
    await R.shot(page, `${out}/hall_${name}.jpg`);
  }
  console.log(JSON.stringify({ bootMs, atLaunch, inStage: await R.inventory(page), tier: await page.evaluate(() => window.__shredder.stageScene.engine.qualityTier) }));
  console.log(errors.join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
