const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
  const logs = []; page.on('pageerror', e => logs.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ' ' + m.text().slice(0, 300) + ' @' + (m.location().url || '').split('/').pop() + ':' + m.location().lineNumber); });
  const t0 = Date.now();
  await page.goto('http://localhost:5173/');
  await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 300000 });
  console.log('boot ms', Date.now() - t0);
  const clickMs = await page.evaluate(() => { const t = performance.now(); document.getElementById('btnEnterStage').click(); return performance.now() - t; });
  console.log('enterStage click handler ms', clickMs);
  // HUD DOM mutation count over 3 idle seconds
  const muts = await page.evaluate(() => new Promise(res => { let n = 0; const mo = new MutationObserver(l => { n += l.length; }); mo.observe(document.getElementById('hudRoot'), { subtree: true, childList: true, attributes: true, characterData: true }); mo.observe(document.getElementById('rigDrawer'), { subtree: true, childList: true, attributes: true, characterData: true }); setTimeout(() => res(n), 3000); }));
  console.log('idle HUD mutations / 3s', muts);
  console.log(logs.join('\n'));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
