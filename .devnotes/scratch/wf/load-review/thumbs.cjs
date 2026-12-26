// node thumbs.cjs <port> — regenerates the dock pictures through the dev route and saves them for comparison with public/thumbs.
const { chromium } = require('playwright'); const fs = require('fs');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${process.argv[2]}/?thumbs`);
  await page.waitForFunction(() => window.__guitarThumbs && Object.keys(window.__guitarThumbs).length === 7, null, { timeout: 400000, polling: 500 });
  const pics = await page.evaluate(() => window.__guitarThumbs);
  fs.mkdirSync(__dirname + '/out/thumbs', { recursive: true });
  for (const [id, url] of Object.entries(pics)) fs.writeFileSync(`${__dirname}/out/thumbs/${id}.webp`, Buffer.from(url.split(',')[1], 'base64'));
  await page.screenshot({ path: __dirname + '/out/thumbs/studio.jpg', type: 'jpeg', quality: 85 });
  console.log('thumbs', Object.keys(pics).join(','), 'errors', JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
