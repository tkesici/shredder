// mem.cjs <port> <out.json> — draws per launch frame, then renderer.info.memory over three rounds of venue, guitar and character switches on the stage.
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs');
(async () => {
  const [port, outFile] = [+process.argv[2], process.argv[3]];
  const { browser, page, errors } = await L.open(port, { width: 1280, height: 720 });
  await page.waitForFunction(() => performance.getEntriesByName('shredder:background-idle').length > 0 || (performance.getEntriesByName('shredder:reveal').length === 0 && [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled)), null, { timeout: 400000, polling: 500 });
  const frames = (n) => page.evaluate((k) => new Promise((r) => { const f = () => (k-- <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const info = () => page.evaluate(() => { const r = window.__shredder.stageScene.engine.renderer; return { calls: r.info.render.calls, tris: r.info.render.triangles, geometries: r.info.memory.geometries, textures: r.info.memory.textures, programs: r.info.programs.length, crowd: window.__shredder.stageScene.crowd.root.visible }; });
  const res = { rounds: [] };
  await frames(3); res.launchLook = await info();
  await page.click('#btnPreviewGuitar'); await frames(4); res.launchGuitar = await info();
  await page.click('#btnPreviewLook'); await frames(2);
  await page.click('#btnEnterStage');
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 120000 });
  const notBusy = () => page.waitForFunction(() => !document.querySelector('.is-loading'), null, { timeout: 180000, polling: 100 });
  const hud = async (sel) => { await page.evaluate((s) => document.querySelector(s).click(), sel); await page.waitForTimeout(50); await notBusy(); await frames(1); };
  for (let round = 1; round <= 3; round++) {
    for (const v of ['club', 'festival', 'hall']) await hud(`[data-stage-venue="${v}"]`);
    for (const g of ['sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass', 'strat']) await hud(`[data-stage-guitar="${g}"]`);
    for (const c of ['devon', 'chloe', 'maya', 'alex']) { await page.evaluate((id) => { const S = window.__shredder; S.stageScene.setCharacter(S.assets.getCharacterSync(id), { charId: id, hairColor: 'default', outfitColor: 'default', headwear: 'none', eyewear: 'none' }); }, c); await frames(1); }
    await frames(2);
    res.rounds.push(await info());
    console.log('round', round, JSON.stringify(res.rounds[round - 1]));
  }
  res.errors = errors; res.glError = await page.evaluate(() => window.__shredder.stageScene.engine.renderer.getContext().getError());
  fs.writeFileSync(outFile, JSON.stringify(res, null, 1)); console.log(JSON.stringify(res));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
