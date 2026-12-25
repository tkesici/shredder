// s2_views.cjs <port> <outdir> [parts]  — deterministic player views + close-ups, identical on baseline and trunk.
// parts: v = venue views, t = tiers (trunk only), c = close-ups
const { R, det, freezeAll } = require('./s2_lib.cjs');
const fs = require('fs');
const [port, out, parts = 'vtc'] = [+process.argv[2], process.argv[3], process.argv[4]];
const CAMS = ['tps', 'pov', 'front', 'arena'];
const Y = 1.25;
const CLOSE = {
  lead_front: { rel: true, pos: [0.7, 1.45, 3.3], target: [0, 0.95, 0], fov: 36 },
  guitar_body: { rel: true, pos: [0.05, 1.12, 0.95], target: [-0.12, 1.02, 0.18], fov: 26 },
  fretboard: { rel: true, pos: [0.75, 1.42, 0.75], target: [0.42, 1.22, 0.2], fov: 22 },
  feet: { rel: true, pos: [1.0, 0.4, 1.5], target: [0, 0.05, -0.2], fov: 34 },
  amp: { pos: [-3.5, Y + 0.85, -0.6], target: [-5.2, Y + 0.4, -2.75], fov: 36 },
  drums: { pos: [1.9, Y + 1.5, 0.0], target: [-0.1, Y + 0.85, -3.35], fov: 40 },
  floor_graze: { pos: [-3.2, Y + 0.28, 4.6], target: [2.2, Y, -2.2], fov: 46 },
  beams: { pos: [6.5, Y + 1.7, 7.0], target: [-0.5, Y + 4.4, -3.2], fov: 52 },
  wedge_pedals: { pos: [1.3, Y + 0.9, 2.6], target: [0.6, Y + 0.05, 4.7], fov: 42 },
  truss_pa: { pos: [-2.0, Y + 1.2, 6.5], target: [-7.5, Y + 4.2, 3.5], fov: 50 },
};
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port, { spy: false });
  const log = { port, bootMs, stats: {} };
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await freezeAll(page);
  const isTrunk = await page.evaluate(() => typeof window.__shredder.stageScene.engine.setQualityTier === 'function');
  const base = { elapsed: 40, beat: 0, hype: 0.3, palette: 0 };
  const t0 = Date.now();
  if (parts.includes('v')) {
    for (const venue of ['hall', 'club', 'festival']) {
      await R.setVenue(page, venue);
      const cams = venue === 'hall' ? [0, 1, 2, 3] : venue === 'club' ? [0, 1, 2] : [0, 1, 3];
      for (const cam of cams) {
        await R.clickCam(page, cam);
        const r = await det(page, `${out}/v_${venue}_${CAMS[cam]}.jpg`, { ...base, steps: 90 });
        log.stats[`v_${venue}_${CAMS[cam]}`] = { ...r.stats, calls: r.info.calls, err: r.info.glError };
        if (isTrunk && parts.includes('t') && cam < 2 && venue !== 'club') {
          for (const tier of ['reduced', 'minimal']) {
            const rt = await det(page, `${out}/t_${venue}_${CAMS[cam]}_${tier}.jpg`, { ...base, steps: 2, pre: `s.engine.setQualityTier('${tier}')` });
            log.stats[`t_${venue}_${CAMS[cam]}_${tier}`] = { ...rt.stats, calls: rt.info.calls, err: rt.info.glError };
          }
          await page.evaluate(() => window.__shredder.stageScene.engine.setQualityTier('full'));
        }
      }
    }
  }
  if (parts.includes('c')) {
    await R.setVenue(page, 'hall');
    await R.clickCam(page, 2);
    await det(page, null, { ...base, steps: 90, noImage: true, stats: false });
    for (const [name, spec] of Object.entries(CLOSE)) {
      const r = await det(page, `${out}/c_${name}.jpg`, { ...base, steps: 0, cam: spec });
      log.stats[`c_${name}`] = r.stats;
    }
  }
  log.ms = Date.now() - t0;
  log.errors = errors;
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(`${out}/log_${parts}.json`, JSON.stringify(log, null, 1));
  for (const [k, v] of Object.entries(log.stats)) console.log(port, k.padEnd(28), JSON.stringify(v));
  console.log('boot', bootMs, 'work', log.ms, 'errors', JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
