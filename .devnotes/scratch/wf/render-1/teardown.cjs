// usage: node teardown.cjs <port>  -> what renderer.info still counts after StageScene.dispose() (all venues visited once)
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/rl.cjs');
(async () => {
  const { browser, page, errors } = await R.open(+process.argv[2], {});
  await page.waitForFunction(() => [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled), null, { timeout: 180000 });
  await R.enterStage(page, { char: 'alex', guitar: 'strat', venue: 'hall', cam: 0, settleMs: 1200 });
  for (const v of ['club', 'festival', 'hall']) await R.setVenue(page, v, 1200);
  const out = await page.evaluate(() => {
    const s = window.__shredder.stageScene; const r = s.engine.renderer;
    const before = { ...r.info.memory, programs: r.info.programs.length };
    // Which textures are still resident afterwards: count by a short description
    s.dispose();
    return { before, after: { ...r.info.memory, programs: r.info.programs ? r.info.programs.length : null } };
  });
  console.log(process.argv[2], JSON.stringify(out), 'errors', errors.filter((e) => !/ReadPixels/.test(e)).length);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
