// views3.cjs <port> <outdir> [query] — gate-3: identical cameras on candidate and trunk. 3 venues x 4 game cameras, free cameras on
// the deck pools, the follow spot, the tripods and the festival tower; draw calls per frame per view; programs; link events after boot.
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/rv.cjs');
const S2 = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/s2_lib.cjs');
const fs = require('fs');
const [port, out, query] = [+process.argv[2], process.argv[3], process.argv[4] || ''];
const CAMS = ['tps', 'pov', 'front', 'arena'];
const Y = 1.25;
const FOLLOW = { hall: [0, 8.4, 13.5], club: [0, 6.4, 12.8], festival: [0, 9.0, 14.0] };
const FREE = (venue) => ({
  pools_behind: { pos: [0, Y + 3.2, -1.8], target: [0, Y, 3.4], fov: 52 },
  pools_wing: { pos: [-7.2, Y + 1.7, 0.6], target: [2, Y, 1.6], fov: 50 },
  deck_close: { pos: [0.4, Y + 0.8, 0.2], target: [1.6, Y, 2.6], fov: 40 },
  tripod_left: { pos: [-5.7, Y + 1.2, -1.5], target: [-7.3, Y + 0.7, -3.2], fov: 40 },
  tripod_right: { pos: [5.7, Y + 1.2, -1.5], target: [7.3, Y + 0.7, -3.2], fov: 40 },
  tripod_shadow: { pos: [-6.2, Y + 3.6, -1.2], target: [-7.3, Y, -3.2], fov: 40 },
  tripods_far: { pos: [0, Y + 2.4, 9.5], target: [0, Y + 0.9, -3.2], fov: 58 },
  followspot: { pos: [0.4, Y + 1.9, -0.7], target: FOLLOW[venue], fov: 30 },
  ...(venue === 'festival' ? {
    tower_from_stage: { pos: [0.4, Y + 1.8, 1.2], target: [0, 5, 14.8], fov: 34 },
    tower_side: { pos: [7.5, 3.2, 9.5], target: [0, 4.6, 14.8], fov: 46 },
    tower_base: { pos: [3.6, 1.7, 11.4], target: [0, 0.9, 14.8], fov: 46 },
    tower_top: { pos: [3.2, 12.5, 10.6], target: [0, 7.5, 14.8], fov: 46 },
    tower_from_foh: { pos: [0, 6, 25], target: [0, 4.5, 0], fov: 46 },
    tower_wide_arena: { pos: [-14, 9, 22], target: [0, 4, 8], fov: 50 },
  } : {}),
});
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port, { query });
  const log = { port, query, bootMs, draws: {}, stats: {} };
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  await page.evaluate(() => { const s = window.__shredder.stageScene; s.elapsed = 40; });
  const draws = async (name) => {
    await R.setPhase(page, name);
    await R.stepRender(page, null, { steps: 0, renders: 4 });
    const c = (await R.glState(page)).counts; let n = 0;
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) n += c[`${k}@${name}`] || 0;
    log.draws[name] = n / 4;
    await R.setPhase(page, 'play');
  };
  for (const venue of ['hall', 'club', 'festival']) {
    await R.setPhase(page, 'switch');
    await R.setVenue(page, venue);
    await R.setPhase(page, 'play');
    for (let cam = 0; cam < 4; cam++) {
      await R.clickCam(page, cam);
      await page.evaluate(() => { const s = window.__shredder.stageScene; s.elapsed = 40; });
      await R.stepRender(page, `${out}/v_${venue}_${CAMS[cam]}.jpg`, { steps: 100 });
      await draws(`v_${venue}_${CAMS[cam]}`);
    }
    await R.clickCam(page, 2);
    await page.evaluate(() => { const s = window.__shredder.stageScene; s.elapsed = 40; });
    await R.stepRender(page, null, { steps: 100 });
    for (const [name, cam] of Object.entries(FREE(venue))) {
      const res = await S2.det(page, `${out}/f_${venue}_${name}.jpg`, { steps: 0, cam, hype: 0.3, beat: 0 });
      log.stats[`f_${venue}_${name}`] = res.stats;
    }
  }
  const st = await R.glState(page);
  log.programs = st.programs; log.mem = st.mem; log.live = st.live; log.linksAfterBoot = st.events.filter((e) => e.n === 'linkProgram').map((e) => `${e.phase}: ${e.sig}`.slice(0, 160));
  log.errors = errors;
  fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log(JSON.stringify(log).slice(0, 1500));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
