// Break tests on the candidate dev server: thumb 404, 1080p POV pedal print, narrow window, hidden tab, fast camera cycling, switches while walking.
const { boot, fs } = require('./h.cjs');
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/mat-review/out2/brk/' + (process.argv[3] || '');
(async () => {
  const url = process.argv[2];
  const { chromium } = require('playwright');
  const r = { steps: [] };
  const b = await (async () => {
    // boot() of h.cjs has no request hook: patch route before goto by wrapping newPage
    const orig = chromium.launch.bind(chromium);
    chromium.launch = async (o) => { const br = await orig(o); const np = br.newPage.bind(br); br.newPage = async (opts) => { const p = await np(opts); await p.route(/thumbs\/bass\.webp/, (rt) => rt.fulfill({ status: 404, body: '' })); return p; }; return br; };
    return boot(url, { w: 1920, h: 1080 });
  })();
  const { browser, page, errors, enter, snap } = b;
  const step = async (name, fn) => { try { const v = await fn(); r.steps.push({ name, ok: true, v }); } catch (e) { r.steps.push({ name, ok: false, e: String(e).slice(0, 300) }); } fs.writeFileSync(OUT + 'brk.json', JSON.stringify({ ...r, errors }, null, 1)); };
  await step('thumbs', () => page.evaluate(() => [...document.querySelectorAll('img[data-guitar-thumb]')].map((i) => [i.getAttribute('data-guitar-thumb') || i.src.split('/').pop(), i.style.visibility, i.naturalWidth])));
  await page.screenshot({ path: OUT + 'launch1080.jpg', quality: 80 });
  await step('enter', async () => { await enter(); return snap(); });
  await step('pov1080', async () => { await page.evaluate(() => document.querySelector('[data-cam="1"]').click()); await page.waitForTimeout(2500); await page.screenshot({ path: OUT + 'pov1080.jpg', quality: 90 }); return snap(); });
  await step('narrow', async () => { await page.setViewportSize({ width: 480, height: 800 }); await page.waitForTimeout(3000); await page.screenshot({ path: OUT + 'narrow.jpg', quality: 80 }); return snap(); });
  await step('hidden', async () => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForTimeout(2500);
    await page.evaluate(() => { delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForTimeout(2500); await page.screenshot({ path: OUT + 'after_hidden.jpg', quality: 80 }); return snap();
  });
  await step('camcycle', async () => { for (let i = 0; i < 9; i++) { await page.keyboard.press('KeyV'); await page.waitForTimeout(150); } await page.waitForTimeout(1500); await page.screenshot({ path: OUT + 'camcycle.jpg', quality: 80 }); return snap(); });
  await step('walkswitch', async () => {
    await page.evaluate(() => document.querySelector('[data-cam="1"]').click());
    await page.keyboard.down('KeyW');
    await page.evaluate(() => { window.__spy.rec = true; window.__spy.label = 'guitar'; document.querySelector('[data-stage-guitar="ibanez"]').click(); }); await page.waitForTimeout(800);
    await page.evaluate(() => { window.__spy.label = 'venue'; document.querySelector('[data-stage-venue="festival"]').click(); }); await page.waitForTimeout(1200);
    await page.keyboard.up('KeyW'); await page.keyboard.press('KeyY'); await page.keyboard.press('Space'); await page.waitForTimeout(2500);
    await page.screenshot({ path: OUT + 'walkswitch.jpg', quality: 80 }); return snap();
  });
  await step('settings', async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(1000); await page.screenshot({ path: OUT + 'settings.jpg', quality: 70 }); await page.keyboard.press('Escape'); await page.waitForTimeout(800); return snap(); });
  r.log = await page.evaluate(() => window.__spy.log); r.prep = await page.evaluate(() => { const s = window.__shredder.stageScene; return { busy: !!document.querySelector('.is-loading') }; }); r.done = true; fs.writeFileSync(OUT + 'brk.json', JSON.stringify({ ...r, errors }, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
