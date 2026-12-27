const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const { browser, page, errors } = await L.open(5201, { width: 960, height: 600 });
  await page.click('#btnEnterStage');
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 180000 });
  await page.waitForTimeout(600);
  console.log(await page.evaluate(async () => {
    const s = window.__shredder.stageScene, c = window.__shredder.controller; const canvas = s.engine.renderer.domElement;
    const g0 = c.guitarId;
    const ev = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true });
    canvas.dispatchEvent(ev); await new Promise((r) => setTimeout(r, 500));
    return { g0, g1: c.guitarId, prevented: ev.defaultPrevented, preview: s.previewMode, wheel: JSON.stringify(s.guitarWheel), active: document.querySelector('[data-stage-guitar].active')?.dataset.stageGuitar };
  }));
  await page.evaluate(() => { window.__mq = []; const q = matchMedia(`(resolution: ${devicePixelRatio}dppx)`); q.addEventListener('change', () => window.__mq.push('change ' + devicePixelRatio)); window.addEventListener('resize', () => window.__mq.push('resize ' + devicePixelRatio)); });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 960, height: 600, deviceScaleFactor: 2, mobile: false }); await page.waitForTimeout(800);
  console.log(await page.evaluate(() => ({ mq: window.__mq, dpr: devicePixelRatio, m1: matchMedia('(resolution: 1dppx)').matches, m2: matchMedia('(resolution: 2dppx)').matches })));
  console.log(errors.slice(0, 5));
  await browser.close();
})();
