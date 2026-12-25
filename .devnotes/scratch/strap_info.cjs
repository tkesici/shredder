const { boot } = require('./hold_lib.cjs');
(async () => {
  const { browser, page, errs } = await boot();
  const info = await page.evaluate(async () => {
    const { assets, THREE, stageScene } = window.__shredder;
    const out = {};
    const describe = (tpl) => {
      const r = { rootIdentity: tpl.matrixWorld.equals(new THREE.Matrix4()), parent: !!tpl.parent, meshes: [], bones: {} };
      tpl.updateMatrixWorld(true);
      tpl.traverse(o => {
        if (o.isMesh) {
          const g = o.geometry; const m = o.material;
          const e = { name: o.name, mat: m.name, verts: g.attributes.position.count, tris: (g.index ? g.index.count : g.attributes.position.count) / 3, skinned: !!o.isSkinnedMesh, loft: !!m.userData.__suitLoftApplied };
          if (o.isSkinnedMesh) { e.bindMode = o.bindMode; e.bindIdentity = o.bindMatrix.equals(new THREE.Matrix4()); e.meshWorldIdentity = o.matrixWorld.equals(new THREE.Matrix4()); e.nb = o.skeleton.bones.length;
            // rest vs bind
            let maxd = 0; o.skeleton.bones.forEach((b, i) => { const m4 = new THREE.Matrix4().multiplyMatrices(b.matrixWorld, o.skeleton.boneInverses[i]); const id = new THREE.Matrix4(); for (let k = 0; k < 16; k++) maxd = Math.max(maxd, Math.abs(m4.elements[k] - id.elements[k])); }); e.restVsBind = maxd; }
          r.meshes.push(e);
        }
      });
      for (const n of ['Hips','Spine','Spine1','Spine2','Neck','Head','LeftShoulder','LeftArm','LeftForeArm','RightShoulder','RightArm','LeftUpLeg','RightUpLeg']) { const b = tpl.getObjectByName(n); if (b) { const p = b.getWorldPosition(new THREE.Vector3()); r.bones[n] = [p.x, p.y, p.z].map(v => +v.toFixed(3)); } }
      return r;
    };
    for (const id of ['alex','devon','chloe','maya']) { const c = await assets.getCharacter(id); out[id] = describe(c.template); }
    out.bassist = describe(assets.secondary.bassistTemplate);
    return out;
  });
  console.log(JSON.stringify(info, null, 1)); console.log(errs.join('\n'));
  await browser.close();
})();
