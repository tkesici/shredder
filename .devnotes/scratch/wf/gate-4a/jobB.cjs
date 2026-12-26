// Scope 2: mouse look over the whole range, walking, sprint, jump, turning while playing, camera switches in every order.
const L = require('./g.cjs');
(async () => {
  const { browser, page, errors, bootMs } = await L.open(5178, { width: 800, height: 500 });
  L.log('boot', bootMs);
  await L.enter(page);
  await page.keyboard.press('KeyV'); await L.settled(page);
  await page.mouse.click(400, 200); await page.waitForTimeout(400);
  L.log('after canvas click', await L.st(page));
  await L.cap(page, 1, 'look_rest', 'B');
  const nLook = await L.n(page);
  await L.look(page, 0, 400); await L.step(page, 2); await L.cap(page, 1, 'pitch_0_down_limit', 'B'); L.log('down limit', await L.st(page), await L.hands(page));
  for (let k = 1; k <= 6; k++) { await L.look(page, 0, -101); await L.step(page, 2); await L.cap(page, 1, 'pitch_' + k, 'B'); L.log('pitch step', k, (await L.st(page)).pitch); }
  await L.look(page, 0, -200); await L.step(page, 2); await L.cap(page, 1, 'pitch_7_up_limit', 'B'); L.log('up limit', await L.st(page));
  await L.look(page, 0, 521); await L.step(page, 2); L.log('back at rest', (await L.st(page)).pitch);
  for (let k = 1; k <= 4; k++) { await L.arm(page, 1, 'yawR_' + k * 90 + '_first'); await L.look(page, 604, 0); await L.collect(page, 'B'); await L.step(page, 4); await L.cap(page, 1, 'yawR_' + k * 90 + '_later', 'B'); const s = await L.st(page); L.log('yaw', k, { yaw: s.yaw, pyaw: s.pyaw }); }
  await L.arm(page, 1, 'yawL_90_first'); await L.look(page, -604, 0); await L.collect(page, 'B'); await L.step(page, 3);
  await L.look(page, 0, -320); await L.step(page, 2); await L.cap(page, 1, 'level', 'B'); L.log('level', (await L.st(page)).pitch);
  await L.arm(page, 2, 'level_fast_turn'); await L.look(page, 600, 0); await L.collect(page, 'B');
  await L.arm(page, 2, 'up_fast_turn'); await L.look(page, -600, -200); await L.collect(page, 'B');
  await L.look(page, 0, 520); await L.look(page, 0, -77); await L.step(page, 3); L.log('near rest again', await L.st(page));
  const fl = await L.frames(page, nLook);
  let maxStep = 0; for (let i = 1; i < fl.length; i++) { const d = Math.hypot(fl[i].p[0] - fl[i - 1].p[0], fl[i].p[1] - fl[i - 1].p[1], fl[i].p[2] - fl[i - 1].p[2]); if (d > maxStep) maxStep = d; }
  L.log('eye movement per frame while only looking: max m', +maxStep.toFixed(4), 'eye y range', [Math.min(...fl.map((f) => f.p[1])), Math.max(...fl.map((f) => f.p[1]))].map((v) => +v.toFixed(3)));
  // Walking, sprinting, strafing, backing.
  const walk = async (keys, tag, k) => { const a = await L.n(page); for (const c of keys) await page.keyboard.down(c); await L.step(page, 3); await L.cap(page, k, tag, 'B'); for (const c of keys.slice().reverse()) await page.keyboard.up(c); const f = await L.frames(page, a); let m = 0; for (let i = 1; i < f.length; i++) m = Math.max(m, Math.hypot(f[i].p[0] - f[i - 1].p[0], f[i].p[1] - f[i - 1].p[1], f[i].p[2] - f[i - 1].p[2])); L.log(tag, { eyeStepMax: +m.toFixed(3), eyeY: [Math.min(...f.map((x) => x.p[1])), Math.max(...f.map((x) => x.p[1]))].map((v) => +v.toFixed(3)), pos: [f[f.length - 1].px, f[f.length - 1].pz].map((v) => +v.toFixed(2)) }); await L.step(page, 2); };
  await walk(['KeyS'], 'walk_back', 4);
  await walk(['KeyW'], 'walk_fwd', 6);
  await walk(['KeyA'], 'strafe_left', 3);
  await walk(['ShiftLeft', 'KeyD'], 'sprint_right', 5);
  await walk(['ShiftLeft', 'KeyS'], 'sprint_back', 4);
  // Rock jump.
  { const a = await L.n(page); await L.arm(page, 10, 'jump'); await page.keyboard.press('Enter'); await L.collect(page, 'B'); await L.settled(page); const f = await L.frames(page, a); L.log('jump', { frames: f.length, jumpMax: Math.max(...f.map((x) => x.jump)), eyeY: [Math.min(...f.map((x) => x.p[1])), Math.max(...f.map((x) => x.p[1]))].map((v) => +v.toFixed(3)) }); }
  // Walking, turning and playing together.
  await page.keyboard.down('KeyW'); await page.keyboard.press('KeyJ'); await L.arm(page, 4, 'walk_turn_play'); await L.look(page, 250, 0); await L.collect(page, 'B'); await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyS'); await L.step(page, 8); await page.keyboard.up('KeyS'); await L.settled(page);
  // Every ordered pair of camera modes; alternately mid-strum and mid-walk.
  const order = [0, 1, 2, 1, 3, 1, 0, 2, 0, 3, 2, 3, 0, 1];
  let cur = 1; let i = 0;
  for (const to of order) {
    const tag = `sw_${cur}to${to}_${i % 2 ? 'walk' : 'strum'}`; const a = await L.n(page);
    if (i % 2) await page.keyboard.down('KeyA'); else await page.keyboard.press('Space');
    await L.step(page, 2);
    await L.arm(page, 2, tag + '_first');
    if (to === (cur + 1) % 4 && i % 3 === 0) await page.keyboard.press('KeyV'); else await page.evaluate((c) => document.querySelector(`[data-cam="${c}"]`).click(), to);
    await L.collect(page, 'B'); await L.step(page, 5); await L.cap(page, 1, tag + '_after', 'B');
    if (i % 2) await page.keyboard.up('KeyA');
    const f = await L.frames(page, a);
    L.log(tag, f.map((x) => [x.mode, +(x.wear).toFixed(2), x.fov, x.near, +(x.pitch * 57.3).toFixed(0)].join('/')).join(' '));
    cur = to; i++;
  }
  // Four quick presses of V with no frame between: back in first person.
  await L.arm(page, 2, 'quickV_first'); for (let k = 0; k < 4; k++) await page.keyboard.press('KeyV'); await L.collect(page, 'B'); await L.step(page, 6); await L.cap(page, 1, 'quickV_after', 'B');
  L.log('end', await L.st(page));
  L.log('errors', errors.filter((e) => !/ReadPixels/.test(e)));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
