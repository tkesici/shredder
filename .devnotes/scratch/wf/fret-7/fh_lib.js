// Browser-side helpers for posing and measuring the lead guitarist's fretting hand (window.M).
(() => {
  let ctxPatch = () => {};
  const M = (window.M = {}); const H = window.H; const T = H.THREE; const FG = H.FG;
  const STAGE_Y = 1.25; const DT = 1 / 60;
  M.DIGITS = ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'];

  /** Builds a lead guitarist (scene graph only) holding `guitarId`. */
  M.make = (charId, guitarId) => {
    const assets = Object.assign({}, H.assets, { initialGuitar: H.assets.allGuitars.get(guitarId), initialCharacter: H.assets.getCharacterSync(charId) });
    const gc = new H.GC.GuitaristCharacter(assets);
    // The game spreads a search over frames (a budget of real time); measuring tools step frames faster than time passes and want every search finished in the frame that asks for it.
    const patchHand = () => { const fh = gc.hold && gc.hold.frettingHand; if (fh && fh.searchFor && !fh.__impatient) { const orig = fh.searchFor; fh.searchFor = function (st, f, r) { return orig.call(this, st, f, r, false); }; fh.solve = function (st, f, r) { this.searching = null; return orig.call(this, st, f, r, false); }; fh.__impatient = true; } };
    patchHand(); ctxPatch = patchHand;
    gc.root.position.set(0, STAGE_Y, 0); gc.root.updateMatrixWorld(true);
    const ctx = { gc, charId, guitarId, spec: assets.initialGuitar.spec, guitarAsset: assets.initialGuitar, time: 0 };
    M.step(ctx, 4);
    M.prepare(ctx);
    return ctx;
  };
  M.setGuitar = (ctx, guitarId) => { const g = H.assets.allGuitars.get(guitarId); ctx.gc.setGuitar(g); ctx.guitarId = guitarId; ctx.spec = g.spec; ctx.guitarAsset = g; ctx.caster = null; M.step(ctx, 2); };
  M.step = (ctx, frames, speed = 0, sprint = false, dt = DT) => { for (let i = 0; i < frames; i++) { ctx.gc.update(dt, speed, sprint, 0, 0.3); ctx.time += dt; } };
  /** Strums a shape and lets the change finish. */
  M.play = (ctx, frets, frames = 14) => { ctx.frets = frets; ctx.gc.triggerStrum('down', frets); M.step(ctx, frames); };
  M.fh = (ctx) => ctx.gc.hold.frettingHand;
  M.fingering = (ctx) => ctx.gc.holdState.fingering;
  /** The stance the lead's hand is posed in (the only one measured so far, or the one named by ctx.wear). */
  M.stance = (ctx) => { const worn = ctx.gc.hold.stances.get(ctx.spec); if (!worn) return null; if (ctx.wear && worn.get(ctx.wear)) return worn.get(ctx.wear); return [...worn.values()][0]; };
  M.memory = (ctx) => M.fh(ctx).memories.get(M.stance(ctx));
  /** What the hand shows for a fingering: { placement, shown (fingering or null = idle), fellBack }. */
  M.shown = (ctx, fingering) => { const mem = M.memory(ctx); let f = fingering; let hops = 0; for (;;) { if (!f || !f.placements.length) return { placement: mem.idle.get(3), shown: null, fellBack: hops > 0 }; const k = mem.held.get(f); if (k === undefined) return { placement: undefined, shown: f, fellBack: hops > 0 }; if (k && k.wrist) return { placement: k, shown: f, fellBack: hops > 0 }; f = k; hops++; } };

  /** Collects, once per character, the left-hand skin: vertex lists per bone slot and the triangles of the hand. */
  M.prepare = (ctx) => {
    const model = ctx.gc.model; const fh = M.fh(ctx); const arm = fh.arm; const hand = fh.hand;
    const chains = [...arm.fingers, arm.thumb]; const slotOf = new Map(); chains.forEach((c, d) => c.joints.forEach((j, k) => slotOf.set(j, d * 3 + k))); slotOf.set(arm.hand, 15);
    const meshes = [];
    model.traverse((m) => {
      if (!m.isSkinnedMesh || !m.visible || !m.skeleton.bones.includes(arm.hand)) return;
      const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; const n = si.count; const slot = new Int8Array(n).fill(-1); const boneSlot = m.skeleton.bones.map((b) => (slotOf.has(b) ? slotOf.get(b) : -1));
      let any = 0;
      for (let i = 0; i < n; i++) { let best = -1, bw = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } } slot[i] = best >= 0 ? boneSlot[best] : -1; if (slot[i] >= 0) any++; }
      if (!any) return;
      const idx = m.geometry.index; const tris = [];
      for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2); if (slot[a] >= 0 && slot[b] >= 0 && slot[c] >= 0) tris.push(a, b, c); }
      const used = new Int32Array(n).fill(-1); const verts = []; for (const v of tris) if (used[v] < 0) { used[v] = verts.length; verts.push(v); }
      for (let i = 0; i < n; i++) if (slot[i] >= 0 && used[i] < 0) { used[i] = verts.length; verts.push(i); }
      meshes.push({ mesh: m, verts: Int32Array.from(verts), slots: Int8Array.from(verts.map((v) => slot[v])), tris: Int32Array.from(tris.map((v) => used[v])), pos: new Float64Array(verts.length * 3) });
    });
    ctx.skin = meshes; ctx.arm = arm; ctx.handModel = hand;
  };

  /** Recomputes skinned positions of the hand skin in guitar space. */
  M.skin = (ctx) => {
    const gc = ctx.gc; gc.root.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(gc.guitarMount.matrixWorld).invert(); const v = new T.Vector3(); const m4 = new T.Matrix4();
    for (const s of ctx.skin) { s.mesh.skeleton.update(); m4.multiplyMatrices(inv, s.mesh.matrixWorld); for (let i = 0; i < s.verts.length; i++) { s.mesh.getVertexPosition(s.verts[i], v).applyMatrix4(m4); s.pos[i * 3] = v.x; s.pos[i * 3 + 1] = v.y; s.pos[i * 3 + 2] = v.z; } }
    ctx.inv = inv;
  };
  /** Lowest skin crossing above zMin of the vertical line through (x, y), optionally restricted to bone slots in `mask` (bit per slot). */
  M.skinBottom = (ctx, x, y, mask = 0xffff, zMin = -Infinity) => {
    let low = Infinity;
    for (const s of ctx.skin) { const p = s.pos, t = s.tris, sl = s.slots;
      for (let i = 0; i < t.length; i += 3) { const a = t[i], b = t[i + 1], c = t[i + 2]; if (!((mask >> sl[a]) & 1) && !((mask >> sl[b]) & 1) && !((mask >> sl[c]) & 1)) continue;
        const ax = p[a * 3], ay = p[a * 3 + 1], bx = p[b * 3], by = p[b * 3 + 1], cx = p[c * 3], cy = p[c * 3 + 1];
        if ((x < ax && x < bx && x < cx) || (x > ax && x > bx && x > cx) || (y < ay && y < by && y < cy) || (y > ay && y > by && y > cy)) continue;
        const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-16) continue;
        const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, w = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d; if (u < 0 || w < 0 || u + w > 1) continue;
        const z = u * p[a * 3 + 2] + w * p[b * 3 + 2] + (1 - u - w) * p[c * 3 + 2]; if (z < low && z > zMin) low = z; } }
    return low;
  };
  /** Pad contact of a digit: centroid of the distal phalanx surface within `band` of its extreme along dir (guitar space). */
  M.padContact = (ctx, digit, dir = [0, 0, -1], band = 0.0005) => {
    const slot = digit * 3 + 2; let best = -Infinity; const pts = [];
    for (const s of ctx.skin) { const p = s.pos, t = s.tris, sl = s.slots;
      for (let i = 0; i < t.length; i += 3) { const a = t[i], b = t[i + 1], c = t[i + 2]; if (sl[a] !== slot || sl[b] !== slot || sl[c] !== slot) continue;
        const N = 6; for (let u = 0; u <= N; u++) for (let w = 0; w <= N - u; w++) { const fa = u / N, fb = w / N, fc = 1 - fa - fb; const x = fa * p[a * 3] + fb * p[b * 3] + fc * p[c * 3], y = fa * p[a * 3 + 1] + fb * p[b * 3 + 1] + fc * p[c * 3 + 1], z = fa * p[a * 3 + 2] + fb * p[b * 3 + 2] + fc * p[c * 3 + 2]; const h = x * dir[0] + y * dir[1] + z * dir[2]; pts.push(x, y, z, h); if (h > best) best = h; } } }
    let sx = 0, sy = 0, sz = 0, n = 0; for (let i = 0; i < pts.length; i += 4) if (pts[i + 3] > best - band) { sx += pts[i]; sy += pts[i + 1]; sz += pts[i + 2]; n++; }
    return n ? [sx / n, sy / n, sz / n] : null;
  };
  /** Digit joint positions in guitar space: [j1, j2, j3, tipCentre] per digit, plus angles from the bones. */
  M.digits = (ctx) => {
    const arm = ctx.arm, hand = ctx.handModel; const out = []; const hq = arm.hand.getWorldQuaternion(new T.Quaternion()); const hinv = hq.clone().invert(); const gq = new T.Quaternion().setFromRotationMatrix(ctx.inv);
    const models = [...hand.fingers, hand.thumb];
    models.forEach((dm, d) => {
      const dirsHand = dm.chain.joints.map((j, k) => dm.chain.axes[k].clone().applyQuaternion(j.getWorldQuaternion(new T.Quaternion()).premultiply(hinv)));
      // with the first joint flexed to a right angle the sideways swing is undefined: call it none
      const spread = Math.hypot(dirsHand[0].dot(dm.side), dirsHand[0].dot(dm.forward)) < 0.2 ? 0 : Math.atan2(dirsHand[0].dot(dm.side), dirsHand[0].dot(dm.forward));
      const fwd = dm.forward.clone().multiplyScalar(Math.cos(spread)).addScaledVector(dm.side, Math.sin(spread));
      const inc = dirsHand.map((v) => Math.atan2(v.dot(dm.palmward), v.dot(fwd)));
      const pts = dm.chain.joints.map((j) => j.getWorldPosition(new T.Vector3()).applyMatrix4(ctx.inv));
      // tip sphere centre from the last bone frame
      const lastQ = dm.chain.joints[2].getWorldQuaternion(new T.Quaternion()); const along = dm.chain.axes[2].clone().applyQuaternion(lastQ); const hinge = new T.Vector3().crossVectors(fwd, dm.palmward).applyQuaternion(hq); const across = new T.Vector3().crossVectors(hinge, along);
      const unit = M.fh(ctx).unit || 1; const tipW = dm.chain.joints[2].getWorldPosition(new T.Vector3()).addScaledVector(along, dm.tipCentre.x).addScaledVector(across, dm.tipCentre.y).addScaledVector(hinge, dm.tipCentre.z);
      pts.push(tipW.applyMatrix4(ctx.inv));
      out.push({ pts, angles: [spread, inc[0], inc[1] - inc[0], inc[2] - inc[1]], radii: dm.radii, tipRadius: dm.tipRadius, dirG: along.clone().applyQuaternion(gq) });
    });
    return out;
  };
  M.wrist = (ctx) => {
    const arm = ctx.arm; const fq = arm.fore.getWorldQuaternion(new T.Quaternion()); const hq = arm.hand.getWorldQuaternion(new T.Quaternion());
    const u = arm.foreAxis.clone().applyQuaternion(fq).applyQuaternion(hq.clone().invert());
    const a = u.dot(arm.handFingerAxis), p = u.dot(arm.handPalmAxis), t = u.dot(arm.handThumbSideAxis);
    const reach = arm.hand.getWorldPosition(new T.Vector3()).distanceTo(arm.upper.getWorldPosition(new T.Vector3()));
    const full = arm.upper.getWorldPosition(new T.Vector3()).distanceTo(arm.fore.getWorldPosition(new T.Vector3())) + arm.fore.getWorldPosition(new T.Vector3()).distanceTo(arm.hand.getWorldPosition(new T.Vector3()));
    return { flex: Math.atan2(-p, a), deviation: Math.atan2(-t, Math.hypot(a, p)), reachShare: reach / full };
  };
  M.deg = (r) => +(r * 180 / Math.PI).toFixed(1); M.mm = (v) => +(v * 1000).toFixed(2);
})();
