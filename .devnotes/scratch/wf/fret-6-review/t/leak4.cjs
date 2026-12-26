// leak4.cjs <port> <out.json> — gate-4b: GL objects and renderer.info over 20 camera switches, 3 rounds of all guitars and characters
// (third and first person), 3 venue switches; then dispose.
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/rv.cjs');
const fs = require('fs');
const [port, outFile] = [+process.argv[2], process.argv[3]];
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port);
  const log = { port, bootMs, snaps: {} };
  const snap = async (name) => { const g = await R.glState(page); const gle = await page.evaluate(() => window.__shredder.stageScene.engine.renderer.getContext().getError()); log.snaps[name] = { ...g.live, geometries: g.mem.geometries, textures: g.mem.textures, programs: g.programs, glError: gle }; console.log(name, JSON.stringify(log.snaps[name])); };
  const frame = (steps = 12) => R.stepRender(page, null, { steps, dt: 1 / 30, renders: 1 });
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  await page.evaluate(async () => { const { assets } = window.__shredder; for (const c of ['alex', 'devon', 'chloe', 'maya']) await assets.getCharacter(c); for (const g of ['strat','sunburst','ibanez','acoustic','12string','classical','bass']) if (assets.getGuitar) await assets.getGuitar(g); });
  let missed = 0;
  const GUITARS = ['sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass', 'strat']; const CHARS = ['devon', 'chloe', 'maya', 'alex'];
  const round = async (cam) => {
    await R.clickCam(page, cam); await frame();
    for (const g of GUITARS) { await page.evaluate((x) => document.querySelector(`[data-stage-guitar="${x}"]`).click(), g); await page.waitForTimeout(350); await frame(4); if (!(await page.evaluate((x) => { const sh = window.__shredder; return sh.stageScene.guitarist.guitarSpec === sh.assets.allGuitars.get(x).spec; }, g))) missed++; await page.evaluate(() => window.__shredder.stageScene.triggerGuitarHit('down', [0, 1, 0, 2, 3, -1])); await frame(); }
    for (const c of CHARS) { await page.evaluate((id) => { const { stageScene: s, assets } = window.__shredder; s.setCharacter(assets.getCharacterSync(id), { charId: id, hairColor: 'default', outfitColor: 'default', headwear: id === 'devon' ? 'cap' : id === 'maya' ? 'beanie' : 'none', eyewear: 'none' }); s.triggerGuitarHit('down', [0, 0, 1, 2, 2, 0]); }, c); await frame(); }
  };
  await frame(); await snap('start');
  for (const c of [1, 2, 3, 0]) { await R.clickCam(page, c); await frame(); }
  await snap('cams_warm');
  for (let i = 0; i < 20; i++) { await R.clickCam(page, (i + 1) % 4); await frame(i % 3 === 0 ? 3 : 12); }
  await snap('cams_20');
  await round(1); await round(0); await snap('round_warm');
  await round(0); await snap('round_1'); await round(1); await snap('round_2'); await round(0); await snap('round_3');
  for (const v of ['club', 'festival', 'hall']) { await R.setVenue(page, v); await frame(); }
  await snap('venues_3');
  for (const v of ['club', 'festival', 'hall']) { await R.setVenue(page, v); await frame(); }
  await snap('venues_6');
  log.dispose = await page.evaluate(() => {
    const s = window.__shredder.stageScene; const r = s.engine.renderer; let error = null;
    r.forceContextLoss = () => {}; const realDispose = r.dispose.bind(r); r.dispose = () => {};
    try { s.dispose(); } catch (e) { error = String(e && e.stack || e).slice(0, 400); }
    const res = { error, mem: { ...r.info.memory }, programs: r.info.programs.length, live: { ...window.__gl.live } };
    realDispose(); return res;
  });
  log.errors = errors; log.missedGuitar = missed; console.log('guitar clicks not applied after 4 frames:', missed);
  fs.writeFileSync(outFile, JSON.stringify(log, null, 1));
  console.log('dispose', JSON.stringify(log.dispose), 'errors', JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
