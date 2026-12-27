// gate-8a: DPR follow (highway + renderer) and missing Web Audio on the candidate. node misc.cjs PORT TAG
process.env.LIB5_GUITARS = 'strat'; process.env.LIB5_CHARS = 'alex';
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs');
const port = +process.argv[2], tag = process.argv[3];
(async () => {
  const init = () => { window.AudioContext = function () { throw new Error('no audio'); }; window.webkitAudioContext = window.AudioContext; };
  const { browser, page, errors } = await L.open(port, { init });
  try {
    await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 500 });
    const toasts = []; await page.exposeFunction('__t', (s) => toasts.push(s));
    await page.evaluate(() => new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => window.__t(n.textContent)))).observe(document.getElementById('toastContainer'), { childList: true }));
    for (const k of ['KeyU', 'Space', 'Digit1', 'KeyY', 'Space']) { await page.keyboard.press(k); await page.waitForTimeout(150); }
    await page.evaluate(() => window.__shredder.controller.setMode('rhythm')); await page.waitForTimeout(300);
    await page.click('#btnStartSong'); await page.waitForTimeout(500);
    console.log(tag, 'audioErrors', errors.filter((e) => /Web Audio/.test(e)).length, 'toasts', JSON.stringify(toasts));
    const cdp = await page.context().newCDPSession(page);
    const m = async () => page.evaluate(async () => { await new Promise((r) => setTimeout(r, 1500)); const s = window.__shredder.stageScene; const r = s.engine.renderer; const c = document.getElementById('rhythmCanvas'); return { dpr: devicePixelRatio, pr: +r.getPixelRatio().toFixed(2), buf: r.domElement.width + 'x' + r.domElement.height, hw: c.width + 'x' + c.height }; });
    const out = [await m()];
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 960, height: 600, deviceScaleFactor: 2, mobile: false }); out.push(await m());
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 960, height: 600, deviceScaleFactor: 1, mobile: false }); out.push(await m());
    console.log(tag, 'dpr', JSON.stringify(out));
  } catch (e) { console.log(tag, 'EXC', String(e).slice(0, 300)); }
  console.log(tag, 'errors', JSON.stringify(errors.slice(0, 4)));
  await browser.close();
})();
