const L = require('../../tools/lib.cjs');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message, (e.stack || '').split('\n').slice(0, 6).join(' | ')));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('CONSOLE', m.type(), m.text().slice(0, 400)); });
  await page.goto(`http://localhost:${process.argv[2]}/`);
  const t0 = Date.now();
  while (Date.now() - t0 < 70000) { const ok = await page.evaluate(() => !!window.__shredder && !document.getElementById('launchScreen').classList.contains('hidden')); if (ok) { console.log('launch screen after', Date.now() - t0); break; } await page.waitForTimeout(2000); }
  await browser.close();
})();
