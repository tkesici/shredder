const { boot } = require('./hold_lib.cjs');
(async () => {
  const { browser, page, errs } = await boot();
  const res = await page.evaluate(() => {
    const { assets, THREE } = window.__shredder;
    const out = {};
    const tmpl = {}; for (const [id, c] of assets.allCharacters) tmpl[id] = c.template; tmpl.bassist = assets.secondary.bassistTemplate;
    const f = (v) => v.toArray().map(n => +n.toFixed(3));
    for (const id in tmpl) {
      const m = tmpl[id]; m.updateMatrixWorld(true);
      const B = (n) => m.getObjectByName(n);
      const wp = (n) => B(n) ? B(n).getWorldPosition(new THREE.Vector3()) : null;
      const o = {};
      for (const side of ['Left', 'Right']) {
        const names = ['Shoulder', 'Arm', 'ForeArm', 'Hand'].map(n => side + n);
        o[side + 'Chain'] = names.map(n => wp(n) ? f(wp(n)) : null);
        const hand = B(side + 'Hand'); const inv = hand.matrixWorld.clone().invert();
        const hl = {};
        for (const fg of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) for (const j of [1, 2, 3, 4]) {
          const b = B(`${side}Hand${fg}${j}`); if (!b) { hl[fg + j] = null; continue; }
          hl[fg + j] = f(b.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv).multiplyScalar(hand.getWorldScale(new THREE.Vector3()).x));
          if (j === 1) hl[fg + '1rot'] = f(new THREE.Vector3().setFromEuler(b.rotation)), hl[fg+'1childLocal'] = B(`${side}Hand${fg}2`) ? f(B(`${side}Hand${fg}2`).position) : null;
        }
        o[side + 'HandLocal'] = hl;
        o[side + 'HandScale'] = f(hand.getWorldScale(new THREE.Vector3()));
        o[side + 'ForeChildLocal'] = f(hand.position);
      }
      for (const n of ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftUpLeg', 'RightUpLeg']) o[n] = wp(n) ? f(wp(n)) : null;
      let skinned = []; m.traverse(x => { if (x.isSkinnedMesh) skinned.push(x.name + ':' + x.geometry.attributes.position.count + ':' + (x.material.name||'')); });
      o.meshes = skinned;
      out[id] = o;
    }
    const specs = {}; for (const [id, g] of assets.allGuitars) specs[id] = g.spec; specs.bassSecondary = assets.secondary.bassGuitar.spec;
    out.specs = specs;
    return out;
  });
  require('fs').writeFileSync('hold/probe.json', JSON.stringify(res, null, 1));
  console.log(errs.join('\n')); await browser.close();
})();
