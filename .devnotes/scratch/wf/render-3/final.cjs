// final.cjs <port> <outdir> — hall, pinned frame: tier pictures for TPS / POV / Front, the AO on/off pair of the front view,
// the light-shaft pass with its depth lookup moved off the texel corner (does that lookup matter?), and GL draw calls +
// triangles per frame for every tier and camera with a standing lead (averaged over the shadow maps' 4-frame cycle).
const { R, L, det } = require('./rl.cjs');
const fs = require('fs');
const [port, out] = [+process.argv[2], process.argv[3]];
const CAMS = ['tps', 'pov', 'front', 'arena'];
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port);
  const log = { port, bootMs, draws: {}, stats: {} };
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  const pipeline = await page.evaluate(() => typeof window.__shredder.stageScene.engine.setFilmLook === 'function');
  const tiers = pipeline ? ['full', 'reduced', 'minimal'] : ['baseline'];
  const measure = (tier) => page.evaluate((tier) => {
    const s = window.__shredder.stageScene; const r = s.engine.renderer; const c = window.__gl.counts;
    if (tier !== 'baseline') s.engine.setQualityTier(tier);
    const draws = () => { let d = 0; for (const k in c) if (/^draw/.test(k)) d += c[k]; return d; };
    const step = () => { s.hype = 0.3; s.beatPulse = 0; s.update(1 / 60); s.cullCrowd(); s.engine.render(s.camera, performance.now()); };
    for (let i = 0; i < 4; i++) step();
    const a = draws(); let tris = 0; const perFrame = [];
    for (let i = 0; i < 8; i++) { const b = draws(); step(); perFrame.push(draws() - b); tris += r.info.render.triangles; }
    return { draws: (draws() - a) / 8, perFrame, tris: Math.round(tris / 8) };
  }, tier);
  for (let cam = 0; cam < 4; cam++) {
    await R.clickCam(page, cam);
    await det(page, null, { steps: 100, elapsed: 40, stats: false });
    for (const tier of tiers) {
      if (cam < 3) {
        const a = await det(page, `${out}/t_${CAMS[cam]}_${tier}.png`, { pre: tier === 'baseline' ? '' : `s.engine.setQualityTier('${tier}')`, elapsed: 43.3334 });
        log.stats[`${CAMS[cam]}_${tier}`] = a.stats;
      }
      log.draws[`${CAMS[cam]}_${tier}`] = await measure(tier);
    }
    if (pipeline) await page.evaluate(() => window.__shredder.stageScene.engine.setQualityTier('full'));
    if (cam === 2 && pipeline) {
      const NOGRAIN = `s.__look = s.__look || s.engine.post.look; s.engine.setFilmLook({ ...s.__look, grain: 0 });`;
      await det(page, `${out}/ao_on.png`, { pre: NOGRAIN, elapsed: 43.3334, stats: false });
      await det(page, `${out}/ao_off.png`, { pre: `s.engine.setFilmLook({ ...s.__look, grain: 0, ambientOcclusion: 0 });`, elapsed: 43.3334, stats: false });
      await det(page, `${out}/haze_a.png`, { pre: NOGRAIN, elapsed: 43.3334, stats: false });
      log.hazePatched = await page.evaluate(() => {
        const s = window.__shredder.stageScene; const m = s.lightRig.beams.material;
        const from = 'gl_FragCoord.xy * uHazeTexel'; if (!m.fragmentShader.includes(from)) return false;
        s.__beamSrc = m.fragmentShader; m.fragmentShader = m.fragmentShader.replace(from, '(gl_FragCoord.xy - 0.25) * uHazeTexel'); m.needsUpdate = true; return true;
      });
      await det(page, `${out}/haze_b.png`, { elapsed: 43.3334, stats: false });
      await page.evaluate(() => { const s = window.__shredder.stageScene; const m = s.lightRig.beams.material; if (s.__beamSrc) { m.fragmentShader = s.__beamSrc; m.needsUpdate = true; } s.engine.setFilmLook(s.__look); });
    }
  }
  log.errors = errors;
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  for (const [k, v] of Object.entries(log.draws)) console.log(k.padEnd(18), `draws/frame ${v.draws.toFixed(1)} [${v.perFrame.join(' ')}] tris ${v.tris}`);
  console.log(JSON.stringify({ bootMs, hazePatched: log.hazePatched, errors }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
