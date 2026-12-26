const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const T0 = Date.now(); const log = (k, v) => console.log(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${k} ${JSON.stringify(v)}`);
(async () => {
  const { browser, page, errors } = await L.open(5191, { width: 1100, height: 720 });
  await page.waitForFunction(() => document.getElementById('stageReadyText').textContent.startsWith('Stage Ready'), null, { timeout: 180000 });
  const pill = () => page.evaluate(() => ({ pill: document.getElementById('stageReadyText').textContent, mayaLoading: document.querySelector('[data-char="maya"]').classList.contains('is-loading'), ariaBusy: document.querySelector('[data-char="maya"]').getAttribute('aria-busy') }));
  log('at_ready', await pill());
  await page.click('[data-char="maya"]'); await page.waitForTimeout(200);
  log('after_pick_maya', await pill());
  const t = Date.now(); await page.click('#btnEnterStage'); await page.waitForTimeout(400);
  log('enter_after_400ms', await page.evaluate(() => ({ label: document.getElementById('btnEnterStage').textContent.trim(), pill: document.getElementById('stageReadyText').textContent, launchHidden: document.getElementById('launchScreen').classList.contains('hidden') })));
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 180000 });
  log('enter_wait_ms', Date.now() - t);
  log('errors', errors);
  await browser.close();
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });
