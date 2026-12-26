// HUD screenshots at three window sizes, gaze scan pictures, near-plane triangle scan and eye steadiness for one character/guitar.
const { L, boot, save, OPEN, D } = require('./lib2.cjs');
(async () => {
  const port = +process.argv[2] || 5185; const char = process.argv[3] || 'alex'; const guitar = process.argv[4] || 'strat'; const pics = process.argv[5] !== 'nopics';
  const out = `${D}/a2_${char}_${guitar}`;
  const { browser, page, errors } = await boot(port, {}, { char, guitar });
  await page.evaluate((f) => __shredder.stageScene.triggerGuitarHit('down', f), OPEN.C);
  if (pics) {
    await page.waitForTimeout(2500); await L.shot(page, `${out}/hud_960.jpg`);
    await page.setViewportSize({ width: 480, height: 800 }); await page.waitForTimeout(2500); await L.shot(page, `${out}/hud_480.jpg`);
    await page.setViewportSize({ width: 1280, height: 540 }); await page.waitForTimeout(2500); await L.shot(page, `${out}/hud_wide.jpg`);
    await page.setViewportSize({ width: 960, height: 600 }); await page.waitForTimeout(1500);
  }
  await page.evaluate(() => { RV.freeze(); RV.step(40); });
  // gaze scan
  const scan = await page.evaluate((pics) => {
    const s = __shredder.stageScene; const out = { imgs: {}, near: {} }; const rad = Math.PI / 180;
    for (const p of [25, 0, -20, -35, -46, -55, -65]) { s.lookPitch = p * rad; RV.step(20); const n = RV.nearScan(); out.near['idle p' + p] = n; if (pics) out.imgs['p' + p] = RV.grab(); }
    return out;
  }, pics);
  for (const [k, v] of Object.entries(scan.imgs)) save(`${out}/${k}.jpg`, v);
  for (const [k, v] of Object.entries(scan.near)) console.log(char, guitar, k, 'cut', v.cut, JSON.stringify(v.who), 'minDepth', v.minDepthInView, v.minWho);
  // motion: walking / running / jump / yaw turn, near scan + eye steadiness
  const motion = await page.evaluate((pics) => {
    const s = __shredder.stageScene, g = s.guitarist, THREE = __shredder.THREE; const rad = Math.PI / 180; const res = {}; const imgs = {};
    const eyeLocal = () => g.root.worldToLocal(g.eye.clone());
    const run = (label, moveX, moveY, sprint, pitches, frames, every) => {
      const rec = res[label] = { cut: 0, poses: 0, who: {}, minDepth: 9, minWho: '', ex: [9, -9], ey: [9, -9], ez: [9, -9], faceMin: 9 };
      for (const p of pitches) {
        s.lookPitch = p * rad;
        for (let f = 0; f < frames; f++) {
          s.setMoveInput(moveX, moveY, sprint); s.update(1 / 60);
          if (f >= 30) { const e = eyeLocal(); rec.ex[0] = Math.min(rec.ex[0], e.x); rec.ex[1] = Math.max(rec.ex[1], e.x); rec.ey[0] = Math.min(rec.ey[0], e.y); rec.ey[1] = Math.max(rec.ey[1], e.y); rec.ez[0] = Math.min(rec.ez[0], e.z); rec.ez[1] = Math.max(rec.ez[1], e.z); }
          if (f >= 30 && f % every === 0) { const n = RV.nearScan(); rec.poses++; rec.cut += n.cut; for (const k in n.who) rec.who[k] = (rec.who[k] || 0) + n.who[k]; if (n.minDepthInView < rec.minDepth) { rec.minDepth = n.minDepthInView; rec.minWho = n.minWho; } }
        }
      }
      s.setMoveInput(0, 0, false);
    };
    run('walk', 0, 1, false, [-65, -46, -20, 0, 25], 78, 6);
    if (pics) { s.lookPitch = -46 * rad; for (let f = 0; f < 40; f++) { s.setMoveInput(0, 1, false); s.update(1 / 60); } imgs.walk = RV.grab(); }
    run('run', 0, 1, true, [-65, -46, -20, 0, 25], 78, 6);
    if (pics) { s.lookPitch = -46 * rad; for (let f = 0; f < 40; f++) { s.setMoveInput(0, 1, true); s.update(1 / 60); } imgs.run = RV.grab(); }
    run('strafe', 1, 0, false, [-65, -46, 0], 78, 6);
    run('back', 0, -1, true, [-65, -46, 0], 78, 6);
    RV.step(40);
    // jump
    const jr = res.jump = { cut: 0, poses: 0, who: {}, minDepth: 9, minWho: '' };
    for (const p of [-65, -46, 0, 25]) { s.lookPitch = p * rad; s.triggerRockJump([0, 0, 1, 2, 2, 0]); for (let f = 0; f < 60; f++) { s.update(1 / 60); if (f % 5 === 0) { const n = RV.nearScan(); jr.poses++; jr.cut += n.cut; for (const k in n.who) jr.who[k] = (jr.who[k] || 0) + n.who[k]; if (n.minDepthInView < jr.minDepth) { jr.minDepth = n.minDepthInView; jr.minWho = n.minWho; } } if (pics && p === -46 && f === 18) imgs.jump = RV.grab(); } }
    // yaw turn (fast mouse turn while standing): body follows the look at once
    const yr = res.yaw = { cut: 0, poses: 0, who: {}, minDepth: 9, minWho: '' };
    for (const p of [-65, -46, -10, 25]) { s.lookPitch = p * rad; for (let k = 0; k < 12; k++) { s.lookYaw += Math.PI / 6; s.update(1 / 60); const n = RV.nearScan(); yr.poses++; yr.cut += n.cut; for (const kk in n.who) yr.who[kk] = (yr.who[kk] || 0) + n.who[kk]; if (n.minDepthInView < yr.minDepth) { yr.minDepth = n.minDepthInView; yr.minWho = n.minWho; } } }
    // mode switch mid-blend: enter first person and scan every frame of the wear change
    const br = res.blend = { cut: 0, poses: 0, who: {}, minDepth: 9, minWho: '' };
    for (let rep = 0; rep < 2; rep++) { s.setCameraMode(0); RV.step(rep ? 6 : 40); s.setCameraMode(1); for (let f = 0; f < 24; f++) { s.update(1 / 60); const n = RV.nearScan(); br.poses++; br.cut += n.cut; for (const kk in n.who) br.who[kk] = (br.who[kk] || 0) + n.who[kk]; if (n.minDepthInView < br.minDepth) { br.minDepth = n.minDepthInView; br.minWho = n.minWho; } if (pics && rep === 0 && (f === 2 || f === 9)) imgs['blend' + f] = RV.grab(); } }
    return { res, imgs };
  }, pics);
  for (const [k, v] of Object.entries(motion.imgs)) save(`${out}/${k}.jpg`, v);
  for (const [k, r] of Object.entries(motion.res)) console.log(char, guitar, k, 'poses', r.poses, 'cut', r.cut, JSON.stringify(r.who), 'minDepth', r.minDepth, r.minWho, r.ex ? `eye sway mm x ${((r.ex[1] - r.ex[0]) * 1000).toFixed(0)} y ${((r.ey[1] - r.ey[0]) * 1000).toFixed(0)} z ${((r.ez[1] - r.ez[0]) * 1000).toFixed(0)}` : '');
  console.log('errors', errors.filter((e) => !/404/.test(e)).slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
