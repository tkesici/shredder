// Skin measurements of the left-hand digits in the bind pose: per phalanx vertex count and extents in the bone frame.
const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181);
  const info = await page.evaluate(() => {
    const H = window.H; const T = H.THREE; const out = {}; const f = (x) => +(x * 1000).toFixed(1);
    for (const id of ['alex', 'devon', 'chloe', 'maya']) {
      const tpl = H.assets.getCharacterSync(id).template; tpl.updateMatrixWorld(true);
      const arm = H.IK.createArmRig(tpl, 'Left'); const o = { digits: {} };
      const handQ = arm.hand.getWorldQuaternion(new T.Quaternion());
      const palmW = arm.handPalmAxis.clone().applyQuaternion(handQ).normalize();
      const fingerW = arm.handFingerAxis.clone().applyQuaternion(handQ).normalize();
      const thumbSideW = arm.handThumbSideAxis.clone().applyQuaternion(handQ).normalize();
      o.scale = new T.Vector3().setFromMatrixColumn(arm.hand.matrixWorld, 0).length();
      // gather skinned verts by dominant bone
      const byBone = new Map(); const v = new T.Vector3();
      tpl.traverse((m) => { if (!m.isSkinnedMesh || !m.visible) return; const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; const pos = m.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) { let best = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } } const bone = m.skeleton.bones[best]; if (!/^LeftHand/.test(bone.name)) continue; m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld); let arr = byBone.get(bone.name); if (!arr) byBone.set(bone.name, arr = []); arr.push([v.x, v.y, v.z, bw, m.name]); } });
      o.handVerts = (byBone.get('LeftHand') || []).length;
      const chains = { Index: arm.fingers[0], Middle: arm.fingers[1], Ring: arm.fingers[2], Pinky: arm.fingers[3], Thumb: arm.thumb };
      for (const [name, ch] of Object.entries(chains)) {
        const d = [];
        for (let j = 0; j < 3; j++) {
          const bone = ch.joints[j]; const p0 = bone.getWorldPosition(new T.Vector3()); const q = bone.getWorldQuaternion(new T.Quaternion());
          const a = ch.axes[j].clone().applyQuaternion(q).normalize(); const L = ch.lengths[j] * o.scale;
          let pw = palmW.clone(); if (name === 'Thumb') { // thumb pad faces roughly toward the fingers side: use direction perpendicular to a closest to palm
          }
          pw.addScaledVector(a, -pw.dot(a)).normalize(); const hx = new T.Vector3().crossVectors(a, pw);
          const verts = byBone.get(bone.name) || []; let sMin = 1e9, sMax = -1e9, tMin = 1e9, tMax = -1e9, wMin = 1e9, wMax = -1e9; const radial = []; let padT = -1e9, padS = 0; const loWeights = verts.filter((x) => x[3] < 0.8).length;
          for (const [x, y, z] of verts) { const r = new T.Vector3(x, y, z).sub(p0); const s = r.dot(a), t = r.dot(pw), w = r.dot(hx); sMin = Math.min(sMin, s); sMax = Math.max(sMax, s); tMin = Math.min(tMin, t); tMax = Math.max(tMax, t); wMin = Math.min(wMin, w); wMax = Math.max(wMax, w); if (s > 0.15 * L && s < 0.85 * L) radial.push(Math.hypot(t, w)); if (s > 0.3 * L && t > padT) { padT = t; padS = s; } }
          radial.sort((p, q2) => p - q2);
          d.push({ bone: bone.name, n: verts.length, lowW: loWeights, L: f(L), s: [f(sMin), f(sMax)], palm: f(tMax), dorsal: f(-tMin), side: [f(wMin), f(wMax)], rMed: radial.length ? f(radial[Math.floor(radial.length / 2)]) : null, rMax: radial.length ? f(radial[radial.length - 1]) : null, padAt: [f(padS), f(padT)] });
        }
        // bind-pose bend angles between consecutive bones (deg) and angle of proximal to hand finger axis
        const dirs = ch.joints.map((b, j) => ch.axes[j].clone().applyQuaternion(b.getWorldQuaternion(new T.Quaternion())).normalize());
        const ang = (u, w2) => +(Math.acos(Math.max(-1, Math.min(1, u.dot(w2)))) * 180 / Math.PI).toFixed(1);
        const knuckle = ch.joints[0].getWorldPosition(new T.Vector3()).sub(arm.hand.getWorldPosition(new T.Vector3()));
        o.digits[name] = { phal: d, bend: [ang(fingerW, dirs[0]), ang(dirs[0], dirs[1]), ang(dirs[1], dirs[2])], proxDir: [+(dirs[0].dot(fingerW)).toFixed(3), +(dirs[0].dot(palmW)).toFixed(3), +(dirs[0].dot(thumbSideW)).toFixed(3)], knuckle: [f(knuckle.dot(fingerW)), f(knuckle.dot(palmW)), f(knuckle.dot(thumbSideW))] };
      }
      // palm: hand-bone-dominant verts in hand frame (finger, palm, thumbSide)
      const hp = arm.hand.getWorldPosition(new T.Vector3()); let pmin = [1e9, 1e9, 1e9], pmax = [-1e9, -1e9, -1e9];
      for (const [x, y, z] of (byBone.get('LeftHand') || [])) { const r = new T.Vector3(x, y, z).sub(hp); const c3 = [r.dot(fingerW), r.dot(palmW), r.dot(thumbSideW)]; for (let k = 0; k < 3; k++) { pmin[k] = Math.min(pmin[k], c3[k]); pmax[k] = Math.max(pmax[k], c3[k]); } }
      o.palmBox = { finger: [f(pmin[0]), f(pmax[0])], palm: [f(pmin[1]), f(pmax[1])], thumbSide: [f(pmin[2]), f(pmax[2])] };
      const sh = arm.upper.getWorldPosition(new T.Vector3()), el = arm.fore.getWorldPosition(new T.Vector3());
      o.arm = { upper: f(sh.distanceTo(el)), fore: f(el.distanceTo(hp)), foreR: [f(arm.foreRadiusElbow), f(arm.foreRadiusWrist)] };
      out[id] = o;
    }
    return out;
  });
  for (const [id, o] of Object.entries(info)) {
    console.log('=====', id, 'scale', o.scale, 'handBoneVerts', o.handVerts, 'palmBox', JSON.stringify(o.palmBox), 'arm', JSON.stringify(o.arm));
    for (const [name, dg] of Object.entries(o.digits)) { console.log(' ', name, 'bind bend(deg) hand>prox, prox>mid, mid>dist', JSON.stringify(dg.bend), 'proxDir(f,p,t)', JSON.stringify(dg.proxDir), 'knuckle(f,p,t)', JSON.stringify(dg.knuckle));
      for (const p of dg.phal) console.log('     ', p.bone.padEnd(18), 'n', String(p.n).padStart(3), 'lowW', p.lowW, 'L', p.L, 's', JSON.stringify(p.s), 'palm', p.palm, 'dorsal', p.dorsal, 'side', JSON.stringify(p.side), 'rMed', p.rMed, 'rMax', p.rMax, 'padAt(s,t)', JSON.stringify(p.padAt)); }
  }
  if (errors.length) console.log(errors);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
