// thumbs.cjs <port> <publicThumbsDir> <shotFile> — drives the dev-only /?thumbs route and saves the seven pictures.
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs');
(async () => {
  const [port, dir, shotFile] = [+process.argv[2], process.argv[3], process.argv[4]];
  const { browser, page, errors, bootMs } = await L.open(port, { url: `http://localhost:${port}/?thumbs&boot=1`, width: 1280, height: 720 });
  await page.waitForFunction(() => window.__guitarThumbs && Object.keys(window.__guitarThumbs).length === 7, null, { timeout: 400000, polling: 500 });
  const pics = await page.evaluate(() => window.__guitarThumbs);
  fs.mkdirSync(dir, { recursive: true });
  for (const [id, url] of Object.entries(pics)) { const b = Buffer.from(url.split(',')[1], 'base64'); fs.writeFileSync(`${dir}/${id}.webp`, b); console.log(id, b.length, url.slice(0, 22)); }
  await page.waitForTimeout(1500);
  await L.shot(page, shotFile);
  console.log('bootMs', bootMs, 'marks', JSON.stringify(await page.evaluate(() => performance.getEntriesByType('mark').map((m) => [m.name.replace('shredder:', ''), Math.round(m.startTime)]))));
  console.log('report', await page.evaluate(() => document.getElementById('bootReport')?.textContent));
  console.log('errors', JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
