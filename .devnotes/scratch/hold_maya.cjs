const { boot } = require('./hold_lib.cjs'); const fs = require('fs');
(async () => {
  const { browser, page } = await boot();
  await page.click('[data-char="maya"]'); await page.click('#btnEnterStage').catch(() => {}); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-cam="2"]').click()); await page.waitForTimeout(500);
  const pics = await page.evaluate(() => {
    const { stageScene: s, THREE } = window.__shredder; const r = s.engine.renderer, G = s.guitarist, root = G.root; const out = {};
    const V = (x, y, z) => new THREE.Vector3(x, y, z); const loc = (x, y, z) => root.localToWorld(V(x, y, z));
    const cam = new THREE.PerspectiveCamera(24, r.domElement.width / r.domElement.height, 0.02, 60);
    const shot = (name, p, t) => { cam.position.copy(p); cam.lookAt(t); cam.updateMatrixWorld(true); r.render(s.scene, cam); out[name] = r.domElement.toDataURL('image/jpeg', 0.9); };
    G.update(0.03, 0, false, 0, 0); s.scene.updateMatrixWorld(true);
    shot('ik_r', loc(-0.9, 1.5, 1.3), loc(-0.2, 1.3, 0.05)); shot('ik_l', loc(0.9, 1.5, 1.3), loc(0.2, 1.3, 0.05));
    G.mixer.update(0.001); s.scene.updateMatrixWorld(true);
    shot('anim_r', loc(-0.9, 1.5, 1.3), loc(-0.2, 1.3, 0.05)); shot('anim_l', loc(0.9, 1.5, 1.3), loc(0.2, 1.3, 0.05));
    const info = {}; G.model.traverse(o => { if (o.isSkinnedMesh) info[o.name] = [o.geometry.attributes.position.count, o.material.name, o.material.transparent, o.material.alphaTest, o.material.side]; });
    out.info = info; return out;
  });
  console.log(JSON.stringify(pics.info)); delete pics.info;
  for (const k in pics) fs.writeFileSync(`hold/maya_${k}.jpg`, Buffer.from(pics[k].split(',')[1], 'base64'));
  await browser.close();
})();
