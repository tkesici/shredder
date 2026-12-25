// mem3.cjs <port> <out.json> — GL object counts over 9 venue switches, the tripods' inventory per venue, teardown.
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/rv.cjs');
const fs = require('fs');
const [port, outFile] = [+process.argv[2], process.argv[3]];
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port);
  const log = { port, bootMs, snaps: {}, tripods: {} };
  const snap = async (name) => { const g = await R.glState(page); const gle = await page.evaluate(() => window.__shredder.stageScene.engine.renderer.getContext().getError()); log.snaps[name] = { live: g.live, mem: g.mem, programs: g.programs, glError: gle }; };
  const frame = (n = 1) => R.stepRender(page, null, { steps: 2, dt: 1 / 60, renders: n });
  // Every mesh in the scene that wears a material of the scanned work light: where it is, how big, how many triangles, shadow flags
  const tripods = () => page.evaluate(() => {
    const { stageScene: s, assets, THREE } = window.__shredder;
    const src = assets.stageFloodlight || (assets.stage && assets.stage.stageFloodlight); if (!src) return { error: 'no stageFloodlight in assets: ' + Object.keys(assets).join(',') };
    const mats = new Set(); src.traverse((o) => { if (o.isMesh) mats.add(o.material.uuid); });
    const box = new THREE.Box3(); const b = new THREE.Box3(); let meshes = 0, tris = 0; const flags = new Set(); let verts = 0; const sum = new THREE.Vector3(); const v = new THREE.Vector3();
    s.scene.updateMatrixWorld(true);
    s.scene.traverse((o) => {
      if (!o.isMesh || !mats.has(o.material.uuid)) return;
      let vis = true; for (let p = o; p; p = p.parent) if (!p.visible) vis = false; if (!vis) return;
      meshes++; const g = o.geometry; const pos = g.attributes.position; tris += (g.index ? g.index.count : pos.count) / 3;
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); box.expandByPoint(v); sum.add(v); verts++; }
      flags.add(`cast${+o.castShadow} recv${+o.receiveShadow} culled${+o.frustumCulled} norm${+!!pos.normalized} ${pos.array.constructor.name} attrs:${Object.keys(g.attributes).sort().join('+')}`);
    });
    const r = (x) => +x.toFixed(4);
    return { materials: mats.size, meshes, tris, verts, min: box.min.toArray().map(r), max: box.max.toArray().map(r), centroid: sum.divideScalar(Math.max(1, verts)).toArray().map(r), flags: [...flags] };
  });
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  await frame(2); await snap('start'); log.tripods.hall = await tripods();
  for (let i = 0; i < 9; i++) {
    const venue = ['club', 'festival', 'hall'][i % 3];
    await R.setVenue(page, venue); await frame(2);
    if (i < 2) log.tripods[venue] = await tripods();
    if (i % 3 === 2) await snap(`venues_${i + 1}`);
  }
  log.tripods.hall_again = await tripods();
  log.dispose = await page.evaluate(() => {
    const s = window.__shredder.stageScene; const r = s.engine.renderer; let error = null;
    r.forceContextLoss = () => {}; const realDispose = r.dispose.bind(r); r.dispose = () => {};
    try { s.dispose(); } catch (e) { error = String(e && e.stack || e).slice(0, 400); }
    const res = { error, mem: { ...r.info.memory }, programs: r.info.programs.length, live: { ...window.__gl.live } };
    realDispose();
    res.liveAfterRendererDispose = { ...window.__gl.live };
    return res;
  });
  log.errors = errors;
  fs.writeFileSync(outFile, JSON.stringify(log, null, 1));
  console.log(JSON.stringify(log));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
