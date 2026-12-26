process.env.LIB5_GUITARS = 'strat'; process.env.LIB5_CHARS = 'alex';
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs');
(async () => {
  const { browser, page, errors } = await L.open(5193);
  await L.enterStage(page, { cam: 2, settleMs: 800 });
  const seq = async () => page.evaluate(() => new Promise((res) => {
    const { stageScene: s, controller: c } = window.__shredder; const log = [];
    const su = s.update, cu = c.update;
    s.update = function (dt) { log.push('stage'); return su.call(this, dt); };
    c.update = function (dt) { log.push('ctrl'); return cu.call(this, dt); };
    setTimeout(() => { delete s.update; delete c.update; res(log.slice(0, 8).join(',')); }, 3000);
  }));
  console.log('order after Enter:', await seq());
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(500);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(800);
  console.log('order after hide/show:', await seq());
  console.log('errors', JSON.stringify(errors.slice(0, 5)));
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
