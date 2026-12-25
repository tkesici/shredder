// tune.cjs <port> <outdir> <variants.json> [cams=0,1,2] — renders run-time variants of a venue's lighting / deck colour
// from the game cameras, on the pinned frame, and prints their luma statistics. variants.json:
// { "hall": { "name": "js run with (s, rig, deck, mood, THREE)" , ... }, "club": {...} }
const { R, L, det } = require('./rl.cjs');
const fs = require('fs');
const [port, out, specFile, camArg] = [+process.argv[2], process.argv[3], process.argv[4], process.argv[5] || '0,1,2'];
const spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
const CAMS = ['tps', 'pov', 'front', 'arena'];
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port);
  const log = { port, bootMs, stats: {} };
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  for (const venue of Object.keys(spec)) {
    await R.setVenue(page, venue);
    for (const cam of camArg.split(',').map(Number)) {
      await R.clickCam(page, cam);
      await det(page, null, { steps: 100, elapsed: 40, stats: false });
      for (const [name, js] of Object.entries(spec[venue])) {
        const pre = `const rig = s.lightRig; const mood = rig.mood; let deck = null; s.scene.traverse((o) => { const m = o.material; if (o.visible && m && m.customProgramCacheKey && m.customProgramCacheKey() === 'floor-spots' && o.parent && o.parent.visible) deck = m; }); ${js}`;
        const a = await det(page, `${out}/${venue}_${CAMS[cam]}_${name}.jpg`, { pre, steps: 1, dt: 0, quality: 0.9 });
        log.stats[`${venue}_${CAMS[cam]}_${name}`] = a.stats;
      }
    }
  }
  log.errors = errors;
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  for (const [k, v] of Object.entries(log.stats)) console.log(k.padEnd(34), `mean ${v.mean.toFixed(3)} med ${v.med.toFixed(3)} dark ${v.dark.toFixed(1)} le2 ${v.le2.toFixed(1)} clip ${v.clip}`);
  console.log(JSON.stringify({ bootMs, errors }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
