// launch.cjs <port> <label>: ?thumbs pictures, three launch rounds (memory), launch guitar close-ups of the seven guitars.
const H = require('./h.cjs'); const fs = H.fs;
const [port, label] = process.argv.slice(2); const OUT = `${H.S}/wf/mat-review/out/launch_${label}`; fs.mkdirSync(OUT, { recursive: true });
const log = { label, snaps: {}, pics: {}, errors: null }; const save = () => fs.writeFileSync(`${OUT}/log.json`, JSON.stringify(log, null, 1));
(async () => {
  const b = await H.boot(`http://localhost:${port}/?thumbs`); const { page } = b; log.bootMs = b.bootMs;
  log.snaps.launch0 = await b.snap();
  const GUITARS = ['sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass', 'strat']; const CHARS = ['devon', 'chloe', 'maya', 'alex']; const VENUES = ['club', 'festival', 'hall'];
  for (let round = 1; round <= 3; round++) {
    for (const g of GUITARS) await b.epick(`[data-guitar="${g}"]`);
    for (const c of CHARS) await b.epick(`[data-char="${c}"]`);
    for (const v of VENUES) await b.epick(`[data-venue="${v}"]`);
    await page.waitForTimeout(1200);
    log.snaps['launch' + round] = await b.snap(); console.log('launch' + round, JSON.stringify(log.snaps['launch' + round])); save();
  }
  await page.waitForFunction(() => window.__guitarThumbs && Object.keys(window.__guitarThumbs).length === 7, null, { timeout: 240000 });
  const thumbs = await page.evaluate(() => window.__guitarThumbs);
  for (const [g, url] of Object.entries(thumbs)) fs.writeFileSync(`${OUT}/thumb_${g}.webp`, Buffer.from(url.split(',')[1], 'base64'));
  await page.evaluate(() => { const p = document.getElementById('guitarThumbStudio'); if (p) p.style.display = 'none'; });
  await page.screenshot({ path: `${OUT}/launch_page.jpg`, type: 'jpeg', quality: 90, timeout: 120000 });
  log.thumbSrc = await page.evaluate(() => [...document.querySelectorAll('img[data-guitar-thumb]')].map((i) => [i.dataset.guitarThumb, i.naturalWidth, getComputedStyle(i).visibility]));
  for (const g of ['strat', 'sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass']) {
    await b.epick(`[data-guitar="${g}"]`); await page.waitForTimeout(600);
    if (g === 'strat') { await page.screenshot({ path: `${OUT}/page_${g}.jpg`, type: 'jpeg', quality: 90, timeout: 120000 }); log.mode = await page.evaluate(() => window.__shredder.stageScene.previewMode); await b.freeze(); }
    await page.evaluate(() => window.__shredder.stageScene.setPreviewMode('guitar'));
    await b.det(null, { steps: 30, noImage: true, stats: false });
    for (const [n, spin] of [['a', 0], ['b', 0.7], ['c', 3.14], ['d', 5.6]]) log.pics[`${g}_spin_${n}`] = await b.det(`${OUT}/${g}_spin_${n}.jpg`, { steps: 0, pre: `s.previewGuitarSpin = ${spin};` });
    await b.det(null, { steps: 0, noImage: true, stats: false, pre: 's.previewGuitarSpin = 0;' });
    for (const [n, pos, target, fov] of [['board', [0.17, 0.06, 0.2], [0.17, 0.0, 0.02], 30], ['graze', [0.52, 0.03, 0.09], [0.1, 0.0, 0.02], 28], ['body', [-0.25, 0.1, 0.5], [-0.28, 0.0, 0.0], 34], ['bridge', [-0.3, -0.12, 0.2], [-0.36, 0.0, 0.02], 34], ['head', [0.42, 0.05, 0.22], [0.42, 0.0, 0.0], 32]]) {
      const c = await b.guitarCam('preview', pos, target, fov); if (!c) { log.pics[`${g}_cu_${n}`] = 'no guitar'; continue; }
      log.pics[`${g}_cu_${n}`] = await b.det(`${OUT}/${g}_cu_${n}.jpg`, { steps: 0, cam: c, pre: 's.previewGuitarSpin = 0;' });
    }
    save();
  }
  log.snaps.end = await b.snap(); log.errors = b.errors; save(); console.log('errors', JSON.stringify(b.errors.slice(0, 6)), 'boot', b.bootMs, 'mode', log.mode);
  await b.browser.close();
})().catch((e) => { console.error('FAILED', e); log.fail = String(e); save(); process.exit(1); });
