// Runtime checks: DPR change, WebGL context loss + restore during play, long tasks after Enter.
process.env.LIB5_GUITARS = 'strat'; process.env.LIB5_CHARS = 'alex';
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs');
const fs = require('fs');
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/audit2-engine/';
const init = () => {
  window.__lt = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
};
async function stats(page, file) {
  // Draw one engine frame from the current game camera and read it in the same task
  const r = await page.evaluate(() => {
    const s = window.__shredder.stageScene; const c = s.engine.getDomElement();
    s.engine.render(s.camera, performance.now());
    const url = c.toDataURL('image/jpeg', 0.85);
    return { url, pr: s.engine.renderer.getPixelRatio(), cw: c.width, ch: c.height, cssW: c.clientWidth, cssH: c.clientHeight, dpr: devicePixelRatio, lost: s.engine.renderer.getContext().isContextLost(), env: !!s.scene.environment };
  });
  fs.writeFileSync(file, Buffer.from(r.url.split(',')[1], 'base64'));
  delete r.url; return r;
}
(async () => {
  const { browser, page, errors, bootMs } = await L.open(5193, { init });
  console.log('boot ms', bootMs);
  const tEnter = await page.evaluate(() => performance.now());
  await L.enterStage(page, { cam: 2, settleMs: 1500 });
  const lt = await page.evaluate((t) => window.__lt.filter((x) => x[0] > t), tEnter);
  console.log('long tasks after Enter click: count', lt.length, 'max', Math.max(0, ...lt.map((x) => x[1])), 'top', JSON.stringify(lt.sort((a, b) => b[1] - a[1]).slice(0, 8)));
  console.log('A before', JSON.stringify(await stats(page, OUT + 'ctx_A_before.jpg')));
  // DPR change (window moved to a HiDPI monitor / browser zoom)
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 960, height: 600, deviceScaleFactor: 2, mobile: false });
  await page.waitForTimeout(1500);
  console.log('B dpr2', JSON.stringify(await stats(page, OUT + 'ctx_B_dpr2.jpg')));
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 960, height: 600, deviceScaleFactor: 1, mobile: false });
  await page.waitForTimeout(1000);
  // Context loss and restore
  await page.evaluate(() => { window.__ext = window.__shredder.stageScene.engine.renderer.getContext().getExtension('WEBGL_lose_context'); window.__ext.loseContext(); });
  await page.waitForTimeout(1500);
  console.log('C lost', JSON.stringify(await stats(page, OUT + 'ctx_C_lost.jpg')));
  await page.evaluate(() => window.__ext.restoreContext());
  await page.waitForTimeout(6000);
  console.log('D restored', JSON.stringify(await stats(page, OUT + 'ctx_D_restored.jpg')));
  await page.evaluate(() => document.querySelector('[data-cam="0"]').click());
  await page.waitForTimeout(2500);
  console.log('E restored tps', JSON.stringify(await stats(page, OUT + 'ctx_E_restored_tps.jpg')));
  await L.shot(page, OUT + 'ctx_F_page.jpg');
  console.log('errors', errors.length, JSON.stringify(errors.slice(0, 12)));
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
