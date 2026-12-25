// usage: node boot_ab.cjs <portA> <portB> [quality for B|-]
// Boots both builds side by side (same machine load) and prints when the boot bar passed each warm-up milestone.
const { chromium } = require('playwright');
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/rl.cjs');
const INIT = () => {
  window.__pct = [];
  const iv = setInterval(() => {
    const el = document.getElementById('bootLoaderPct');
    if (!el) return;
    const v = parseInt(el.textContent.replace(/\D/g, ''), 10);
    const last = window.__pct[window.__pct.length - 1];
    if (!last || last[1] !== v) window.__pct.push([Math.round(performance.now()), v]);
  }, 4);
  window.__stopPct = () => clearInterval(iv);
};
const MILESTONES = [['assets', 62], ['stageBuilt', 64], ['programsCreated', 75], ['thumbPrograms', 78], ['texturesUp', 84], ['linked', 89], ['sceneWarm', 98], ['ready', 100]];
(async () => {
  const [pa, pb, qb = '-'] = process.argv.slice(2);
  const sides = await Promise.all([[pa, null], [pb, qb !== '-' ? qb : null]].map(async ([port, quality]) => {
    const o = await R.open(+port, { quality, init: INIT });
    const pct = await o.page.evaluate(() => window.__pct);
    const at = {};
    for (const [name, value] of MILESTONES) { const hit = pct.find(([, v]) => v >= value); at[name] = hit ? hit[0] : null; }
    const inv = await R.inventory(o.page);
    await o.browser.close();
    return { port, bootMs: o.bootMs, at, programs: inv.programs };
  }));
  for (const s of sides) console.log(JSON.stringify(s));
  const d = {}; for (const [name] of MILESTONES) d[name] = sides[1].at[name] - sides[0].at[name];
  console.log('B-A at milestones (ms)', JSON.stringify(d));
})().catch((e) => { console.error(e); process.exit(1); });
