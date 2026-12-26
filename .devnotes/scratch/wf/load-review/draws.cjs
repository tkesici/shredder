// node draws.cjs <url> — GL draw calls per drawn launch frame (both preview modes), read from the probe's own per-frame log.
const { chromium } = require('playwright');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await page.addInitScript(`window.__probeOpts = {};`);
  await page.addInitScript({ path: __dirname + '/probe.js' });
  await page.goto(process.argv[2]);
  await page.waitForFunction(() => window.__P && window.__P.reveal !== null, null, { timeout: 400000, polling: 200 });
  await page.waitForFunction(() => performance.getEntriesByName('shredder:background-idle').length > 0 || (performance.getEntriesByName('shredder:reveal').length === 0 && [...document.querySelectorAll('[data-char],[data-venue]')].every((b) => !b.disabled)), null, { timeout: 400000, polling: 500 });
  const sample = async () => { await page.waitForTimeout(1500); await page.evaluate(() => { window.__P.frames.length = 0; }); await page.waitForTimeout(14000); return page.evaluate(() => window.__P.frames.filter((f) => f[1] > 0).map((f) => f[1])); };
  const look = await sample();
  await page.evaluate(() => document.getElementById('btnPreviewGuitar').click());
  const closeUp = await sample();
  const avg = (a) => +(a.reduce((s, v) => s + v, 0) / a.length).toFixed(1);
  console.log(JSON.stringify({ url: process.argv[2], look, lookAvg: avg(look), closeUp, closeUpAvg: avg(closeUp) }));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
