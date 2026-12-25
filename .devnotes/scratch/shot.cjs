const { chromium } = require('playwright');
const out = process.argv[2] || 'shots';
const guitars = (process.argv[3] || 'strat').split(',');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const logs = [];
  page.on('console', m => logs.push(m.type()+': '+m.text()));
  page.on('pageerror', e => logs.push('PAGEERROR: '+e.message));
  await page.addInitScript(() => {
    window.__long = [];
    new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] });
  });
  const t0 = Date.now();
  await page.goto('http://localhost:4173/');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/00_boot.png` });
  await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 180000 });
  console.log('launch visible after ms', Date.now() - t0);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/01_launch_look.png` });
  await page.click('#btnPreviewGuitar'); await page.waitForTimeout(2000);
  await page.screenshot({ path: `${out}/02_launch_guitar.png` });
  console.log('longtasks', JSON.stringify(await page.evaluate(() => window.__long)));
  await page.click('#btnEnterStage'); await page.waitForTimeout(3000);
  const cams = ['tps','pov','front','arena'];
  for (const g of guitars) {
    await page.evaluate((g) => { const b = document.querySelector(`[data-stage-guitar="${g}"]`); b && b.click(); }, g);
    await page.waitForTimeout(1200);
    for (let c = 0; c < 4; c++) {
      await page.evaluate((c) => { const b = document.querySelector(`[data-cam="${c}"]`); b && b.click(); }, c);
      await page.waitForTimeout(1800);
      await page.screenshot({ path: `${out}/g_${g}_${cams[c]}.png` });
    }
  }
  console.log(logs.slice(0, 40).join('\n'));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
