// Scope 2 again: mouse look over the whole range. First by real mouse drags (no pointer lock), then under pointer lock.
const L = require('./g.cjs');
(async () => {
  const { browser, page, errors, bootMs } = await L.open(5178, { width: 800, height: 500 });
  L.log('boot', bootMs);
  await L.enter(page);
  await page.keyboard.press('KeyV'); await L.settled(page);
  await page.keyboard.press('KeyJ'); await L.step(page, 6);
  L.log('rest', await L.st(page));
  await L.cap(page, 1, 'look_rest', 'B2');
  const nLook = await L.n(page);
  // Real drags.
  await L.look(page, 0, 400); await L.step(page, 2); await L.cap(page, 1, 'pitch_0_down_limit', 'B2'); L.log('drag: down limit', await L.st(page), await L.hands(page));
  for (let k = 1; k <= 6; k++) { await L.look(page, 0, -101); await L.step(page, 2); await L.cap(page, 1, 'pitch_' + k, 'B2'); L.log('pitch step', k, (await L.st(page)).pitch); }
  await L.look(page, 0, -200); await L.step(page, 2); await L.cap(page, 1, 'pitch_7_up_limit', 'B2'); L.log('drag: up limit', await L.st(page));
  await L.look(page, 0, 521); await L.step(page, 2); L.log('back at rest', (await L.st(page)).pitch);
  for (let k = 1; k <= 4; k++) { await L.arm(page, 2, 'yawR_' + k * 90 + '_first'); await L.look(page, 604, 0); await L.collect(page, 'B2'); await L.step(page, 3); await L.cap(page, 1, 'yawR_' + k * 90 + '_later', 'B2'); const s = await L.st(page); L.log('yaw', k, { yaw: s.yaw, pyaw: s.pyaw, pitch: s.pitch }); }
  await L.arm(page, 2, 'yawL_first'); await L.look(page, -604, 0); await L.collect(page, 'B2'); await L.step(page, 3);
  // Pointer lock by a real click on the canvas, then the locked mouse.
  await page.mouse.click(400, 200); await page.waitForTimeout(400);
  const s0 = await L.st(page); L.log('after canvas click', s0);
  await L.look(page, 0, -320); await L.step(page, 2); await L.cap(page, 1, 'level', 'B2'); L.log('locked: level', (await L.st(page)).pitch);
  await L.arm(page, 3, 'level_fast_turn'); await L.look(page, 600, 0); await L.collect(page, 'B2'); L.log('turned', await L.st(page));
  await L.look(page, 0, -400); await L.arm(page, 3, 'up_fast_turn'); await L.look(page, -900, 0); await L.collect(page, 'B2'); L.log('up + turned', await L.st(page));
  await L.look(page, 0, 2000); await L.arm(page, 3, 'down_fast_turn'); await L.look(page, 900, 0); await L.collect(page, 'B2'); L.log('down limit + turned', await L.st(page));
  await page.keyboard.down('KeyW'); await L.step(page, 2); await L.cap(page, 3, 'down_walk', 'B2'); await page.keyboard.up('KeyW');
  await L.look(page, 0, -47); await L.step(page, 3); await L.cap(page, 1, 'near_rest', 'B2'); L.log('near rest', await L.st(page), await L.hands(page));
  const fl = await L.frames(page, nLook);
  let maxStep = 0, maxRot = 0; for (let i = 1; i < fl.length; i++) { const d = Math.hypot(fl[i].p[0] - fl[i - 1].p[0], fl[i].p[1] - fl[i - 1].p[1], fl[i].p[2] - fl[i - 1].p[2]); if (d > maxStep) maxStep = d; }
  L.log('eye movement per frame: max m', +maxStep.toFixed(4), 'eye y range', [Math.min(...fl.map((f) => f.p[1])), Math.max(...fl.map((f) => f.p[1]))].map((v) => +v.toFixed(3)), 'pitch range', [Math.min(...fl.map((f) => f.pitch)), Math.max(...fl.map((f) => f.pitch))].map((v) => +(v * 57.2958).toFixed(1)));
  // Every ordered pair of camera modes, alternately mid-strum and mid-walk: the first three frames drawn in the new mode, and one after the blend.
  await L.look(page, -900, 0); await L.settled(page);
  { const order = [0, 1, 2, 1, 3, 1, 0, 2, 0, 3, 2, 3, 0, 1]; let cur = 1; let i = 0;
    for (const to of order) {
      const tag = `sw_${cur}to${to}_${i % 2 ? 'walk' : 'strum'}`; const a = await L.n(page);
      await L.armOnSwitch(page, 3, tag + '_f');
      if (i % 2) { await page.keyboard.down('KeyA'); await L.step(page, 2); } else await page.keyboard.press('Space');
      if (to === (cur + 1) % 4 && i % 3 === 0) await page.keyboard.press('KeyV'); else await page.evaluate((c) => document.querySelector(`[data-cam="${c}"]`).click(), to);
      await L.collect(page, 'B2'); await L.step(page, 4); await L.cap(page, 1, tag + '_z', 'B2');
      if (i % 2) await page.keyboard.up('KeyA');
      const f = await L.frames(page, a); const k = f.findIndex((x) => x.mode === to);
      L.log(tag, f.slice(Math.max(0, k - 1), k + 8).map((x) => [x.mode, +(x.wear).toFixed(2), x.fov, x.near, +(x.pitch * 57.3).toFixed(0), +x.cb.toFixed(0)].join('/')).join(' '));
      cur = to; i++;
    }
    await L.armOnSwitch(page, 3, 'quickV_f'); await page.evaluate(() => { for (let k = 0; k < 4; k++) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV', key: 'v', bubbles: true })); });
    await page.keyboard.press('KeyV'); await page.keyboard.press('KeyV'); await L.step(page, 8); await L.cap(page, 1, 'quickV_z', 'B2'); L.log('after quick V', await L.st(page)); await page.evaluate(() => { window.__rec.armMode = 0; window.__rec.cap = 0; }); }
  L.log('errors', errors.filter((e) => !/ReadPixels/.test(e)));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
