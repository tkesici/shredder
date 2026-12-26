// bootreport.cjs <url> <file> — production build with ?boot=1: waits for background-idle, prints the panel text, screenshot.
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const { chromium } = require('playwright');
(async () => {
  const [url, file] = process.argv.slice(2);
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url + '?boot=1');
  await page.waitForFunction(() => performance.getEntriesByName('shredder:background-idle').length > 0, null, { timeout: 300000, polling: 500 });
  await page.waitForTimeout(1500);
  console.log(await page.evaluate(() => document.getElementById('bootReport')?.textContent));
  await L.shot(page, file);
  console.log('errors', JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
