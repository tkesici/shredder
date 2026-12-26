// Trunk first person with HUD at two window sizes, for comparison.
const { L, boot, save, OPEN, D } = require('./lib2.cjs');
(async () => {
  const port = +process.argv[2]; const tag = process.argv[3]; const out = `${D}/c1_${tag}`;
  const { browser, page } = await boot(port, {}, { char: 'alex', guitar: 'strat', cam: 1 });
  await page.evaluate((f) => __shredder.stageScene.triggerGuitarHit('down', f), OPEN.C);
  await page.waitForTimeout(2500); await L.shot(page, `${out}/hud_960.jpg`);
  await page.setViewportSize({ width: 480, height: 800 }); await page.waitForTimeout(2500); await L.shot(page, `${out}/hud_480.jpg`);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
