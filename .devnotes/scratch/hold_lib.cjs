const { chromium } = require('playwright');
exports.boot = async function () {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 720 }, deviceScaleFactor: 1 });
  const errs = []; page.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console.error ' + m.text()); });
  const wait = () => page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 150000 });
  await page.goto('http://localhost:5173/');
  for (let i = 0; ; i++) { try { await wait(); break; } catch (e) { console.log('boot fail', errs.slice(0, 5).join(' | ')); if (i >= 2) throw e; errs.length = 0; await page.waitForTimeout(30000); await page.reload(); } }
  return { browser, page, errs, wait };
};
