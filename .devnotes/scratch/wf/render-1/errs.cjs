// usage: node errs.cjs <port> [waitMs] -> prints unique console errors/warnings during boot (full text)
const { chromium } = require('playwright');
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/rl.cjs');
(async () => {
  const browser = await chromium.launch({ args: R.GL_ARGS });
  const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
  const seen = new Map();
  const note = (t) => seen.set(t, (seen.get(t) || 0) + 1);
  page.on('pageerror', (e) => note('PAGEERROR ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 6).join('\n')));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') note(m.type() + ' ' + m.text().slice(0, 3000)); });
  await page.goto(`http://localhost:${+process.argv[2]}/`);
  await page.waitForTimeout(+process.argv[3] || 30000);
  for (const [t, n] of seen) console.log(`x${n} ${t}\n`);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
