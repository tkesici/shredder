// census.cjs <port> [query] — which objects each pass of one frame draws (hall, third person), grouped by owner.
const { R, det, freezeAll } = require('../render-review/s2_lib.cjs');
const fs = require('fs');
const port = +process.argv[2];
const query = process.argv[3] || '';
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port, { spy: false, query });
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await freezeAll(page);
  await det(page, null, { elapsed: 40, beat: 0, hype: 0.3, palette: 0, steps: 30, noImage: true, stats: false });
  const out = await page.evaluate(() => {
    const { stageScene: s, THREE } = window.__shredder;
    const r = s.engine.renderer; const rig = s.lightRig;
    const owner = (o) => {
      const path = [];
      for (let p = o; p; p = p.parent) path.unshift(p.name || p.type);
      let tag = 'other';
      for (let p = o; p; p = p.parent) {
        if (p === s.guitarist.root) { tag = 'lead'; break; }
        if (p === s.bassistModel || p === s.bassPivot) { tag = 'bassist'; break; }
        if (p === s.drummerModel) { tag = 'drummer'; break; }
        if (p === s.bandRiserGroup) { tag = 'riser+kit'; break; }
        if (p === s.venueRoot) { tag = 'venue'; break; }
        if (p === rig.root) { tag = 'rig'; break; }
        if (p === rig.haze) { tag = 'haze'; break; }
        if (p === s.crowd.root) { tag = 'crowd'; break; }
        if (p === s.camera) { tag = 'pov'; break; }
      }
      return { tag, path: path.slice(1).join('/') };
    };
    const log = [];
    const orig = r.renderBufferDirect.bind(r);
    r.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
      const pass = camera === rig.key.shadow.camera ? 'stageMap' : camera === rig.followSpot.shadow.camera ? 'heroMap' : scene === s.scene ? 'main' : 'post';
      const tris = (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3 * (object.isInstancedMesh ? object.count : 1);
      const o = owner(object);
      log.push({ pass, tag: o.tag, path: o.path, kind: object.isSkinnedMesh ? 'skinned' : object.isInstancedMesh ? 'inst' + object.count : object.type, tris: Math.round(tris), mat: (material.name || material.type) + (material.map ? '+map' : ''), matId: object.material && !Array.isArray(object.material) ? object.material.uuid.slice(0, 6) : 'multi', geoId: geometry.uuid.slice(0, 6) });
      return orig(camera, scene, geometry, material, object, group);
    };
    rig.key.shadow.needsUpdate = true; rig.followSpot.shadow.needsUpdate = true;
    s.cullCrowd(); s.engine.render(s.camera, performance.now());
    r.renderBufferDirect = orig;
    return { log, calls: r.info.render.calls, tris: r.info.render.triangles, programs: r.info.programs.length };
  });
  const byPass = {};
  for (const e of out.log) { const k = `${e.pass} ${e.tag}`; (byPass[k] = byPass[k] || { n: 0, tris: 0 }); byPass[k].n++; byPass[k].tris += e.tris; }
  console.log('port', port, 'boot', bootMs, 'calls', out.calls, 'tris', out.tris, 'programs', out.programs);
  for (const [k, v] of Object.entries(byPass).sort()) console.log(k.padEnd(22), String(v.n).padStart(4), String(v.tris).padStart(8));
  fs.writeFileSync(`${__dirname}/out/census_${port}.json`, JSON.stringify(out, null, 0));
  const show = (pass, tag) => { for (const e of out.log.filter((e) => e.pass === pass && (!tag || e.tag === tag))) console.log('  ', pass, e.tag.padEnd(9), e.kind.padEnd(8), String(e.tris).padStart(7), e.mat.padEnd(28), e.matId, e.geoId, e.path.slice(-70)); };
  show('stageMap'); show('heroMap');
  show('main', 'venue'); show('main', 'riser+kit'); show('main', 'other'); show('main', 'rig');
  console.log('errors', JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
