// cull.cjs <port> <out.json> <part: A|B> — gate-3: does the fixed-sphere culling of the band ever show?
// Analytic: skinned vertex extent against the sphere; per camera config "culled by three's test while a skinned vertex is inside
// the frustum" for the main camera, the stage shadow camera and the lead's shadow camera.
// Pixels: the same frame drawn with culling on and with culling off (both shadow maps redrawn), compared pixel by pixel.
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/rv.cjs');
const fs = require('fs');
const [port, outFile, part] = [+process.argv[2], process.argv[3], process.argv[4] || 'A'];

const PAGE_LIB = () => {
  const { stageScene: s, THREE } = window.__shredder;
  const e = s.engine, r = e.renderer;
  const v = new THREE.Vector3();
  const band = () => [['drummer', s.drummerModel], ['bassist', s.bassistModel]].filter((x) => x[1]);
  const skinned = (m) => { const a = []; m.traverse((o) => { if (o.isSkinnedMesh) a.push(o); }); return a; };
  const sphereW = (mesh) => mesh.boundingSphere.clone().applyMatrix4(mesh.matrixWorld);
  const verts = (model, k) => {
    model.updateMatrixWorld(true);
    const pts = [];
    for (const mesh of skinned(model)) {
      const n = mesh.geometry.attributes.position.count;
      for (let i = 0; i < n; i += k) { mesh.getVertexPosition(i, v); v.applyMatrix4(mesh.matrixWorld); pts.push(v.x, v.y, v.z); }
    }
    return pts;
  };
  const measure = (k = 2) => band().map(([name, model]) => {
    model.updateMatrixWorld(true);
    const meshes = skinned(model); const sw = meshes.map(sphereW); const C = sw[0].center;
    const pts = verts(model, k); let maxD = 0, far = null;
    for (let i = 0; i < pts.length; i += 3) { const d = Math.hypot(pts[i] - C.x, pts[i + 1] - C.y, pts[i + 2] - C.z); if (d > maxD) { maxD = d; far = [pts[i], pts[i + 1], pts[i + 2]]; } }
    let maxA = 0, nameA = '';
    model.traverse((o) => {
      if (!o.isMesh || o.isSkinnedMesh || !o.visible) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const b = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld); const d = b.center.distanceTo(C) + b.radius;
      if (d > maxA) { maxA = d; nameA = o.name || o.parent?.name || '?'; }
    });
    const p = model.getWorldPosition(new THREE.Vector3());
    return { name, pos: p.toArray().map((x) => +x.toFixed(3)), centre: C.toArray().map((x) => +x.toFixed(3)), radius: +sw[0].radius.toFixed(4),
      spheresAgree: sw.every((x) => x.center.distanceTo(C) < 1e-3 && Math.abs(x.radius - sw[0].radius) < 1e-3), nSkinned: meshes.length, verts: pts.length / 3,
      flags: meshes.map((m) => m.frustumCulled), maxVertDist: +maxD.toFixed(3), farVert: far && far.map((x) => +x.toFixed(2)), margin: +(sw[0].radius - maxD).toFixed(3),
      attachReach: +maxA.toFixed(3), attachName: nameA };
  });
  /** Plays `seconds` of show with beats, drum hits and bass notes; returns the worst margin of each member. */
  const animate = (seconds, hype) => {
    const worst = {}; const hips = {};
    const steps = Math.round(seconds * 30);
    for (let i = 0; i < steps; i++) {
      s.setHype(hype);
      if (i % 12 === 0) s.triggerBeat(i % 48 === 0);
      if (i % 7 === 0) s.triggerBassNote(28 + ((i * 5) % 24));
      s.update(1 / 30);
      for (const m of measure(4)) {
        if (!worst[m.name] || m.margin < worst[m.name].margin) worst[m.name] = { ...m, step: i };
        const h = hips[m.name] || (hips[m.name] = { minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9, minAttach: 1e9, maxAttach: 0 });
        h.minX = Math.min(h.minX, m.centre[0]); h.maxX = Math.max(h.maxX, m.centre[0]); h.minZ = Math.min(h.minZ, m.centre[2]); h.maxZ = Math.max(h.maxZ, m.centre[2]);
        h.maxAttach = Math.max(h.maxAttach, m.attachReach);
      }
    }
    return { seconds, hype, worst, centreRange: hips };
  };
  const pm = new THREE.Matrix4();
  const camFrustum = (cam) => { cam.updateMatrixWorld(true); pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); return new THREE.Frustum().setFromProjectionMatrix(pm); };
  const shadowFrustum = (light) => { light.updateMatrixWorld(true); light.target.updateMatrixWorld(true); light.shadow.updateMatrices(light); return light.shadow.getFrustum().clone(); };
  /** Per member and frustum: 'c' culled by the renderer's own test, 'v' drawn; and how many skinned vertices lie inside the frustum. */
  const visCheck = () => {
    const rig = s.lightRig;
    const frs = { main: camFrustum(s.camera), stage: shadowFrustum(rig.key), hero: shadowFrustum(rig.followSpot) };
    const out = {};
    for (const [name, model] of band()) {
      const pts = verts(model, 5); const meshes = skinned(model);
      for (const [fname, f] of Object.entries(frs)) {
        const culled = meshes.map((m) => !f.intersectsObject(m));
        let inside = 0;
        for (let i = 0; i < pts.length; i += 3) if (f.containsPoint(v.set(pts[i], pts[i + 1], pts[i + 2]))) inside++;
        out[`${name}.${fname}`] = [culled.every(Boolean) ? 'c' : culled.some(Boolean) ? 'p' : 'v', inside];
      }
    }
    return out;
  };
  const cv = document.createElement('canvas'); const ctx = cv.getContext('2d', { willReadFrequently: true });
  const grab = (t) => {
    const rig = s.lightRig; rig.key.shadow.needsUpdate = true; rig.followSpot.shadow.needsUpdate = true;
    if (e.post) e.post.frame = 0;   // same grain pattern in every compared frame
    s.cullCrowd(); e.render(s.camera, t);
    const src = r.domElement; cv.width = src.width; cv.height = src.height; ctx.drawImage(src, 0, 0);
    return ctx.getImageData(0, 0, cv.width, cv.height).data;
  };
  const setCull = (on) => { for (const [, m] of band()) for (const mesh of skinned(m)) mesh.frustumCulled = on; };
  const diff = (a, b) => { let n = 0, n8 = 0, mx = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d) { n++; if (d > 8) n8++; if (d > mx) mx = d; } } return [n, n8, mx]; };
  let pixMs = 0, pixN = 0;
  /** [differing pixels, of them >8/255, max] between culling on and culling off; with `aa` also on against on (the noise floor). */
  const pixelCmp = (aa) => {
    const t0 = performance.now(); const t = 12345;
    setCull(true); const A = grab(t); const A2 = aa ? grab(t) : null; setCull(false); const B = grab(t); setCull(true);
    pixMs += performance.now() - t0; pixN += aa ? 3 : 2;
    return { ab: diff(A, B), aa: A2 ? diff(A, A2) : undefined, calls: r.info.render.calls };
  };
  const place = (x, z, yaw, pitch) => { s.playerX = x; s.playerZ = z; s.velocityX = 0; s.velocityZ = 0; s.lookYaw = yaw; s.lookPitch = pitch; s.setMoveInput(0, 0, false); s.update(0.2); s.update(0.2); };
  const sweep = (positions, yaws, pitches, pixEvery) => {
    const rows = []; let k = 0;
    for (const [x, z] of positions) for (const pitch of pitches) for (const yaw of yaws) {
      place(x, z, yaw, pitch);
      const row = { x, z, yaw: +yaw.toFixed(2), pitch, vis: visCheck() };
      if (pixEvery && k % pixEvery === 0) row.pix = pixelCmp(k % (pixEvery * 8) === 0);
      rows.push(row); k++;
    }
    return rows;
  };
  /** A few frames of the camera as it is (Front, Arena, preview): analytic check each, pixel compare each. */
  const still = (n, dt) => { const rows = []; for (let i = 0; i < n; i++) { s.update(dt); rows.push({ vis: visCheck(), pix: pixelCmp(i === 0), cam: s.camera.position.toArray().map((x) => +x.toFixed(2)) }); } return rows; };
  const walk = (dirX, dirY, n, sprint, jumpAt) => {
    const rows = [];
    for (let i = 0; i < n; i++) {
      s.setMoveInput(dirX, dirY, sprint);
      if (i === jumpAt) s.triggerRockJump([0, 0, 1, 2, 2, 0]);
      s.update(1 / 30);
      const row = { x: +s.playerX.toFixed(2), z: +s.playerZ.toFixed(2), vis: visCheck() };
      if (i % 5 === 0) row.pix = pixelCmp(false);
      rows.push(row);
    }
    s.setMoveInput(0, 0, false);
    return rows;
  };
  window.__g3 = { measure, animate, visCheck, pixelCmp, place, sweep, still, walk, timing: () => ({ pixMs: Math.round(pixMs), pixN }) };
};

/** Folds sweep rows into counts; a violation = culled or partly culled while a skinned vertex is inside that frustum. */
function fold(rows) {
  const sum = { configs: rows.length, states: {}, violations: [], pix: { n: 0, differing: 0, worst: [0, 0, 0], aaWorst: [0, 0, 0], culledCompared: 0, maxDiff: 0, maxOver8: 0, aaN: 0, aaMaxDiff: 0 }, pixDiffs: [] };
  for (const row of rows) {
    for (const [key, [state, inside]] of Object.entries(row.vis)) {
      const k = `${key}:${state}`; sum.states[k] = (sum.states[k] || 0) + 1;
      if (state !== 'v' && inside > 0) sum.violations.push({ key, state, inside, at: [row.x, row.z, row.yaw, row.pitch] });
    }
    if (row.pix) {
      sum.pix.n++;
      if (Object.entries(row.vis).some(([k, [st]]) => st !== 'v' && !k.endsWith('.stage'))) sum.pix.culledCompared++;
      if (row.pix.ab[0] > 0) { sum.pix.differing++; sum.pixDiffs.push({ at: [row.x, row.z, row.yaw, row.pitch, row.cam], ab: row.pix.ab, vis: row.vis }); }
      if (row.pix.ab[0] > sum.pix.worst[0]) sum.pix.worst = row.pix.ab;
      sum.pix.maxDiff = Math.max(sum.pix.maxDiff, row.pix.ab[2]); sum.pix.maxOver8 = Math.max(sum.pix.maxOver8, row.pix.ab[1]);
      if (row.pix.aa) { sum.pix.aaN++; sum.pix.aaMaxDiff = Math.max(sum.pix.aaMaxDiff, row.pix.aa[2]); }
      if (row.pix.aa && row.pix.aa[0] > sum.pix.aaWorst[0]) sum.pix.aaWorst = row.pix.aa;
    }
  }
  sum.pixDiffs = sum.pixDiffs.slice(0, 12);
  sum.violations = sum.violations.slice(0, 12);
  return sum;
}

const YAWS12 = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6 + 0.13);
const YAWS8 = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4 + 0.31);
const PITCHES = [-0.55, 0, 0.55];
// centre, beside the bassist, on the bassist's mark, behind him at the back edge, front-left corner, back-right corner, in front of the drums, front centre
const POSITIONS = [[0, 1.85], [-3.7, -1.1], [-4.6, -1.6], [-5.6, -2.4], [-8, 4.6], [8, -2.4], [0.9, -2.4], [0, 4.6]];

(async () => {
  const t0 = Date.now();
  const { browser, page, errors, bootMs } = await R.open(port, { spy: false, width: 640, height: 400 });
  const log = { port, part, bootMs, errors };
  const flush = () => fs.writeFileSync(outFile, JSON.stringify(log, null, 1));
  await page.waitForFunction(() => { const s = window.__shredder.stageScene; return s.drummerModel && s.bassistModel; }, null, { timeout: 120000 });
  await page.evaluate(PAGE_LIB);
  if (part === 'A') {
    // Launch screen: bounds as built, then the previews (character and guitar) from several orbit angles
    await page.waitForTimeout(500);
    await R.freeze(page);
    log.launchBounds = await page.evaluate(() => window.__g3.measure());
    log.launch = fold(await page.evaluate(() => { const s = window.__shredder.stageScene; const rows = []; for (const yaw of [0.08, 1.2, 2.6, 3.6, 4.9, -0.9]) for (const pitch of [-0.24, 0.38]) { s.previewYaw = yaw; s.previewPitch = pitch; rows.push(...window.__g3.still(1, 0.3).map((r) => ({ ...r, yaw, pitch, mode: s.previewMode }))); } return rows; }));
    await page.evaluate(() => { const s = window.__shredder.stageScene; s.renderFrame && (s.animFrameId = requestAnimationFrame(s.renderFrame)); s.__frozen = false; });
    flush();
    await R.L.enterStage(page, { char: 'maya', guitar: 'strat', cam: 0, settleMs: 300 });
    await R.freeze(page);
    log.afterCharSwitch = await page.evaluate(() => window.__g3.measure());
    log.animHall = await page.evaluate(() => [window.__g3.animate(5, 0.3), window.__g3.animate(4, 1)]);
    flush();
    log.tpsHall = fold(await page.evaluate(([P, Y, PI]) => window.__g3.sweep(P, Y, PI, 6), [POSITIONS, YAWS12, PITCHES]));
    flush();
    for (const venue of ['club', 'festival', 'hall']) {
      await R.setVenue(page, venue);
      await R.freeze(page);
      log[`bounds_${venue}`] = await page.evaluate(() => { window.__shredder.stageScene.update(0.1); return window.__g3.measure(); });
      log[`anim_${venue}`] = await page.evaluate(() => window.__g3.animate(2, 1));
      log[`tps_${venue}`] = fold(await page.evaluate(([P, Y, PI]) => window.__g3.sweep(P, Y, PI, 3), [[[0, 1.85], [-3.7, -1.1], [8, -2.4]], YAWS8, [0]]));
      flush();
    }
  } else if (part === 'C') {
    await page.waitForTimeout(500);
    await R.freeze(page);
    log.hasPost = await page.evaluate(() => !!window.__shredder.stageScene.engine.post);
    log.launch = fold(await page.evaluate(() => { const s = window.__shredder.stageScene; const rows = []; for (const yaw of [0.08, 1.2, 2.6, 3.6, 4.9, -0.9]) for (const pitch of [-0.24, 0.38]) { s.previewYaw = yaw; s.previewPitch = pitch; rows.push(...window.__g3.still(1, 0.3).map((r) => ({ ...r, yaw, pitch, mode: s.previewMode }))); } return rows; }));
    await page.evaluate(() => { const s = window.__shredder.stageScene; s.renderFrame && (s.animFrameId = requestAnimationFrame(s.renderFrame)); s.__frozen = false; });
    flush();
    await R.L.enterStage(page, { char: 'maya', guitar: 'strat', cam: 0, settleMs: 300 });
    await R.freeze(page);
    log.tpsHall = fold(await page.evaluate(([P, Y, PI]) => window.__g3.sweep(P, Y, PI, 6), [POSITIONS, YAWS12, PITCHES]));
    flush();
    for (const venue of ['club', 'festival']) {
      await R.setVenue(page, venue);
      await R.freeze(page);
      log[`tps_${venue}`] = fold(await page.evaluate(([P, Y, PI]) => window.__g3.sweep(P, Y, PI, 3), [[[0, 1.85], [-3.7, -1.1], [8, -2.4]], YAWS8, [0]]));
      flush();
    }
  } else {
    await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 1, settleMs: 300 });
    await R.freeze(page);
    log.povHall = fold(await page.evaluate(([P, Y, PI]) => window.__g3.sweep(P, Y, PI, 6), [POSITIONS, YAWS12, PITCHES]));
    flush();
    // Walking and sprinting past the bassist and along the back edge, with a rock jump on the way, in both play views
    for (const cam of [1, 0]) {
      await R.clickCam(page, cam);
      log[`walk_cam${cam}`] = fold(await page.evaluate(() => { const g = window.__g3; const rows = []; g.place(-1, -0.6, -1.9, 0); rows.push(...g.walk(0, 1, 30, false, 8)); g.place(-7.5, -2.2, 1.57, 0.2); rows.push(...g.walk(0, 1, 30, true, 12)); g.place(0, 4.4, 3.14, -0.3); rows.push(...g.walk(0, 1, 25, true, 5)); return rows; }));
      flush();
    }
    // Front and Arena cameras from three places of the lead
    for (const cam of [2, 3]) {
      await R.clickCam(page, cam);
      log[`cam${cam}`] = fold(await page.evaluate(() => { const g = window.__g3; const s = window.__shredder.stageScene; const rows = []; for (const [x, z] of [[0, 1.85], [-8, -2.4], [8, 4.6], [-4.6, -1.6]]) { s.playerX = x; s.playerZ = z; for (let i = 0; i < 6; i++) s.update(0.3); rows.push(...g.still(2, 0.4).map((r) => ({ ...r, x, z }))); } return rows; }));
      flush();
    }
    // The lower tiers: same checks, fewer configs (the tier changes the shadow maps, not the culling code)
    for (const tier of ['reduced', 'minimal']) {
      for (const cam of [0, 1]) {
        await R.clickCam(page, cam);
        log[`${tier}_cam${cam}`] = fold(await page.evaluate(([tier, P, Y]) => { const s = window.__shredder.stageScene; s.engine.setQualityTier(tier); s.update(0.05); const rows = window.__g3.sweep(P, Y, [0, 0.55], 3); rows.tier = s.engine.qualityTier; return rows; }, [tier, [[0, 1.85], [-3.7, -1.1], [-5.6, -2.4], [8, -2.4]], YAWS8]));
        flush();
      }
    }
    log.tierAtEnd = await page.evaluate(() => window.__shredder.stageScene.engine.qualityTier);
    // Positive control: with the bassist's sphere moved 100 m up he is culled while in view; the compare must then see him go
    await R.clickCam(page, 0);
    log.control = await page.evaluate(() => { const s = window.__shredder.stageScene; const g = window.__g3; s.engine.setQualityTier('full'); s.update(0.05); g.place(0, 1.85, -2.214, 0); const before = g.pixelCmp(true); const moved = []; s.bassistModel.traverse((o) => { if (o.isSkinnedMesh) { moved.push([o, o.boundingSphere.center.y]); o.boundingSphere.center.y += 100 / o.matrixWorld.getMaxScaleOnAxis(); } }); const broken = g.pixelCmp(false); const vis = g.visCheck(); for (const [o, y] of moved) o.boundingSphere.center.y = y; const after = g.pixelCmp(false); return { before, broken, vis, after }; });
  }
  log.timing = await page.evaluate(() => window.__g3.timing());
  log.errors = errors; log.totalMs = Date.now() - t0;
  flush();
  console.log(JSON.stringify(log).slice(0, 400));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
