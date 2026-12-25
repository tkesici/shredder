const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const { browser, page, errors, bootMs } = await L.open(+process.argv[2] || 5173);
  console.log('bootMs', bootMs);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 2 });
  await L.renderFrom(page, '/tmp/claude-0/s/767637191183/scratchpad/tools/t_front.jpg', { pos: [0.3, 1.3, 2.4], target: [0, 1.05, 0] });
  await L.renderFrom(page, '/tmp/claude-0/s/767637191183/scratchpad/tools/t_lhand.jpg', { bone: 'LeftHand', pos: [0.25, 0.25, 0.6], fov: 28 });
  const info = await page.evaluate(() => { const r = window.__shredder.stageScene.engine.renderer; return { programs: r.info.programs.length, geometries: r.info.memory.geometries, textures: r.info.memory.textures, calls: r.info.render.calls, tris: r.info.render.triangles }; });
  console.log(JSON.stringify(info), errors);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
