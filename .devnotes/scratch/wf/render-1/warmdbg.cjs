const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/rl.cjs');
(async () => {
  const { browser, page, bootMs } = await R.open(+process.argv[2], {});
  const w = await page.evaluate(() => window.__warm);
  console.log('boot', bootMs);
  for (const e of w) {
    if (e.batches) { const took = e.batches.filter((_, i) => i % 2 === 0); console.log(JSON.stringify({ stage: e.stage, emptyMs: +e.emptyMs.toFixed(1), sliceBudget: +e.sliceBudget.toFixed(1), objects: e.objects, nBatches: took.length, sumMs: took.reduce((a, b) => a + b, 0), maxMs: Math.max(...took), t0: Math.round(e.t0), top: [...took].sort((a, b) => b - a).slice(0, 12) })); }
    else console.log(JSON.stringify(e));
  }
  await browser.close();
})();
