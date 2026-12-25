// usage: node views.cjs <port> <outDir> <quality|-> <names,comma|all> [venue=hall] [guitar=strat] [evalBefore]
// Free-camera stills from identical cameras for baseline and new builds. `venues` in the name list adds 3 venues x 4 HUD cameras.
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/rl.cjs');
const VIEWS = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/viewdefs.cjs');
(async () => {
  const [port, out, quality, names, venue = 'hall', guitar = 'strat', evalBefore = ''] = process.argv.slice(2);
  const q = quality && quality !== '-' ? quality : null;
  const { browser, page, errors, bootMs } = await R.open(+port, { quality: q });
  await R.enterStage(page, { char: 'alex', guitar, venue, cam: 2, settleMs: 2500 });
  if (evalBefore) await page.evaluate(evalBefore);
  const list = names === 'all' ? Object.keys(VIEWS) : names.split(',');
  for (const name of list) {
    if (name === 'venues') continue;
    if (!VIEWS[name]) { console.error('unknown view', name); continue; }
    await R.view(page, `${out}/${name}.jpg`, VIEWS[name]);
  }
  if (list.includes('venues')) {
    for (const v of ['hall', 'club', 'festival']) {
      await R.setVenue(page, v, 1200);
      for (const [cn, c] of [['tps', 0], ['pov', 1], ['front', 2], ['arena', 3]]) {
        await R.setCam(page, c, 2600);
        await R.shot(page, `${out}/v_${v}_${cn}.jpg`);
      }
    }
  }
  console.log(JSON.stringify({ bootMs, inv: await R.inventory(page), errors: errors.filter((e) => !/ReadPixels/.test(e)) }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
