const { chromium } = require('playwright'); const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const ctx = await browser.newContext({ viewport: { width: 568, height: 320 }, hasTouch: true });
  const tp = await ctx.newPage();
  await tp.goto('http://localhost:5201/');
  await tp.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 300000 });
  await tp.waitForTimeout(800);
  const cdp = await ctx.newCDPSession(tp);
  const col = () => tp.evaluate(() => document.querySelector('#launchScreen > div.relative').scrollTop);
  const at = await tp.evaluate(() => { const r = document.querySelector('[data-char="alex"]').getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; });
  const drag = async () => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y }] }); for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x, y: at.y - i * 10 }] }); await tp.waitForTimeout(16); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await tp.waitForTimeout(500); };
  await drag(); console.log('touch drag pe none', await col(), await tp.evaluate(() => document.querySelector('[data-char].active').dataset.char));
  await tp.evaluate(() => { document.querySelector('#launchScreen > div.relative').scrollTop = 0; document.querySelector('#launchScreen > div.relative').style.pointerEvents = 'auto'; });
  await drag(); console.log('touch drag pe auto', await col());
  await browser.close();
})();
