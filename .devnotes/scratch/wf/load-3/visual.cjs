// node visual.cjs <url> <prefix> [extra]  — what a first-time visitor sees: screenshots as fast as possible from navigation to a few
// seconds after the reveal, then both preview modes, the dock, a narrow window.
const { chromium } = require('playwright'); const fs = require('fs');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const [url, prefix, extra] = process.argv.slice(2);
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|KHR_parallel/.test(m.text()))) errors.push(m.type() + ' ' + m.text().slice(0, 300)); if (extra === 'boot' && m.type() === 'info') console.log(m.text()); });
  await page.addInitScript(`window.__probeOpts = {};`);
  await page.addInitScript({ path: __dirname + '/probe.js' });
  await page.goto(url, { waitUntil: 'commit' });
  const log = []; let i = 0; let revealSeen = 0;
  for (;;) {
    const t = await page.evaluate(() => [Math.round(performance.now()), window.__P ? window.__P.reveal : null, (document.getElementById('bootLoaderPct') || {}).textContent || '', (document.getElementById('bootLoaderStatus') || {}).textContent || '', (document.getElementById('stageReadyText') || {}).textContent || '']).catch(() => null);
    if (!t) continue;
    const file = `${prefix}_${String(i).padStart(2, '0')}.jpg`;
    try { await page.screenshot({ path: file, type: 'jpeg', quality: 78, timeout: 30000 }); } catch (e) { errors.push('shot ' + e.message.slice(0, 60)); }
    const t2 = await page.evaluate(() => Math.round(performance.now()));
    log.push([i, t[0], t2, t[1] && Math.round(t[1]), t[2], t[3], t[4]]); i++;
    if (t[1] !== null) { revealSeen++; if (revealSeen > 7) break; }
    if (i > 150) break; if (t2 - t[0] < 300) await page.waitForTimeout(300 - (t2 - t[0]));
  }
  const click = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
  if (extra !== 'boot') {
    await page.waitForFunction(() => performance.getEntriesByName('shredder:background-idle').length > 0 || [...document.querySelectorAll('[data-char],[data-venue]')].every((b) => !b.disabled), null, { timeout: 300000, polling: 500 }).catch(() => errors.push('idle wait timed out'));
    await page.waitForTimeout(1500); await page.screenshot({ path: `${prefix}_look.jpg`, type: 'jpeg', quality: 85 });
    const dock = await page.$('#guitarChoiceRow'); if (dock) await dock.screenshot({ path: `${prefix}_dock.png` });
    // draws per launch frame, both modes (20 frames each)
    const draws = async () => page.evaluate(() => new Promise((res) => { const P = window.__P; const n0 = P.frames.length; const t0 = performance.now(); const iv = setInterval(() => { if (P.frames.length - n0 >= 12 || performance.now() - t0 > 25000) { clearInterval(iv); res(P.frames.slice(n0).map((f) => f[1])); } }, 100); }));
    const lookDraws = await draws();
    await click('#btnPreviewGuitar'); await page.waitForTimeout(2500); await page.screenshot({ path: `${prefix}_guitar.jpg`, type: 'jpeg', quality: 85 });
    const guitarDraws = await draws();
    await click('#btnPreviewLook');
    await page.setViewportSize({ width: 480, height: 800 }); await page.waitForTimeout(2500); await page.screenshot({ path: `${prefix}_narrow.jpg`, type: 'jpeg', quality: 85 });
    console.log(JSON.stringify({ lookDraws, guitarDraws }));
  } else {
    await page.waitForFunction(() => performance.getEntriesByName('shredder:background-idle').length > 0, null, { timeout: 300000, polling: 500 });
    await page.waitForTimeout(1000); await page.screenshot({ path: `${prefix}_bootreport.png` });
    console.log(await page.evaluate(() => document.getElementById('bootReport') && document.getElementById('bootReport').textContent));
  }
  fs.writeFileSync(`${prefix}_log.json`, JSON.stringify({ log, errors }));
  console.log(log.map((l) => l.join(' | ')).join('\n')); console.log('errors', JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
