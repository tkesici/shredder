// dbg.cjs <url> <waitMs> [js expression evaluated in page]... — boots, waits, prints console output and the expressions.
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const [url, waitMs, ...exprs] = process.argv.slice(2);
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')));
  page.on('console', (m) => console.log('console.' + m.type(), m.text().slice(0, 600)));
  page.on('requestfailed', (r) => console.log('REQFAILED', r.url(), r.failure() && r.failure().errorText));
  page.on('response', (r) => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url()); });
  await page.goto(url);
  await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 300000 });
  await page.waitForTimeout(+waitMs);
  for (const e of exprs) { try { console.log('>>', e, '=>', JSON.stringify(await page.evaluate(e))); } catch (err) { console.log('>> FAILED', e, err.message); } }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
