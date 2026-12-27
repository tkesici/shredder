// audit2-fix C: renderer pixel ratio follows a DPR change (EN2); launch column scrolls by touch at 568x320 (G15)
const { chromium } = require('playwright'); const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const PORT = +(process.env.PORT || 5201); const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/audit2-fix/out';
const log = (k, v) => console.log(k, JSON.stringify(v));
(async () => {
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const ctx = await browser.newContext({ viewport: { width: 568, height: 320 }, hasTouch: true });
  const tp = await ctx.newPage(); const errors = []; tp.on('pageerror', (e) => errors.push(e.message)); tp.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await tp.goto(`http://localhost:${PORT}/`);
  await tp.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 300000 });
  await tp.waitForTimeout(800);
  const cdp = await ctx.newCDPSession(tp);
  const state = () => tp.evaluate(() => { const r = document.getElementById('btnEnterStage').getBoundingClientRect(); return { btn: [Math.round(r.top), Math.round(r.bottom)], vh: innerHeight, scrollTop: document.querySelector('#launchScreen > div.relative').scrollTop, char: document.querySelector('[data-char].active').dataset.char }; });
  log('G15_before', await state());
  const at = await tp.evaluate(() => { const r = document.querySelector('[data-char="devon"]').getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y }] });
  for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x, y: at.y - i * 10 }] }); await tp.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await tp.waitForTimeout(600);
  log('G15_afterTouchDrag', await state());
  await L.shot(tp, `${OUT}/C_launch_568x320_scrolled.jpg`);
  await tp.tap('#btnEnterStage');
  await tp.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 180000 });
  log('G15_enteredByTap', true);
  await tp.setViewportSize({ width: 960, height: 600 }); await tp.waitForTimeout(800);
  const st = () => tp.evaluate(async () => { const s = window.__shredder.stageScene, r = s.engine.renderer; s.engine.render(s.camera, performance.now()); return { dpr: devicePixelRatio, pr: r.getPixelRatio(), buf: [r.domElement.width, r.domElement.height], css: [r.domElement.clientWidth, r.domElement.clientHeight] }; });
  await tp.evaluate(() => { const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false; });
  const d0 = await st();
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 960, height: 600, deviceScaleFactor: 2, mobile: false }); await tp.waitForTimeout(500);
  const d1 = await st();
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 960, height: 600, deviceScaleFactor: 1, mobile: false }); await tp.waitForTimeout(500);
  const d2 = await st();
  log('EN2_dpr', { d0, d1, d2 });
  log('errors', errors.slice(0, 10));
  await browser.close();
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });
