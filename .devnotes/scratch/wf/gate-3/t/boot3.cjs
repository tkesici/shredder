// boot3.cjs <first port> <second port> — one fresh browser per boot, the two builds one after the other; prints ms to the launch screen.
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/rv.cjs');
(async () => {
  for (const port of [+process.argv[2], +process.argv[3]]) {
    const { browser, page, errors, bootMs } = await R.open(port, { spy: false });
    const programs = await page.evaluate(() => window.__shredder.stageScene.engine.renderer.info.programs.length);
    console.log(JSON.stringify({ port, bootMs, programs, errors }));
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
