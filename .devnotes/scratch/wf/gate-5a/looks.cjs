// node looks.cjs <port> <label>  — dev server (needs window.__shredder): free-camera close-ups on the launch scene.
const H = require('./h.cjs'); const fs = require('fs'); const path = require('path');
const [port, label] = process.argv.slice(2);
(async () => {
  const o = await H.launch({ name: 'looks_' + label, w: 960, h: 600 }); const { page, dir } = o;
  await page.goto(`http://localhost:${port}/`, { waitUntil: 'commit' });
  await H.waitReveal(page, 300000);
  await page.waitForFunction(() => window.__shredder && window.__shredder.stageScene, null, { timeout: 60000 });
  // everything prepared (candidate) before pictures, so no pick shows a busy state
  await page.waitForFunction(() => [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled), null, { timeout: 120000 });
  const render = async (name, spec) => {
    const data = await page.evaluate((spec) => {
      const { stageScene: s, THREE } = window.__shredder; const r = s.engine.renderer;
      const cam = new THREE.PerspectiveCamera(spec.fov || 25, r.domElement.width / r.domElement.height, 0.02, 120);
      const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
      let t;
      if (spec.bone) {
        const root = spec.model === 'bassist' ? s.bassistModel : spec.model === 'drummer' ? s.drummerModel : s.guitarist.model;
        let b = null; root.traverse((x) => { if (!b && x.name === spec.bone) b = x; });
        if (!b) return 'NOBONE';
        t = b.getWorldPosition(new THREE.Vector3());
        // offset in the model's own facing: rotate by the model's world yaw
        const q = root.getWorldQuaternion(new THREE.Quaternion());
        cam.position.copy(t).add(V(spec.off).applyQuaternion(q));
        if (spec.tOff) t.add(V(spec.tOff).applyQuaternion(q));
      } else if (spec.obj === 'guitar') {
        const p = s.guitarist.guitarPivot; t = p.getWorldPosition(new THREE.Vector3());
        const q = s.guitarist.root.getWorldQuaternion(new THREE.Quaternion());
        cam.position.copy(t).add(V(spec.off).applyQuaternion(q));
        if (spec.tOff) t.add(V(spec.tOff).applyQuaternion(q));
      } else if (spec.obj === 'crowd') {
        const bb = s.crowdBounds; const cx = (bb.min.x + bb.max.x) / 2;
        cam.position.set(cx + spec.off[0], bb.min.y + spec.off[1], bb.min.z + spec.off[2]); t = new THREE.Vector3(cx + spec.tOff[0], bb.min.y + spec.tOff[1], bb.min.z + spec.tOff[2]);
      } else { cam.position.copy(V(spec.pos)); t = V(spec.target); }
      cam.lookAt(t); cam.updateMatrixWorld(true);
      s.engine.render(cam, performance.now());
      return r.domElement.toDataURL('image/jpeg', 0.9);
    }, spec);
    if (!data.startsWith('data:')) { console.log(name, data); return; }
    fs.writeFileSync(path.join(dir, name + '.jpg'), Buffer.from(data.split(',')[1], 'base64'));
  };
  const settle = async () => { await H.waitIdle(page, 120000); await page.waitForTimeout(900); };
  const meshes = async () => page.evaluate(() => { const { stageScene: s } = window.__shredder; const list = (root) => { const out = []; if (root) root.traverse((x) => { if (x.isMesh) out.push(x.name + (x.visible ? '' : '(hidden)')); }); return out.sort().join(','); }; return { lead: list(s.guitarist.model), bassist: list(s.bassistModel), drummer: list(s.drummerModel) }; });
  const R = { meshes: {} };
  const face = { bone: 'Head', off: [0.05, 0.04, 0.42], tOff: [0, 0.04, 0], fov: 22 };
  for (const c of ['alex', 'devon', 'chloe', 'maya']) {
    await page.click(`[data-char="${c}"]`); await settle();
    await render('face_' + c, face);
    R.meshes[c] = (await meshes()).lead;
  }
  await page.click('[data-headwear="cap"]'); await page.click('#btnToggleShades'); await settle();
  await render('face_maya_cap_shades', face);
  await page.click('[data-headwear="none"]'); await page.click('#btnToggleShades'); await page.click('[data-char="alex"]'); await settle();
  const m = await meshes(); R.meshes.bassist = m.bassist; R.meshes.drummer = m.drummer;
  await render('face_bassist', { ...face, model: 'bassist' });
  await render('face_drummer', { ...face, model: 'drummer', off: [0.05, 0.1, 0.5] });
  R.crowd = await page.evaluate(() => { const { stageScene: s } = window.__shredder; const b = s.crowdBounds; const names = new Set(); s.crowd && s.crowd.group && s.crowd.group.traverse((x) => { if (x.isMesh) names.add(x.name + (x.visible ? '' : '(hidden)')); }); return { min: b.min.toArray(), max: b.max.toArray(), ready: s.crowdReady, meshes: [...names].sort().join(',') }; });
  await render('crowd_near', { obj: 'crowd', off: [0, 1.75, -1.2], tOff: [0.3, 1.55, 1.2], fov: 26 });
  await render('crowd_face', { obj: 'crowd', off: [0.6, 1.7, -0.2], tOff: [0.9, 1.6, 1.4], fov: 20 });
  for (const v of ['hall', 'club', 'festival']) {
    await page.click(`[data-venue="${v}"]`); await settle();
    await render(`mic_${v}`, { pos: [-1.35 + 0.25, 1.25 + 1.45, 3.45 + 0.9], target: [-1.35, 1.25 + 1.2, 3.45], fov: 30 });
    await render(`drums_${v}`, { pos: [1.2, 1.25 + 1.5, -3.35 + 2.6], target: [0, 1.25 + 0.75, -3.35], fov: 30 });
    await render(`guitar_${v}`, { obj: 'guitar', off: [0.1, 0.1, 0.6], fov: 34 });
  }
  await page.click('[data-guitar="sunburst"]'); await settle();
  await render('guitar_sunburst_festival', { obj: 'guitar', off: [0.1, 0.1, 0.6], fov: 34 });
  await page.click('[data-guitar="bass"]'); await settle();
  await render('guitar_bass_festival', { obj: 'guitar', off: [0.1, 0.1, 0.7], fov: 34 });
  R.errors = o.errors; H.save(dir, 'result.json', R);
  console.log(JSON.stringify(R, null, 1));
  await o.browser.close();
})().catch((e) => { console.log('LOOKS ERROR', e.message); process.exit(1); });
