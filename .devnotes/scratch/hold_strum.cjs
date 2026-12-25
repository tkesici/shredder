const { boot } = require('./hold_lib.cjs');
(async () => {
  const { browser, page } = await boot();
  await page.click('[data-char="alex"]'); await page.click('#btnEnterStage').catch(() => {}); await page.waitForTimeout(1500);
  for (const g of (process.argv[2] || 'strat,acoustic').split(',')) {
    await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), g); await page.waitForTimeout(600);
    const res = await page.evaluate(() => {
      const { stageScene: s, THREE } = window.__shredder; const G = s.guitarist; const V = () => new THREE.Vector3();
      const B = (n) => G.model.getObjectByName(n); const rel = (n) => B(n).getWorldPosition(V()).sub(B('Hips').getWorldPosition(V()));
      for (let i = 0; i < 30; i++) G.update(0.016, 0, false, 0, 0);
      const rows = []; let pe = rel('RightForeArm'), ph = rel('RightHand');
      for (let i = 0; i < 40; i++) { if (i === 2) G.triggerStrum('down', 0.28, 0); if (i === 20) G.triggerStrum('up', 0.28, 0); G.update(0.016, 0, false, 0, 0); const e = rel('RightForeArm'), h = rel('RightHand'); rows.push([i, +(e.distanceTo(pe) * 1000).toFixed(1), +(h.distanceTo(ph) * 1000).toFixed(1), +G.holdState.strumOffset.toFixed(2)]); pe = e; ph = h; }
      return rows;
    });
    console.log(g, res.map(r => r.join('/')).join('  '));
  }
  await browser.close();
})();
