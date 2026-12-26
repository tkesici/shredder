process.env.LIB5_GUITARS = 'strat'; process.env.LIB5_CHARS = 'alex';
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs');
const envProbe = async (page) => page.evaluate(() => {
  const s = window.__shredder.stageScene; const r = s.engine.renderer; const c = r.domElement;
  const mean = () => { s.engine.render(s.camera, performance.now()); const cv = document.createElement('canvas'); cv.width = 160; cv.height = 100; const x = cv.getContext('2d'); x.drawImage(c, 0, 0, 160, 100); const d = x.getImageData(0, 0, 160, 100).data; let m = 0; for (let i = 0; i < d.length; i += 4) m += d[i] + d[i + 1] + d[i + 2]; return +(m / (d.length / 4) / 3).toFixed(2); };
  const env = s.scene.environment; const withEnv = mean(); s.scene.environment = null; const noEnv = mean(); s.scene.environment = env;
  const hasGl = !!(env && r.properties.get(env).__webglTexture);
  return { withEnv, noEnv, diff: +(withEnv - noEnv).toFixed(2), envHasGlTexture: hasGl, cached: s.engine.envTargets.size };
});
(async () => {
  const { browser, page, errors } = await L.open(5199);
  await L.enterStage(page, { cam: 2, settleMs: 800 });
  const seq = async () => page.evaluate(() => new Promise((res) => {
    const { stageScene: s, controller: c } = window.__shredder; const log = [];
    const su = s.update, cu = c.update;
    s.update = function (dt) { log.push('S'); return su.call(this, dt); };
    c.update = function (dt) { log.push('C'); return cu.call(this, dt); };
    setTimeout(() => { delete s.update; delete c.update; res(log.slice(0, 8).join(',')); }, 2500);
  }));
  console.log('order after Enter:', await seq());
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(600);
  console.log('order after hide/show:', await seq());
  // DPR
  const st = () => page.evaluate(() => { const s = window.__shredder.stageScene; const c = s.engine.renderer.domElement; return { pr: s.engine.renderer.getPixelRatio(), cw: c.width, ch: c.height, cssW: c.clientWidth, dpr: devicePixelRatio, base: s.engine.basePixelRatio, maxQ: s.engine.maxQualityScale }; });
  console.log('dpr before', JSON.stringify(await st()));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 960, height: 600, deviceScaleFactor: 2, mobile: false });
  await page.waitForTimeout(800);
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.waitForTimeout(500);
  console.log('dpr after =2 + resize', JSON.stringify(await st()));
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  await page.waitForTimeout(500);
  // env
  console.log('env before loss', JSON.stringify(await envProbe(page)));
  await page.evaluate(() => { window.__ext = window.__shredder.stageScene.engine.renderer.getContext().getExtension('WEBGL_lose_context'); window.__ext.loseContext(); });
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.__ext.restoreContext());
  await page.waitForTimeout(4000);
  console.log('env after restore', JSON.stringify(await envProbe(page)));
  // control: regenerate the cache and re-apply -> does the env come back?
  await page.evaluate(() => { const s = window.__shredder.stageScene; const e = s.engine; for (const t of e.envTargets.values()) t.dispose(); e.envTargets.clear(); e.setEnvironmentTexture(window.__shredder.assets.envTexture, s.scene.environmentIntensity); });
  await page.waitForTimeout(500);
  console.log('env after regenerating cache', JSON.stringify(await envProbe(page)));
  console.log('errors', JSON.stringify(errors.slice(0, 6)));
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
