// usage: node perf.cjs <port> [quality] [label]  -> prints one JSON line with boot time, inventory and per-camera frame cost (hall)
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/rl.cjs');
(async () => {
  const port = +process.argv[2]; const quality = process.argv[3] && process.argv[3] !== '-' ? process.argv[3] : null; const label = process.argv[4] || `${port}:${quality || 'default'}`;
  const { browser, page, errors, bootMs } = await R.open(port, { quality });
  await R.enterStage(page, { char: 'alex', guitar: 'strat', venue: 'hall', cam: 0, settleMs: 2500 });
  const out = { label, bootMs, cams: {} };
  for (const [name, cam] of [['TPS', 0], ['POV', 1], ['Front', 2], ['Arena', 3]]) {
    await R.setCam(page, cam, 2000);
    out.cams[name] = await R.measure(page, 9);
  }
  out.inv = await R.inventory(page);
  out.errors = errors;
  console.log(JSON.stringify(out));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
