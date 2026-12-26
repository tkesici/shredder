// bootshot.cjs <url> <file> — the boot screen with its spinner, a moment after the warm-up has started.
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const { chromium } = require('playwright');
(async () => {
  const [url, file] = process.argv.slice(2);
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
  await page.goto(url);
  await page.waitForFunction(() => /Preparing shaders/.test(document.getElementById('bootLoaderStatus')?.textContent || ''), null, { timeout: 120000, polling: 50 });
  await page.waitForTimeout(2500);
  await L.shot(page, file);
  console.log(await page.evaluate(() => document.getElementById('bootLoaderPct').textContent + ' | ' + document.getElementById('bootLoaderStatus').textContent));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
