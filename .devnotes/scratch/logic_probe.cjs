const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
  page.on('pageerror', e => console.log('PAGEERROR', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')));
  page.on('console', m => { if (m.type() !== 'log') console.log(m.type(), m.text().slice(0, 400)); });
  page.on('requestfailed', r => console.log('REQFAILED', r.url(), r.failure() && r.failure().errorText));
  page.on('response', r => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url()); });
  await page.goto('http://localhost:5173/', { timeout: 60000 }).catch(e => console.log('goto', e.message));
  for (let i = 0; i < 4; i++) { await page.waitForTimeout(12000); console.log(await page.evaluate(() => (document.getElementById('bootLoaderPct')?.textContent) + ' ' + (document.getElementById('bootLoaderStatus')?.textContent))); } console.log(await page.evaluate(() => [Object.keys(window.__shredder || {}).join(','), document.getElementById('launchScreen').classList.contains('hidden'), document.getElementById('fatalError').classList.contains('hidden'), document.getElementById('fatalErrorDetail').textContent].join(' / ')));
  await page.screenshot({ path: 'logic/probe.jpg', type: 'jpeg' });
  await browser.close();
})();
