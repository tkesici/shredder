// job.cjs <port> <label>: thumbs, launch close-ups of the re-baked guitars, cymbals, minimal-tier filtering check.
const H = require('/tmp/claude-0/s/767637191183/scratchpad/wf/mat-review/t/h.cjs'); const fs = H.fs;
const [port, label] = process.argv.slice(2); const OUT = `${H.S}/wf/mat-3/out/${label}`; fs.mkdirSync(OUT, { recursive: true });
const log = { label, pics: {}, snaps: {} }; const save = () => fs.writeFileSync(`${OUT}/log.json`, JSON.stringify(log, null, 1));
(async () => {
  const b = await H.boot(`http://localhost:${port}/?thumbs`); const { page } = b; log.bootMs = b.bootMs;
  await page.waitForFunction(() => window.__guitarThumbs && Object.keys(window.__guitarThumbs).length === 7, null, { timeout: 240000 });
  const thumbs = await page.evaluate(() => window.__guitarThumbs);
  for (const [g, url] of Object.entries(thumbs)) fs.writeFileSync(`${OUT}/thumb_${g}.webp`, Buffer.from(url.split(',')[1], 'base64'));
  await page.evaluate(() => { const p = document.getElementById('guitarThumbStudio'); if (p) p.style.display = 'none'; });
  for (const g of ['acoustic', 'classical']) {
    await b.epick(`[data-guitar="${g}"]`); await page.waitForTimeout(600);
    if (g === 'acoustic') await b.freeze();
    await page.evaluate(() => window.__shredder.stageScene.setPreviewMode('guitar'));
    await b.det(null, { steps: 30, noImage: true, stats: false });
    for (const [n, spin] of [['a', 0], ['b', 0.7]]) log.pics[`${g}_spin_${n}`] = await b.det(`${OUT}/${g}_spin_${n}.jpg`, { steps: 0, pre: `s.previewGuitarSpin = ${spin};` });
    await b.det(null, { steps: 0, noImage: true, stats: false, pre: 's.previewGuitarSpin = 0;' });
    for (const [n, pos, target, fov] of [['body', [-0.25, 0.1, 0.5], [-0.28, 0.0, 0.0], 34], ['head', [0.42, 0.05, 0.22], [0.42, 0.0, 0.0], 32]]) {
      const c = await b.guitarCam('preview', pos, target, fov); if (!c) continue;
      log.pics[`${g}_cu_${n}`] = await b.det(`${OUT}/${g}_cu_${n}.jpg`, { steps: 0, cam: c, pre: 's.previewGuitarSpin = 0;' });
    }
    save();
  }
  log.errors = b.errors; save(); console.log(JSON.stringify({ boot: b.bootMs, errors: b.errors.filter((e) => !/ReadPixels/.test(e)).slice(0, 5) }));
  await b.browser.close();
})().catch((e) => { console.error('FAILED', e); log.fail = String(e); save(); process.exit(1); });
