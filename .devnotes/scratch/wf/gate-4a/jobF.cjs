// Scope 3 (second half): three venues and three quality tiers in first person.
const L = require('./g.cjs');
(async () => {
  let browser = null;
  for (const [tier, venue, others] of [['full', 'hall', ['club', 'festival']], ['reduced', 'club', ['hall']], ['minimal', 'festival', ['hall']]]) {
    const o = await L.open(5178, { width: 800, height: 500, browser, query: '?quality=' + tier }); browser = o.browser; const page = o.page;
    await L.enter(page, { venue }); await page.keyboard.press('KeyV'); await L.settled(page);
    await page.keyboard.press('KeyJ'); await L.step(page, 6);
    L.log(tier, venue, await L.st(page));
    await L.cap(page, 1, `${tier}_${venue}_rest`, 'F');
    await L.look(page, 0, -200); await L.step(page, 2); await L.cap(page, 1, `${tier}_${venue}_half`, 'F'); await L.look(page, 0, 200); await L.step(page, 1);
    for (const v of others) { await page.evaluate((v) => document.querySelector(`[data-stage-venue="${v}"]`).click(), v); await L.step(page, 8); await L.cap(page, 1, `${tier}_${v}_rest`, 'F'); L.log(tier, v, (await L.hands(page)).rig); }
    L.log(tier, 'errors', o.errors.filter((e) => !/ReadPixels/.test(e)));
    await page.close();
  }
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
