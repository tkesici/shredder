// Explore model / guitar structure in the real game (no measuring yet).
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const port = +process.argv[2] || 5182; const char = process.argv[3] || 'alex'; const guitar = process.argv[4] || 'strat';
  const { browser, page, errors, bootMs } = await L.open(port);
  console.log('bootMs', bootMs);
  await L.enterStage(page, { char, guitar, cam: 2, settleMs: 1500 });
  const info = await page.evaluate(() => {
    const { stageScene: s, THREE, assets } = window.__shredder;
    cancelAnimationFrame(s.animFrameId);
    const out = {};
    out.sceneKeys = Object.keys(s).filter((k) => /guitar|pov|bass|anim|running|camera|preview/i.test(k));
    const g = s.guitarist;
    out.guitaristKeys = Object.keys(g);
    const meshes = [];
    g.model.traverse((o) => { if (o.isSkinnedMesh) meshes.push({ name: o.name, verts: o.geometry.attributes.position.count, tris: (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, bones: o.skeleton.bones.length, morph: Object.keys(o.geometry.morphAttributes || {}), bindMode: o.bindMode, visible: o.visible, mat: Array.isArray(o.material) ? o.material.map((m) => m.name) : o.material.name }); });
    out.meshes = meshes;
    const bones = []; g.model.traverse((o) => { if (o.isBone && /^LeftHand|LeftForeArm|LeftArm|LeftShoulder/.test(o.name)) bones.push(o.name); });
    out.leftBones = bones;
    out.rootScale = g.root.scale.toArray(); out.modelScale = g.model.scale.toArray();
    const ms = new THREE.Vector3(); g.guitarMount.updateWorldMatrix(true, false); g.guitarMount.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), ms); out.mountWorldScale = ms.toArray();
    const gm = []; g.guitarModelSlot.traverse((o) => { if (o.isMesh) gm.push({ name: o.name, parent: o.parent && o.parent.name, verts: o.geometry.attributes.position.count, tris: (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, mat: Array.isArray(o.material) ? o.material.map((m) => m.name).join('|') : o.material.name }); });
    out.guitarMeshes = gm;
    const spec = g.guitarSpec; const sp = {}; for (const [k, v] of Object.entries(spec)) sp[k] = (v && v.isVector3) ? v.toArray() : (v && v.length !== undefined ? Array.from(v) : v); out.spec = sp;
    out.assetsKeys = Object.keys(assets);
    out.fh = Object.keys(g.hold.frettingHand);
    out.pov = Object.keys(s.povViewmodel);
    // manual stepping cost
    const t0 = performance.now(); for (let i = 0; i < 60; i++) s.update(1 / 60); out.updateMs60 = performance.now() - t0;
    return out;
  });
  console.log(JSON.stringify(info, null, 1));
  if (errors.length) console.log('ERRORS', errors.slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
