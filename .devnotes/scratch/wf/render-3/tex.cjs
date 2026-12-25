// tex.cjs <port> — main-thread cost of the procedural stage textures, measured on fresh copies of the module while the launch screen idles.
const { R } = require('./rl.cjs');
(async () => {
  const port = +process.argv[2];
  const { browser, page, errors, bootMs } = await R.open(port);
  await page.waitForTimeout(3000);
  const res = await page.evaluate(async () => {
    const out = { runs: [] };
    for (let k = 0; k < 3; k++) {
      const m = await import('/src/game/StageTextures.ts?probe=' + k + '_' + Date.now());
      const names = Object.keys(m).filter((n) => /^get.*Textures?$/.test(n) && typeof m[n] === 'function');
      const each = {}; let total = 0;
      for (const n of names) { const a = performance.now(); m[n](); const d = performance.now() - a; each[n] = +d.toFixed(1); total += d; }
      const m2 = await import('/src/game/StageTextures.ts?probe2=' + k + '_' + Date.now());
      let longest = 0; let last = performance.now(); const t0 = last;
      await m2.prewarmStageTextures(async () => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; });
      out.runs.push({ each, sumMs: +total.toFixed(1), prewarmTotalMs: +(performance.now() - t0).toFixed(1), longestMapMs: +longest.toFixed(1) });
    }
    return out;
  });
  console.log(JSON.stringify({ port, bootMs, runs: res.runs, errors }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
