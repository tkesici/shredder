// Pictures: default gaze, zoom on the fretting hand, own shadow, steep look down, venues; optional other characters' wrists.
const { L, boot, save, OPEN, D } = require('./lib2.cjs');
(async () => {
  const port = +process.argv[2]; const tag = process.argv[3]; const quality = process.argv[4] || 'full'; const full = process.argv[5] === 'all';
  const out = `${D}/d1_${tag}`;
  const { browser, page, errors } = await boot(port, { url: `http://localhost:${port}/?quality=${quality}` }, { char: 'alex', guitar: 'strat', cam: 1 });
  await page.evaluate(() => { RV.freeze(); RV.step(40); });
  const snap = async (label, opts = {}) => {
    const r = await page.evaluate(({ C, opts }) => {
      const s = __shredder.stageScene, g = s.guitarist, sp = g.guitarSpec, rad = Math.PI / 180; const o = {};
      RV.hit(C); s.lookPitch = -46 * rad; RV.step(70);
      o.gaze = RV.grab();
      o.zoom = RV.zoom(RV.gpoint(RV.G.wireX(sp, 2), sp.neckCenterY, sp.fretboardZNut), 24);
      if (opts.pickZoom) { s.lookPitch = -60 * rad; RV.step(10); o.pick = RV.zoom(RV.gpoint(sp.pickupX, sp.neckCenterY, sp.stringZ), 24); }
      if (opts.down) { s.lookPitch = -65 * rad; RV.step(10); o.down = RV.grab(); }
      if (opts.shadow) { const y = s.lookYaw; s.lookYaw = y + Math.PI; s.lookPitch = -38 * rad; RV.step(12); o.shadow = RV.grab(); s.lookYaw = y + Math.PI / 2; RV.step(8); o.shadowSide = RV.grab(); s.lookYaw = y; }
      if (opts.level) { s.lookPitch = 0; RV.step(10); o.level = RV.grab(); }
      if (opts.wrist) { s.lookPitch = -46 * rad; RV.step(10); const P = (a) => g.root.localToWorld(new __shredder.THREE.Vector3(...a)).toArray(); o.wristFront = RV.free(P([0.9, 1.25, 0.9]), RV.wpos('LeftHand'), 20); o.wristBelow = RV.free(P([0.55, 0.75, 0.75]), RV.wpos('LeftHand'), 22); o.body = RV.free(P([1.2, 1.5, 2.0]), P([0, 1.15, 0.1]), 34); }
      s.lookPitch = -46 * rad; RV.step(10);
      return o;
    }, { C: OPEN.C, opts });
    for (const [k, v] of Object.entries(r)) save(`${out}/${label}_${k}.jpg`, v);
  };
  await snap('alex_hall', { down: true, shadow: true, level: true, pickZoom: true, wrist: full });
  if (full || quality !== 'full') {
    for (const v of ['club', 'festival']) { await page.evaluate((v) => document.querySelector(`[data-stage-venue="${v}"]`).click(), v); await page.waitForTimeout(3500); await page.evaluate(() => RV.step(20)); await snap('alex_' + v, { level: quality === 'full', shadow: v === 'festival' }); }
  }
  if (full) {
    await page.evaluate(() => document.querySelector('[data-stage-venue="hall"]').click()); await page.waitForTimeout(3000);
    for (const [ch, gt] of [['chloe', 'strat'], ['chloe', '12string'], ['devon', 'acoustic'], ['maya', 'classical']]) {
      await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`).click(), ch); await page.waitForTimeout(1500);
      await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), gt); await page.waitForTimeout(500);
      await page.evaluate(() => RV.step(40));
      await snap(`${ch}_${gt}`, { wrist: true, down: gt === 'strat' });
    }
  }
  console.log('errors', errors.filter((e) => !/404/.test(e)).slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
