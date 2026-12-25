// views_fest.cjs <port> <outdir> — festival (and hall) from identical cameras with the light palette PINNED, so candidate and trunk show the same colours.
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/rv.cjs');
const S2 = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/s2_lib.cjs');
const fs = require('fs');
const [port, out] = [+process.argv[2], process.argv[3]];
const CAMS = ['tps', 'pov', 'front', 'arena'];
const Y = 1.25;
const FREE = {
  pools_behind: { pos: [0, Y + 3.2, -1.8], target: [0, Y, 3.4], fov: 52 },
  pools_wing: { pos: [-7.2, Y + 1.7, 0.6], target: [2, Y, 1.6], fov: 50 },
  deck_close: { pos: [0.4, Y + 0.8, 0.2], target: [1.6, Y, 2.6], fov: 40 },
  tripod_left: { pos: [-5.7, Y + 1.2, -1.5], target: [-7.3, Y + 0.7, -3.2], fov: 40 },
  tripod_right: { pos: [5.7, Y + 1.2, -1.5], target: [7.3, Y + 0.7, -3.2], fov: 40 },
  tripods_far: { pos: [0, Y + 2.4, 9.5], target: [0, Y + 0.9, -3.2], fov: 58 },
  farcrowd: { pos: [0, Y + 2.2, 5.5], target: [0, 1.2, 16], fov: 50 },
  tower_corner: { pos: [2.6, 8.3, 12.4], target: [0.85, 7.46, 14.0], fov: 10 },
  tower_feet: { pos: [2.2, 2.6, 11.2], target: [0, 0.4, 14.6], fov: 40 },
};
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port, { spy: false });
  const log = { port, bootMs, stats: {} };
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  for (const venue of ['festival', 'hall']) {
    await R.setVenue(page, venue);
    await R.freeze(page);
    for (const palette of venue === 'festival' ? [0, 2] : [1]) {
      for (let cam = 0; cam < 4; cam++) {
        await R.clickCam(page, cam);
        log.stats[`p${palette}_${venue}_${CAMS[cam]}`] = (await S2.det(page, `${out}/p${palette}_${venue}_${CAMS[cam]}.jpg`, { steps: 100, elapsed: 40, palette, hype: 0.3, beat: 0 })).stats;
      }
      await R.clickCam(page, 2);
      await S2.det(page, null, { steps: 100, elapsed: 40, palette, hype: 0.3, beat: 0, noImage: true });
      for (const [name, cam] of Object.entries(FREE)) {
        if (venue === 'hall' && /tower|farcrowd/.test(name)) continue;
        if (palette === 2 && /tower|tripod/.test(name)) continue;
        log.stats[`p${palette}_${venue}_f_${name}`] = (await S2.det(page, `${out}/p${palette}_${venue}_f_${name}.jpg`, { steps: 0, cam, palette, hype: 0.3, beat: 0 })).stats;
      }
    }
  }
  log.errors = errors;
  fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log(JSON.stringify(log).slice(0, 600));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
