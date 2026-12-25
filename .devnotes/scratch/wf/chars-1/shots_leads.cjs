// Each lead: front, three-quarter head, face, hands (chord held), first-person-like look at the hands.
// usage: node shots_leads.cjs <port> <outDir> [chars]
const C = require('./cap.cjs');
const port = +process.argv[2]; const out = process.argv[3];
const chars = (process.argv[4] || 'alex,devon,chloe,maya').split(',');
(async () => {
  const t0 = Date.now();
  const { browser, page, errors, bootMs } = await C.open(port);
  console.log('bootMs', bootMs);
  await C.waitAssets(page);
  await C.enterStage(page, { char: chars[0], guitar: 'strat', cam: 2, settleMs: 300 });
  await C.freeze(page);
  for (const c of chars) {
    await C.click(page, `[data-char="${c}"]`);
    await C.step(page, 20);
    await page.keyboard.press('KeyK');
    await C.step(page, 40);
    const o = (v) => `${out}/${c}_${v}.jpg`;
    await C.render(page, o('front'), { space: 'guitarist', pos: [0.25, 1.15, 3.5], target: [0, 0.93, 0], fov: 32 });
    await C.render(page, o('head34'), { bone: 'Head', pos: [0.3, 0.14, 0.5], targetOffset: [0, 0.09, 0.02], fov: 26 });
    await C.render(page, o('face'), { bone: 'Head', pos: [0.0, 0.09, 0.5], targetOffset: [0, 0.085, 0.02], fov: 24 });
    await C.render(page, o('lhand'), { bone: 'LeftHand', pos: [0.25, 0.25, 0.6], fov: 28 });
    await C.render(page, o('rhand'), { bone: 'RightHand', pos: [-0.15, 0.25, 0.6], fov: 28 });
    await C.render(page, o('lfore'), { bone: 'LeftForeArm', pos: [0.45, 0.2, 0.35], fov: 30, targetOffset: [0, 0, 0.05] });
    await C.render(page, o('eyeL'), { bone: 'LeftHand', pos: [-0.28, 0.42, -0.12], fov: 38 });
    await C.render(page, o('eyeR'), { bone: 'RightHand', pos: [0.18, 0.5, -0.1], fov: 38 });
    await C.render(page, o('back'), { space: 'guitarist', pos: [-0.3, 1.3, -3.2], target: [0, 0.95, 0], fov: 32 });
    await C.render(page, o('feet'), { space: 'guitarist', pos: [0.5, 0.35, 1.0], target: [0, 0.1, 0.05], fov: 30 });
  }
  console.log(JSON.stringify(await C.info(page)), errors, 'ms', Date.now() - t0);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
