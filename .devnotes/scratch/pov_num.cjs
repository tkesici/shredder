// prints arm metrics in viewmodel root space for chars x guitars
const { chromium } = require('playwright');
const chars = (process.argv[2] || 'alex,devon,chloe,maya').split(','); const guitars = (process.argv[3] || 'strat,bass,acoustic').split(',');
const ready = (page) => page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 300000 });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 480, height: 360 } });
  page.on('pageerror', e => console.log('PAGEERROR ' + e.message));
  await page.goto('http://localhost:5173/'); await ready(page);
  for (const [i, ch] of chars.entries()) {
    if (i) { await page.reload(); await ready(page); }
    await page.click(`[data-char="${ch}"]`); await page.click('#btnEnterStage').catch(() => {});
    await page.evaluate(() => document.querySelector('[data-cam="1"]').click());
    for (const g of guitars) {
      await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), g);
      await page.waitForTimeout(700);
      const r = await page.evaluate(() => {
        const { stageScene: s, THREE } = window.__shredder; const vm = s.povViewmodel; const inv = vm.root.matrixWorld.clone().invert();
        const P = (o) => o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv).toArray().map(v => +v.toFixed(3));
        const out = {};
        for (const [k, a] of [['L', vm.leftArm], ['R', vm.rightArm]]) {
          const sh = new THREE.Vector3(...P(a.upper)), el = new THREE.Vector3(...P(a.fore)), wr = new THREE.Vector3(...P(a.hand));
          const len = sh.distanceTo(el) + el.distanceTo(wr);
          out[k] = { sh: P(a.upper), el: P(a.fore), wr: P(a.hand), len: +len.toFixed(3), reach: +(sh.distanceTo(wr) / len).toFixed(3) };
        }
        return out;
      });
      console.log(ch, g, JSON.stringify(r));
    }
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
