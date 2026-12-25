// views2.cjs <port> <outdir> [query] [parts] — the reviewer's views.cjs with every frame pinned (show time 43.33 s, beat 0,
// hype 0.3, palette step 0, fresh shadow maps): 3 venues x 4 cams (+ the same frames with a neutral grade, numbers only),
// stress frames, close-ups, launch screen. parts: any of v (views) h (hype) c (close-ups), default "vhc".
const { R, L, det } = require('./rl.cjs');
const fs = require('fs');
const [port, out, query, parts] = [+process.argv[2], process.argv[3], process.argv[4] || '', process.argv[5] || 'vhc'];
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
  micstand: { pos: [-0.3, Y + 0.55, 2.2], target: [-1.35, Y + 0.1, 3.45], fov: 34 },
};
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port, { query });
  const log = { port, query, bootMs, stats: {}, plain: {} };
  await page.waitForTimeout(1500);
  await L.shot(page, `${out}/launch.jpg`);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  const pipeline = await page.evaluate(() => typeof window.__shredder.stageScene.engine.setFilmLook === 'function');
  if (parts.includes('v')) {
    for (const venue of ['hall', 'club', 'festival']) {
      await R.setVenue(page, venue);
      for (let cam = 0; cam < 4; cam++) {
        await R.clickCam(page, cam);
        const name = `v_${venue}_${CAMS[cam]}`;
        const a = await det(page, `${out}/${name}.jpg`, { steps: 100, elapsed: 40 });
        log.stats[name] = a.stats; log.tier = a.tier;
        if (pipeline) log.plain[name] = (await det(page, null, { plain: true })).stats;
      }
    }
  }
  await R.setVenue(page, 'hall');
  if (parts.includes('h')) {
    for (let cam = 0; cam < 4; cam++) {
      await R.clickCam(page, cam);
      const a = await det(page, `${out}/hype_hall_${CAMS[cam]}.jpg`, { steps: 100, elapsed: 40, beat: 1, hype: 1 });
      log.stats[`hype_hall_${CAMS[cam]}`] = a.stats;
    }
  }
  if (parts.includes('c')) {
    await R.clickCam(page, 2);
    await det(page, null, { steps: 100, elapsed: 40, stats: false });
    for (const [name, cam] of Object.entries(CLOSE)) await det(page, `${out}/c_${name}.jpg`, { cam, stats: false });
  }
  log.info = await page.evaluate(() => { const r = window.__shredder.stageScene.engine.renderer; return { programs: r.info.programs.length, mem: { ...r.info.memory }, canvas: [r.domElement.width, r.domElement.height] }; });
  log.errors = errors;
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log(JSON.stringify({ bootMs, tier: log.tier, info: log.info, errors }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
