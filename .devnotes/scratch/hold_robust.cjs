const { boot } = require('./hold_lib.cjs');
(async () => {
  const { browser, page, errs } = await boot();
  await page.click('[data-char="alex"]'); await page.click('#btnEnterStage').catch(() => {}); await page.waitForTimeout(1500);
  const res = await page.evaluate(async () => {
    const { stageScene: s, THREE } = window.__shredder; const G = s.guitarist; const out = {};
    const IK = await import('/src/engine/HumanIK.ts'); const HP = await import('/src/game/GuitarHoldPose.ts');
    const B = (n) => G.model.getObjectByName(n);
    const finite = () => { let ok = true; G.model.traverse(o => { if (o.isBone && !(Number.isFinite(o.quaternion.x + o.quaternion.y + o.quaternion.z + o.quaternion.w + o.position.x))) ok = false; }); return ok; };
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const up = B('LeftArm'), fo = B('LeftForeArm'), ha = B('LeftHand');
    const sh = up.getWorldPosition(V(0,0,0));
    const hipsOf = () => B('Hips').getWorldPosition(V(0,0,0));
    const cases = { far: sh.clone().add(V(5, 3, 2)), zero: sh.clone(), near: sh.clone().add(V(0.01, 0, 0)), nan: V(NaN, 0, 0), inf: V(Infinity, 0, 0), ninf: V(0, -Infinity, 0) };
    for (const k in cases) { IK.solveTwoBoneArmIK(up, fo, ha, cases[k], V(0, -1, 0)); out['ik_' + k] = [finite(), +ha.getWorldPosition(V(0,0,0)).distanceTo(sh).toFixed(3)]; }
    // pole parallel to limb
    IK.solveTwoBoneArmIK(up, fo, ha, sh.clone().add(V(0.3, 0, 0)), V(1, 0, 0)); out.ik_parallelPole = finite(); IK.solveTwoBoneArmIK(up, fo, ha, sh.clone().add(V(0.3, 0, 0)), V(NaN, 0, 0)); out.ik_nanPole = finite(); IK.solveTwoBoneArmIK(up, fo, ha, sh.clone().add(V(0.3, 0, 0)), V(0, 0, 0)); out.ik_zeroPole = finite();
    // reach continuity: sweep target distance through max reach, record hand distance
    const sweep = []; for (let d = 0.40; d <= 0.70; d += 0.02) { IK.solveTwoBoneArmIK(up, fo, ha, sh.clone().add(V(d * 0.6, -d * 0.5, d * 0.62)), V(0, -1, -0.3)); sweep.push(+ha.getWorldPosition(V(0,0,0)).distanceTo(sh).toFixed(3)); }
    out.reachSweep = sweep;
    // whole-rig poses with the guitar out of reach / degenerate
    const far = new THREE.Matrix4().makeTranslation(3, 5, 2), spec = G.guitarSpec;
    const L = IK.createArmRig(G.model, 'Left'), R = IK.createArmRig(G.model, 'Right');
    HP.poseFrettingArm(L, far, spec, 0.2, 0, V(0, -1, 0)); HP.posePickingArm(R, far, spec, 0, V(-1, 0, 0), G.pickMesh); out.farGuitar = finite();
    G.update(0.016, 0, false, 0, 0); out.afterUpdate = finite();
    // timings
    let t0 = performance.now(); for (let i = 0; i < 200; i++) G.update(0.016, 0, false, 0, 0); out.updateMs = +((performance.now() - t0) / 200).toFixed(3);
    t0 = performance.now(); for (let i = 0; i < 5; i++) { IK.createArmRig(G.model, 'Left'); IK.createArmRig(G.model, 'Right'); } out.createBothArmRigsMs = +((performance.now() - t0) / 5).toFixed(2);
    // frame-to-frame continuity while strumming + sliding + walking: max wrist / elbow jump per 16 ms frame
    const pos = (n) => B(n).getWorldPosition(V(0,0,0)).sub(hipsOf());
    let maxJump = 0, prev = null, when = 0; G.triggerStrum('down', 0.9, 2);
    for (let i = 0; i < 240; i++) { if (i === 60) G.triggerStrum('up', 0.1, 4); if (i === 120) G.triggerRockJump(); G.update(0.016, i > 150 ? 0.8 : 0, false, 0, 0); const cur = ['LeftForeArm', 'LeftHand', 'RightForeArm', 'RightHand'].map(pos); if (prev) cur.forEach((c, j) => { const dd = c.distanceTo(prev[j]); if (dd > maxJump) { maxJump = dd; when = i * 10 + j; } }); prev = cur; }
    out.maxJointJumpPerFrame = +maxJump.toFixed(4); out.when = when; out.finiteEnd = finite();
    return out;
  });
  console.log(JSON.stringify(res, null, 1)); if (errs.length) console.log('ERRORS', errs.join('\n'));
  await browser.close();
})();
