// viewsA.cjs <port> <outdir> — gate-4b: the lead (alex, strat, hall) and the bassist from identical cameras, light palette, grain and
// animation phase pinned; numbers of where hands, guitar and pick are in the lead's own space for each shot.
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/rv.cjs');
const S2 = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/s2_lib.cjs');
const fs = require('fs');
const [port, out] = [+process.argv[2], process.argv[3]];
const PIN = 'if (s.engine.post) s.engine.post.frame = 0; ';
const BASE = { elapsed: 40, palette: 1, hype: 0.3, beat: 0, quality: 0.92 };
const CHORDS = { E: [0, 0, 1, 2, 2, 0], Em: [0, 0, 0, 2, 2, 0], A: [0, 2, 2, 2, 0, -1], Am: [0, 1, 2, 2, 0, -1], D: [2, 3, 2, 0, -1, -1], Dm: [1, 3, 2, 0, -1, -1], G: [3, 0, 0, 0, 2, 3], C: [0, 1, 0, 2, 3, -1], F: [1, 1, 2, 3, 3, 1], B7: [2, 0, 2, 1, 2, -1] };
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port, { spy: false });
  const log = { port, bootMs, nums: {}, chordsUsed: null };
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  log.chordsUsed = await page.evaluate(() => { try { return window.__shredder.controller.activeChord && window.__shredder.controller.activeChord.name; } catch (e) { return String(e); } });
  const nums = (name) => page.evaluate(() => {
    const { stageScene: s, THREE } = window.__shredder; const g = s.guitarist; const root = g.root; root.updateMatrixWorld(true);
    const L = (o) => { const v = o.getWorldPosition(new THREE.Vector3()); root.worldToLocal(v); return v.toArray().map((x) => +(x * 1000).toFixed(1)); };
    const bone = (n) => { let b = null; g.model.traverse((o) => { if (o.name === n) b = o; }); return b ? L(b) : null; };
    const mq = new THREE.Quaternion(); g.guitarMount.getWorldQuaternion(mq); const rq = new THREE.Quaternion(); root.getWorldQuaternion(rq).invert(); mq.premultiply(rq); const e = new THREE.Euler().setFromQuaternion(mq, 'ZYX');
    g.pickMesh.geometry.computeBoundingBox(); const tip = new THREE.Vector3(0, g.pickMesh.geometry.boundingBox.min.y, 0); g.pickMesh.updateWorldMatrix(true, false); tip.applyMatrix4(g.pickMesh.matrixWorld).applyMatrix4(g.guitarMount.matrixWorld.clone().invert());
    return { lhand: bone('LeftHand'), rhand: bone('RightHand'), relbow: bone('RightForeArm'), lelbow: bone('LeftForeArm'), head: bone('Head'), hips: bone('Hips'), mount: L(g.guitarMount), mountEulerDeg: [e.x, e.y, e.z].map((x) => +(x * 180 / Math.PI).toFixed(2)), pickTipGuitar: tip.toArray().map((x) => +(x * 1000).toFixed(1)), headRotX: bone('Head') && +g.headBone.rotation.x.toFixed(3), cam: [s.camera.fov, s.camera.near], playerX: +s.playerX.toFixed(3) };
  }).then((n) => { log.nums[name] = n; });
  const shot = async (name, o) => { await S2.det(page, `${out}/${name}.jpg`, { ...BASE, ...o, pre: PIN + (o.pre || ''), stats: false }); await nums(name); };
  const rel = (pos, target, fov) => ({ pos, target, fov, rel: true, near: 0.05 });
  const strum = (f, dir = 'down') => `s.triggerGuitarHit('${dir}', ${JSON.stringify(f)}); `;
  const pinAnim = 's.guitarist.mixer.setTime(1.0); if (s.bassistMixer) s.bassistMixer.setTime(1.0); s.triggerBassNote(43); ';
  // --- game cameras with chord C held
  await S2.det(page, null, { ...BASE, steps: 30, pre: PIN + pinAnim + strum(CHORDS.C), stats: false, noImage: true });
  for (const [cam, name] of [[0, 'cam_tps'], [2, 'cam_front'], [3, 'cam_arena']]) { await R.clickCam(page, cam); await shot(name, { steps: 40, pre: pinAnim }); }
  await R.clickCam(page, 0);
  // --- fretting hand, ten open chords (free camera fixed in the lead's space, same on both builds)
  for (const [n, f] of Object.entries(CHORDS)) await shot(`lh_${n}`, { steps: 24, dt: 1 / 30, pre: pinAnim + strum(f), cam: rel([0.62, 1.52, 0.72], [0.42, 1.22, 0.17], 24) });
  // --- picking hand at rest, mid down-strum, mid up-strum, mid pluck (string index 2)
  const RH = rel([-0.38, 1.45, 0.78], [-0.2, 1.0, 0.2], 24);
  await shot('rh_rest', { steps: 40, pre: pinAnim, cam: RH });
  await shot('rh_strum_dn', { steps: 4, dt: 1 / 80, pre: pinAnim + 'for (let i = 0; i < 40; i++) s.update(1 / 30); ' + strum(CHORDS.E), cam: RH });
  await shot('rh_strum_up', { steps: 4, dt: 1 / 80, pre: pinAnim + 'for (let i = 0; i < 40; i++) s.update(1 / 30); ' + strum(CHORDS.E, 'up'), cam: RH });
  await shot('rh_pluck', { steps: 3, dt: 1 / 80, pre: pinAnim + 'for (let i = 0; i < 40; i++) s.update(1 / 30); ' + `s.triggerGuitarHit('down', ${JSON.stringify(CHORDS.E)}, ${port % 100 === 79 && port < 5200 ? 2 : 'true'}); `, cam: RH });
  // --- body standing: front, picking side, fretting side, back (strap), from above
  const VIEWS = { front: rel([0.0, 1.15, 2.3], [0, 1.0, 0], 36), sideR: rel([-2.2, 1.1, 0.25], [0, 1.0, 0.1], 34), sideL: rel([2.2, 1.1, 0.25], [0, 1.0, 0.1], 34), back: rel([0.3, 1.5, -1.9], [0, 1.15, 0], 34), top: rel([0.0, 2.9, 0.5], [0, 1.0, 0.15], 34) };
  for (const [v, cam] of Object.entries(VIEWS)) await shot(`stand_${v}`, { steps: 40, pre: pinAnim + strum(CHORDS.C), cam });
  // --- walking and running (three phases each), side and front
  for (const [mode, sprint] of [['walk', false], ['run', true]]) {
    for (const [ph, steps] of [[0, 30], [1, 6], [2, 6]]) {
      await S2.det(page, `${out}/${mode}_side_${ph}.jpg`, { ...BASE, steps, pre: PIN + (ph === 0 ? pinAnim + strum(CHORDS.C) + `s.playerX = 0; s.playerZ = 1.85; s.setMoveInput(0, 1, ${sprint}); ` : ''), cam: VIEWS.sideR, stats: false }); await nums(`${mode}_side_${ph}`);
      await S2.det(page, `${out}/${mode}_front_${ph}.jpg`, { ...BASE, steps: 0, pre: PIN, cam: VIEWS.front, stats: false });
    }
    await S2.det(page, null, { ...BASE, steps: 40, pre: PIN + 's.setMoveInput(0, 0, false); s.playerX = 0; s.playerZ = 1.85; ', stats: false, noImage: true });
  }
  // --- the bassist (shares the hold code)
  const bz = await page.evaluate(() => { const { stageScene: s, THREE } = window.__shredder; const v = s.bassistModel.getWorldPosition(new THREE.Vector3()); const q = new THREE.Vector3(0, 0, 1).applyQuaternion(s.bassistModel.getWorldQuaternion(new THREE.Quaternion())); return { p: v.toArray(), f: q.toArray() }; });
  log.bassist = bz; const [bx, by, bzz] = bz.p; const [fx, , fz] = bz.f;
  const bcam = (d, h, side, th, fov) => ({ pos: [bx + fx * d - fz * side, by + h, bzz + fz * d + fx * side], target: [bx, by + th, bzz], fov, near: 0.05 });
  const bnums = (name) => page.evaluate(() => { const { stageScene: s, THREE } = window.__shredder; const m = s.bassistModel; m.updateMatrixWorld(true); const L = (o) => { const v = o.getWorldPosition(new THREE.Vector3()); m.worldToLocal(v); return v.toArray().map((x) => +(x * 1000).toFixed(1)); }; const bone = (n) => { let b = null; m.traverse((o) => { if (o.name === n) b = o; }); return b ? L(b) : null; }; return { lhand: bone('LeftHand'), rhand: bone('RightHand'), mount: L(s.bassMount), pick: s.bassPick ? L(s.bassPick) : null }; }).then((n) => { log.nums[name] = n; });
  for (const [beat, nm] of [[0, 'b0'], [1, 'b1']]) {
    await S2.det(page, `${out}/bass_front_${nm}.jpg`, { ...BASE, beat, steps: 20, pre: PIN + pinAnim, cam: bcam(2.3, 1.15, 0, 1.0, 34), stats: false }); await bnums(`bass_${nm}`);
    await S2.det(page, `${out}/bass_close_${nm}.jpg`, { ...BASE, beat, steps: 0, pre: PIN, cam: bcam(1.1, 1.35, -0.25, 1.0, 34), stats: false });
    await S2.det(page, `${out}/bass_side_${nm}.jpg`, { ...BASE, beat, steps: 0, pre: PIN, cam: bcam(0.2, 1.1, -2.0, 1.0, 34), stats: false });
  }
  for (const note of [40, 45, 50, 55]) { await S2.det(page, `${out}/bass_note_${note}.jpg`, { ...BASE, steps: 20, pre: PIN + `s.bassistMixer.setTime(1.0); s.triggerBassNote(${note}); `, cam: bcam(1.1, 1.35, 0.25, 1.05, 30), stats: false }); await bnums(`bass_note_${note}`); }
  log.info = await page.evaluate(() => { const r = window.__shredder.stageScene.engine.renderer; return { programs: r.info.programs.length, mem: { ...r.info.memory } }; });
  log.errors = errors;
  fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log('done', JSON.stringify(log.errors), JSON.stringify(log.info));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
