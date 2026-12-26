// Real input: mouse drags for the gaze limits per camera mode, V cycling, chord and digit keys in first person, maya's cap near cuts by mesh.
const { L, boot, save, OPEN, D } = require('./lib2.cjs');
(async () => {
  const port = +process.argv[2];
  const { browser, page, errors } = await boot(port, {}, { char: 'alex', guitar: 'strat', cam: 1 });
  const st = () => page.evaluate(() => { const s = __shredder.stageScene; return { cam: s.cameraMode, pitchDeg: +(s.lookPitch * 180 / Math.PI).toFixed(1), fov: s.camera.fov, near: s.camera.near, first: s.guitarist.firstPerson, wear: +s.guitarist.wearShare.toFixed(2) }; });
  const drag = async (dy) => { await page.mouse.move(480, 300); await page.mouse.down(); for (let i = 1; i <= 8; i++) await page.mouse.move(480, 300 + dy * i / 8); await page.mouse.up(); await page.waitForTimeout(300); };
  console.log('entry POV', JSON.stringify(await st()));
  await drag(260); await drag(260); await drag(260); console.log('POV dragged down', JSON.stringify(await st()));
  await page.keyboard.press('KeyV'); await page.waitForTimeout(600); console.log('V -> ', JSON.stringify(await st()));
  await drag(-290); await drag(-290); await drag(-290); console.log('cam2 dragged up', JSON.stringify(await st()));
  await page.keyboard.press('KeyV'); await page.keyboard.press('KeyV'); await page.waitForTimeout(600); console.log('V V -> ', JSON.stringify(await st()));
  await drag(-290); await drag(-290); await drag(-290); console.log('TPS dragged up', JSON.stringify(await st()));
  await page.keyboard.press('KeyV'); await page.waitForTimeout(900); console.log('V -> POV', JSON.stringify(await st()));
  await drag(-290); await drag(-290); await drag(-290); await drag(-290); console.log('POV dragged up', JSON.stringify(await st()));
  // quick toggling
  for (let i = 0; i < 9; i++) { await page.keyboard.press('KeyV'); await page.waitForTimeout(40); }
  await page.waitForTimeout(800); console.log('after 9 quick V', JSON.stringify(await st()));
  await page.evaluate(() => document.querySelector('[data-cam="1"]').click()); await page.waitForTimeout(800);
  // keys in first person
  const keys = ['KeyY', 'KeyK', 'KeyL']; for (const k of keys) { await page.keyboard.press(k); await page.waitForTimeout(500); console.log(k, await page.evaluate(() => { const g = __shredder.stageScene.guitarist; return JSON.stringify({ shape: g.heldShape, placements: g.holdState.fingering.placements.length }); })); }
  for (const d of [1, 6]) { await page.keyboard.press('Digit' + d); const a = await page.evaluate(() => { const g = __shredder.stageScene.guitarist; const ps = g.pickStroke; return { target: +(ps.acrosses[2] * 1000).toFixed(1), keys: ps.keys }; }); console.log('Digit' + d, JSON.stringify(a)); await page.waitForTimeout(600); }
  await page.keyboard.press('Escape'); await page.waitForTimeout(600); console.log('Escape', JSON.stringify(await st())); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  // maya + cap: who is cut
  await page.addScriptTag({ path: D + '/rv.js' });
  await page.evaluate(() => document.querySelector('[data-char="maya"]').click()); await page.waitForTimeout(1500);
  await page.evaluate(() => { document.querySelector('[data-headwear="cap"]').click(); });
  await page.waitForTimeout(300);
  const cuts = await page.evaluate(() => { RV.freeze(); const s = __shredder.stageScene; const rad = Math.PI / 180; const out = []; for (const [label, sprint] of [['walk', false], ['run', true]]) for (const p of [25, 0, -46, -65]) { s.lookPitch = p * rad; let cut = 0, frames = 0, who = {}; for (let f = 0; f < 80; f++) { s.setMoveInput(0, 1, sprint); s.update(1 / 60); if (f > 20 && f % 2 === 0) { const n = RV.nearScan(); frames++; if (n.cut) cut++; for (const k in n.who) who[k] = (who[k] || 0) + n.who[k]; } } out.push(`${label} p${p}: poses with a cut ${cut}/${frames} ${JSON.stringify(who)}`); } s.lookPitch = -10 * rad; let pic = null; for (let f = 0; f < 60 && !pic; f++) { s.setMoveInput(0, 1, true); s.update(1 / 60); if (RV.nearScan().cut) pic = RV.grab(); } out.push(pic || ''); return out; });
  const pic = cuts.pop(); if (pic) save(`${D}/e1_maya_cap_cut.jpg`, pic); for (const c of cuts) console.log('maya cap', c);
  console.log('errors', errors.filter((e) => !/404/.test(e)).slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
