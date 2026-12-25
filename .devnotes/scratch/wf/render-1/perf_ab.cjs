// usage: node perf_ab.cjs <portA> <qualityA|-> <portB> <qualityB|-> [frames=10]
// Two browsers run side by side and every camera is measured in both at the same moment, so both builds see the same machine load.
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/rl.cjs');
(async () => {
  const [pa, qa, pb, qb, frames = '10'] = process.argv.slice(2);
  const sides = await Promise.all([[pa, qa], [pb, qb]].map(async ([port, q]) => {
    const quality = q && q !== '-' ? q : null;
    const o = await R.open(+port, { quality });
    await R.enterStage(o.page, { char: 'alex', guitar: 'strat', venue: 'hall', cam: 0, settleMs: 1500 });
    return { ...o, label: `${port}:${quality || 'default'}`, cams: {} };
  }));
  for (const [name, cam] of [['TPS', 0], ['POV', 1], ['Front', 2], ['Arena', 3]]) {
    await Promise.all(sides.map((s) => R.setCam(s.page, cam, 2200)));
    const res = await Promise.all(sides.map((s) => R.measure(s.page, +frames)));
    sides.forEach((s, i) => { s.cams[name] = res[i]; });
  }
  for (const s of sides) console.log(JSON.stringify({ label: s.label, bootMs: s.bootMs, cams: s.cams, inv: await R.inventory(s.page), errors: s.errors.filter((e) => !/ReadPixels/.test(e)).length }));
  const ratio = {}; for (const c of Object.keys(sides[0].cams)) ratio[c] = +(sides[1].cams[c].ms / sides[0].cams[c].ms).toFixed(3);
  console.log('B/A frame-time ratio (median)', JSON.stringify(ratio));
  const ratioMean = {}; for (const c of Object.keys(sides[0].cams)) ratioMean[c] = +(sides[1].cams[c].mean / sides[0].cams[c].mean).toFixed(3);
  console.log('B/A frame-time ratio (mean)', JSON.stringify(ratioMean));
  await Promise.all(sides.map((s) => s.browser.close()));
})().catch((e) => { console.error(e); process.exit(1); });
