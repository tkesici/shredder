// probe5.cjs <port> <outdir> — F5: the dotted line right of the mic stand, seen from the front camera's place with a long
// lens while a mover's pool lies on it: as shown / shadows off / wear map flat / AO off. Also dumps the wear map.
const { R, L, det, save } = require('./rl.cjs');
const fs = require('fs');
const [port, out] = [+process.argv[2], process.argv[3]];
const Y = 1.25;
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port);
  const log = { port, bootMs };
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 2, settleMs: 300 });
  await R.freeze(page);
  await det(page, null, { steps: 100, elapsed: 37.6, stats: false });
  const ZOOM = { pos: [1.25, 2.93, 6.0], target: [-0.75, Y, 3.75], fov: 17 };
  const WIDE = { pos: [1.25, 2.93, 6.0], target: [-0.6, Y, 3.4], fov: 40 };
  await det(page, `${out}/z_a.png`, { cam: ZOOM, stats: false });
  await det(page, `${out}/w_a.jpg`, { cam: WIDE, stats: false });
  await det(page, `${out}/z_noshadow.png`, { cam: ZOOM, stats: false, pre: 's.lightRig.key.shadow.intensity = 0; s.lightRig.followSpot.shadow.intensity = 0;' });
  log.wear = await page.evaluate(() => {
    const s = window.__shredder.stageScene; s.lightRig.key.shadow.intensity = 1; s.lightRig.followSpot.shadow.intensity = 1;
    let tex = null; s.scene.traverse((o) => { const m = o.material; if (m && m.roughnessMap && m.roughnessMap.isDataTexture) tex = m.roughnessMap; });
    if (!tex) return null;
    const { data, width, height } = tex.image;
    const c = document.createElement('canvas'); c.width = width; c.height = height; const ctx = c.getContext('2d'); const img = ctx.createImageData(width, height);
    for (let i = 0; i < width * height; i++) { img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = data[i * 4 + 1]; img.data[i * 4 + 3] = 255; }
    ctx.putImageData(img, 0, 0);
    s.__wear = tex; s.__wearData = data.slice();
    data.fill(143); tex.needsUpdate = true;
    return { width, height, png: c.toDataURL('image/png') };
  });
  if (log.wear) { save(`${out}/wear.png`, log.wear.png); delete log.wear.png; }
  await det(page, `${out}/z_nowear.png`, { cam: ZOOM, stats: false });
  await page.evaluate(() => { const s = window.__shredder.stageScene; if (s.__wear) { s.__wear.image.data.set(s.__wearData); s.__wear.needsUpdate = true; } });
  await det(page, `${out}/z_noao.png`, { cam: ZOOM, stats: false, pre: `s.engine.setQualityTier('reduced')` });
  log.errors = errors;
  fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log(JSON.stringify(log));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
