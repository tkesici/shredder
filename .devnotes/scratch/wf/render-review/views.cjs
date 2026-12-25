// views.cjs <port> <outdir> [query]  — identical cameras before/after: 3 venues x 4 cams, stress lights, close-ups.
const R = require('./rv.cjs');
const fs = require('fs');
const [port, out, query] = [+process.argv[2], process.argv[3], process.argv[4] || ''];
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
  const log = { port, query, bootMs };
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  await page.evaluate(() => { const s = window.__shredder.stageScene; s.elapsed = 40; });
  for (const venue of ['hall', 'club', 'festival']) {
    await R.setVenue(page, venue);
    for (let cam = 0; cam < 4; cam++) {
      await R.clickCam(page, cam);
      await R.stepRender(page, `${out}/v_${venue}_${CAMS[cam]}.jpg`, { steps: 100 });
    }
  }
  // Stress: full hype on a downbeat (blinders, lens flares, bloom at their strongest)
  await R.setVenue(page, 'hall');
  for (let cam = 0; cam < 4; cam++) {
    await R.clickCam(page, cam);
    await R.stepRender(page, null, { steps: 100 });
    await page.evaluate(() => { const s = window.__shredder.stageScene; s.setHype(1); s.triggerBeat(true); });
    await R.stepRender(page, `${out}/hype_hall_${CAMS[cam]}.jpg`, { steps: 1, dt: 1 / 120 });
    await page.evaluate(() => { const s = window.__shredder.stageScene; s.setHype(0.3); });
  }
  // Close-ups from free cameras (front camera mode so the lead is on show)
  await R.clickCam(page, 2);
  await R.stepRender(page, null, { steps: 100 });
  for (const [name, spec] of Object.entries(CLOSE)) await R.freeShot(page, `${out}/c_${name}.jpg`, spec);
  log.info = await page.evaluate(() => { const r = window.__shredder.stageScene.engine.renderer; return { programs: r.info.programs.length, mem: { ...r.info.memory }, canvas: [r.domElement.width, r.domElement.height] }; });
  log.errors = errors;
  fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log(JSON.stringify(log));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
