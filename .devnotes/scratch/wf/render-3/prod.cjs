// prod.cjs <port> <outdir> — the production bundle (vite preview): boots, shows the launch screen, enters the stage, all four cameras; no dev handle is used.
const { chromium } = require('playwright');
const fs = require('fs');
const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
(async () => {
  const [port, out] = [+process.argv[2], process.argv[3]];
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: GL_ARGS });
  const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /WebGL|GL_|INVALID|THREE|shader/i.test(m.text()))) errors.push(m.type() + ' ' + m.text().slice(0, 300)); });
  const t0 = Date.now();
  await page.goto(`http://localhost:${port}/`);
  await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') || !document.getElementById('fatalError').classList.contains('hidden'), null, { timeout: 300000 });
  const fatal = await page.evaluate(() => !document.getElementById('fatalError').classList.contains('hidden'));
  const bootMs = Date.now() - t0;
  const devHandle = await page.evaluate(() => typeof window.__shredder);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/launch.jpg`, type: 'jpeg', quality: 88 });
  if (!fatal) {
    await page.waitForFunction(() => [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled), null, { timeout: 180000 });
    await page.click('#btnEnterStage');
    for (const cam of [0, 1, 2, 3]) {
      await page.evaluate((c) => document.querySelector(`[data-cam="${c}"]`).click(), cam);
      await page.waitForTimeout(3500);
      await page.screenshot({ path: `${out}/stage_cam${cam}.jpg`, type: 'jpeg', quality: 88, timeout: 120000 });
    }
  }
  console.log(JSON.stringify({ port, bootMs, fatal, devHandle, errors }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
