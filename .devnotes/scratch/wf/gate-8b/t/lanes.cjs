// lanes.cjs <port> <label> — rhythm panel geometry on the stage at short window heights, both layouts (TPS bottom, POV).
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/gate-8b/out';
(async () => {
  const port = +process.argv[2], label = process.argv[3];
  const { browser, page, errors } = await L.open(port, { width: 960, height: 600 });
  await L.enterStage(page, {});
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden') && !document.querySelector('.is-loading'), null, { timeout: 240000 });
  await page.evaluate(() => window.__shredder.controller.setMode('rhythm')); await page.waitForTimeout(500);
  for (const cam of [0, 1]) {
    await L.setCam(page, cam, 600);
    for (const [w, h] of [[1280, 720], [960, 540], [854, 480], [800, 460], [1024, 440], [667, 375], [568, 320]]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(600);
      const r = await page.evaluate(() => { const c = document.getElementById('rhythmCanvas').getBoundingClientRect(); const ls = [...document.querySelectorAll('[data-lane]')].map((b) => b.getBoundingClientRect());
        const top = [...document.querySelectorAll('#hudRoot > *')][0].getBoundingClientRect(); const start = document.getElementById('btnStartSong').getBoundingClientRect();
        return { canvas: [Math.round(c.top), Math.round(c.bottom), Math.round(c.height)], lanes: ls.length ? [Math.round(Math.min(...ls.map((b) => b.top))), Math.round(Math.max(...ls.map((b) => b.bottom)))] : null, topBarBottom: Math.round(top.bottom), start: [Math.round(start.top), Math.round(start.bottom)], vh: innerHeight }; });
      const off = r.lanes && r.lanes[1] > r.vh; console.log(label, 'cam' + cam, w + 'x' + h, JSON.stringify(r), off ? 'LANES_OFFSCREEN' : '');
      if ((w === 854 || w === 667) ) await page.screenshot({ path: `${OUT}/lanes_${label}_cam${cam}_${w}x${h}.jpg`, type: 'jpeg', quality: 65, timeout: 120000 });
    }
    await page.setViewportSize({ width: 960, height: 600 }); await page.waitForTimeout(400);
  }
  console.log('errors', JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
