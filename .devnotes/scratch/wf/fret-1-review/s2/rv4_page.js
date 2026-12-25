// Chord-change dynamics, measured per frame on the skinned mesh (load after rv_page.js, rv3_page.js).
(function () {
  const RV = window.RV, X = window.X;
  /** Light per-frame state of the fretting hand of a context, in guitar space. */
  X.frameState = function (kind) {
    const ctx = RV.ctx(kind); const H = RV.pose(ctx); const S = H.samples, P = H.pos; const FG = RV.FG, spec = ctx.spec; const F = RV.field(ctx);
    const courses = FG.courseCount(spec); const st = { low: [], tip: [], through: [], pen: { finger: 0, thumb: 0, palm: 0 }, prog: ctx.fh.changeProgress };
    for (let d = 0; d < 4; d++) {
      let low = Infinity; let through = 0; let throughC = -1;
      for (const i of S.dig[d]) {
        const x = S.x[i], y = S.y[i], z = S.z[i];
        if (x > spec.nutX || x < spec.fretboardEndX) continue; const hw = FG.neckHalfWidth(spec, x); if (Math.abs(y - spec.neckCenterY) > hw) continue;
        if (z < FG.fretboardZ(spec, x, y) - 0.001) continue;
        const sp = (FG.courseY(spec, 0, x) - FG.courseY(spec, courses - 1, x)) / (courses - 1); let c = Math.round((FG.courseY(spec, 0, x) - y) / sp); c = Math.max(0, Math.min(courses - 1, c));
        const top = FG.openStringTopZ(spec, c, x); const cl = z - top; if (cl < low) low = cl;
        if (Math.abs(y - FG.courseY(spec, c, x)) <= spec.stringRadii[c] && -cl > through) { through = -cl; throughC = c; }
      }
      st.low.push(Number.isFinite(low) ? low : null); st.through.push([through, throughC]);
      let tx = 0, ty = 0, tz = 0, n = 0; for (const i of S.dist[d]) { tx += S.x[i]; ty += S.y[i]; tz += S.z[i]; n++; } st.tip.push([tx / n, ty / n, tz / n]);
    }
    { let tx = 0, ty = 0, tz = 0, n = 0; for (const i of S.dist[4]) { tx += S.x[i]; ty += S.y[i]; tz += S.z[i]; n++; } st.tip.push([tx / n, ty / n, tz / n]); }
    for (let v = 0; v < H.count; v++) { const dep = F.depth(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); if (dep <= 0) continue; const part = H.part[v]; const g = part === 16 ? null : part === 15 ? 'palm' : part >= 12 ? 'thumb' : 'finger'; if (g && dep > st.pen[g]) st.pen[g] = dep; }
    const W = H.bones.LeftHand.getWorldPosition(new RV.THREE.Vector3()).applyMatrix4(ctx.mount.matrixWorld.clone().invert());
    st.wrist = [W.x, W.y, W.z]; st.wristErr = ctx.fh.current.wrist.distanceTo(W);
    st.angles = Array.from(ctx.fh.current.angles); st.q = ctx.fh.current.rotation.toArray();
    return st;
  };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  /** Plays chord `to` while `from` is held and settled; returns what happens on the way, frame by frame. */
  X.change = function (kind, from, to, dt, opt) {
    opt = opt || {}; dt = dt || 1 / 60; const ctx = RV.ctx(kind);
    RV.s.triggerGuitarHit('down', from); X.steps(40, 1 / 60);
    const a = X.frameState(kind);
    RV.s.triggerGuitarHit('down', to); const hitMs = X.step(dt);
    const frames = [X.frameState(kind)]; let n = 1;
    while (ctx.fh.changeProgress < 1 && n < 400) { X.step(dt); frames.push(X.frameState(kind)); n++; }
    X.steps(3, dt); const b = X.frameState(kind);
    const out = { frames: n, seconds: +(n * dt).toFixed(4), changeSeconds: ctx.fh.changeSeconds, hitMs: +hitMs.toFixed(2), handDrop: ctx.fh.handDrop, detours: Array.from(ctx.fh.detours) };
    // travel and lift per digit
    out.fingers = [];
    for (let d = 0; d < 4; d++) {
      const travel = dist(a.tip[d], b.tip[d]); const moving = travel > 0.004;
      let lift = -Infinity, minMid = Infinity, through = 0, throughC = -1, maxStep = 0; let prev = a.tip[d];
      for (const f of frames) { if (f.low[d] != null) { lift = Math.max(lift, f.low[d]); if (f.prog > 0.2 && f.prog < 0.8) minMid = Math.min(minMid, f.low[d]); } if (f.prog > 0.1 && f.prog < 0.9 && f.through[d][0] > through) { through = f.through[d][0]; throughC = f.through[d][1]; } maxStep = Math.max(maxStep, dist(prev, f.tip[d])); prev = f.tip[d]; }
      out.fingers.push({ d, moving, travel, lowA: a.low[d], lowB: b.low[d], lift: Number.isFinite(lift) ? lift : null, minMid: Number.isFinite(minMid) ? minMid : null, through, throughC, maxStep });
    }
    // penetration during the change beyond what the two end poses have
    const base = { finger: Math.max(a.pen.finger, b.pen.finger), thumb: Math.max(a.pen.thumb, b.pen.thumb), palm: Math.max(a.pen.palm, b.pen.palm) };
    out.pen = { finger: 0, thumb: 0, palm: 0 }; out.penEnds = base;
    for (const f of frames) for (const g of ['finger', 'thumb', 'palm']) out.pen[g] = Math.max(out.pen[g], f.pen[g]);
    // continuity: largest joint-angle step per frame (deg), first-frame step, last-frame step, wrist travel
    let maxAng = 0; let prevA = a.angles; for (const f of frames) { for (let o = 0; o < 20; o++) maxAng = Math.max(maxAng, Math.abs(f.angles[o] - prevA[o])); prevA = f.angles; }
    out.maxAngleStepDeg = +(maxAng * 180 / Math.PI).toFixed(1);
    let endJump = 0; for (let o = 0; o < 20; o++) endJump = Math.max(endJump, Math.abs(b.angles[o] - frames[frames.length - 1].angles[o])); out.endJumpDeg = +(endJump * 180 / Math.PI).toFixed(2);
    out.wristTravel = dist(a.wrist, b.wrist); out.wristErrMax = Math.max(...frames.map((f) => f.wristErr));
    out.firstStepMm = Math.max(...[0, 1, 2, 3].map((d) => dist(a.tip[d], frames[0].tip[d]))) * 1000;
    if (opt.trace) out.trace = frames.map((f) => ({ prog: +f.prog.toFixed(3), low: f.low.map((v) => v == null ? null : +(v * 1000).toFixed(1)), pen: f.pen }));
    return out;
  };
})();
