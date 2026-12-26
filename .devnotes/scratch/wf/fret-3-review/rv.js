// Page-side review helpers (independent of the author's tools).
window.RV = (() => {
  const H = () => window.__shredder;
  const T = () => H().THREE;
  const api = {};
  api.freeze = () => { const s = H().stageScene; s.running = false; cancelAnimationFrame(s.animFrameId); };
  api.step = (n, dt = 1 / 60) => { const s = H().stageScene; for (let i = 0; i < n; i++) s.update(dt); };
  api.grab = (q = 0.86) => { const s = H().stageScene; s.cullCrowd(); s.engine.render(s.camera, performance.now()); return s.engine.renderer.domElement.toDataURL('image/jpeg', q); };
  // Same eye, narrower lens aimed at a world point: what a sharper screen would show of that spot.
  api.zoom = (target, fov = 26, q = 0.88) => {
    const s = H().stageScene, THREE = T(); const r = s.engine.renderer;
    const cam = new THREE.PerspectiveCamera(fov, r.domElement.width / r.domElement.height, s.camera.near, s.camera.far);
    cam.position.copy(s.camera.position); cam.up.set(0, 1, 0); cam.lookAt(new THREE.Vector3(...target)); cam.updateMatrixWorld(true);
    s.engine.render(cam, performance.now()); return r.domElement.toDataURL('image/jpeg', q);
  };
  api.free = (pos, target, fov = 30, q = 0.88) => {
    const s = H().stageScene, THREE = T(); const r = s.engine.renderer;
    const cam = new THREE.PerspectiveCamera(fov, r.domElement.width / r.domElement.height, 0.02, 80);
    cam.position.set(...pos); cam.lookAt(new THREE.Vector3(...target)); cam.updateMatrixWorld(true);
    s.engine.render(cam, performance.now()); return r.domElement.toDataURL('image/jpeg', q);
  };
  api.bone = (name) => { let b = null; H().stageScene.guitarist.model.traverse((o) => { if (o.name === name && !b) b = o; }); return b; };
  api.wpos = (name) => { const b = api.bone(name); return b ? b.getWorldPosition(new (T().Vector3)()).toArray() : null; };

  // --- guitar space geometry, written from the spec's documented fields ---
  const lerp = (a, b, t) => a + (b - a) * t;
  const G = {
    courses: (sp) => (sp.stringCount > 6 ? sp.stringCount / 2 : sp.stringCount),
    course: (sp, string) => Math.min(6 - string, G.courses(sp) - 1),
    wireX: (sp, f) => sp.nutX - sp.scaleLength * (1 - Math.pow(2, -f / 12)),
    tb: (sp, x) => (sp.nutX - x) / (sp.nutX - sp.bridgeX),
    t12: (sp, x) => (sp.nutX - x) / (sp.nutX - sp.fret12X),
    y: (sp, c, x) => { const n = G.courses(sp); const span = lerp(sp.stringSpanNut, sp.stringSpanBridge, G.tb(sp, x)); return sp.neckCenterY + (n > 1 ? 0.5 - c / (n - 1) : 0) * span; },
    planeZ: (sp, x) => lerp(sp.stringZNut, sp.stringZBridge, G.tb(sp, x)),
    boardZ: (sp, x, y) => { const hw = lerp(sp.neckHalfWidthNut, sp.neckHalfWidth12, G.t12(sp, x)); const a = (y - sp.neckCenterY) / hw; return lerp(sp.fretboardZNut, sp.fretboardZ12, G.t12(sp, x)) - sp.fretboardCrown * a * a; },
  };
  api.G = G;
  const segSeg = (p1, q1, p2, q2, THREE) => { // closest distance between two segments, returns {d, s, t}
    const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
    const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r); let s, t;
    const c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b;
    s = den > 1e-12 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
    t = (b * s + f) / e;
    if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    const c1 = p1.clone().addScaledVector(d1, s), c2 = p2.clone().addScaledVector(d2, t);
    return { d: c1.distanceTo(c2), s, t, c1, c2 };
  };
  const FN = ['', 'Index', 'Middle', 'Ring', 'Pinky'];
  let radiiCache = new WeakMap();
  // Finger radius per phalanx from skinned vertices in bind space (median distance to the bone axis), cached per model.
  const fingerRadii = () => {
    const g = H().stageScene.guitarist; const THREE = T();
    if (radiiCache.has(g.model)) return radiiCache.get(g.model);
    const out = {}; const v = new THREE.Vector3();
    const bones = {}; for (let f = 1; f <= 4; f++) for (let k = 1; k <= 4; k++) bones[`LeftHand${FN[f]}${k}`] = api.bone(`LeftHand${FN[f]}${k}`);
    g.model.updateMatrixWorld(true);
    const acc = {};
    g.model.traverse((m) => {
      if (!m.isSkinnedMesh) return; const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; if (!si) return;
      const names = m.skeleton.bones.map((b) => b.name);
      for (let i = 0; i < si.count; i++) {
        let best = -1, bw = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } }
        const nm = names[best]; if (!nm || !/^LeftHand(Index|Middle|Ring|Pinky)[123]$/.test(nm) || bw < 0.6) continue;
        m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
        const a = bones[nm].getWorldPosition(new THREE.Vector3()); const b = bones[nm.slice(0, -1) + (+nm.slice(-1) + 1)].getWorldPosition(new THREE.Vector3());
        const ab = b.clone().sub(a); const t = Math.min(1, Math.max(0, v.clone().sub(a).dot(ab) / ab.dot(ab)));
        if (t < 0.15 || t > 0.85) continue;
        (acc[nm] || (acc[nm] = [])).push(v.distanceTo(a.addScaledVector(ab, t)));
      }
    });
    for (const k in acc) { acc[k].sort((x, y) => x - y); out[k] = acc[k][Math.floor(acc[k].length / 2)]; }
    radiiCache.set(g.model, out); return out;
  };
  api.fingerRadii = fingerRadii;
  // Measures the held fingering: for each placement, gap between the distal phalanx capsule and each covered string inside its fret space.
  api.fingers = () => {
    const s = H().stageScene, g = s.guitarist, THREE = T(); const sp = g.guitarSpec; const fg = g.holdState.fingering;
    g.root.updateMatrixWorld(true);
    const inv = g.guitarMount.matrixWorld.clone().invert();
    const scale = g.root.getWorldScale(new THREE.Vector3()).x; // guitar space metres vs world
    const gscale = new THREE.Vector3().setFromMatrixScale(g.guitarMount.matrixWorld).x;
    const J = (n) => api.bone(n).getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
    const radii = fingerRadii();
    const res = { placements: [], open: [], gscale };
    if (!fg) return res;
    const caps = [];
    for (let f = 1; f <= 4; f++) for (let k = 1; k <= 3; k++) caps.push({ f, k, a: J(`LeftHand${FN[f]}${k}`), b: J(`LeftHand${FN[f]}${k + 1}`), r: (radii[`LeftHand${FN[f]}${k}`] || 0.007) / gscale });
    const stringSeg = (string, x0, x1) => { const c = G.course(sp, string); const r = sp.stringRadii[c]; const P = (x) => { const y = G.y(sp, c, x); const zOpen = G.planeZ(sp, x) + r; return new THREE.Vector3(x, y, zOpen); }; return { p: P(x0), q: P(x1), r, c }; };
    for (const pl of fg.placements) {
      const tip = J(`LeftHand${FN[pl.finger]}4`);
      for (let st = pl.string; st >= pl.barreToString; st--) {
        const x0 = G.wireX(sp, pl.fret - 1), x1 = G.wireX(sp, pl.fret);
        const seg = stringSeg(st, x0, x1);
        // fretted string lies on the fret crowns: lower the axis to board + fretHeight + r where that is below the open string
        const zf = (x) => Math.min(G.boardZ(sp, x, G.y(sp, seg.c, x)) + sp.fretHeight + seg.r, G.planeZ(sp, x) + seg.r);
        seg.p.z = zf(x0); seg.q.z = zf(x1);
        let best = null;
        for (const cap of caps) { if (cap.f !== pl.finger) continue; const m = segSeg(cap.a, cap.b, seg.p, seg.q, THREE); const gap = m.d - cap.r - seg.r; if (!best || gap < best.gap) best = { gap, k: cap.k, share: m.t }; }
        // which course is the fingertip nearest to, laterally, and where along the fret space is it
        let near = -1, nd = 9; for (let c = 0; c < G.courses(sp); c++) { const d = Math.abs(tip.y - G.y(sp, c, tip.x)); if (d < nd) { nd = d; near = c; } }
        const along = (x0 - tip.x) / (x0 - x1);
        res.placements.push({ finger: pl.finger, string: st, fret: pl.fret, barre: pl.string !== pl.barreToString, gapMm: +(best.gap * gscale * 1000).toFixed(2), phalanx: best.k, contactShare: +best.share.toFixed(2), tipCourse: near, wantCourse: seg.c, tipAlong: +along.toFixed(2) });
      }
    }
    for (let st = 1; st <= 6; st++) {
      if (!(fg.openStrings & (1 << (st - 1)))) continue;
      const seg = stringSeg(st, G.wireX(sp, 0), G.wireX(sp, 7)); let worst = 9, who = '';
      for (const cap of caps) { const m = segSeg(cap.a, cap.b, seg.p, seg.q, THREE); const gap = m.d - cap.r - seg.r; if (gap < worst) { worst = gap; who = FN[cap.f] + cap.k; } }
      res.open.push({ string: st, gapMm: +(worst * gscale * 1000).toFixed(2), who });
    }
    // wrist: angle between forearm and hand directions
    const fa = J('LeftHand').sub(J('LeftForeArm')).normalize(); const hd = J('LeftHandMiddle1').sub(J('LeftHand')).normalize();
    res.wristDeg = +(Math.acos(Math.min(1, Math.max(-1, fa.dot(hd)))) * 180 / Math.PI).toFixed(1);
    const sh = J('LeftArm'), el = J('LeftForeArm'), wr = J('LeftHand');
    res.elbowDeg = +(Math.acos(el.clone().sub(sh).normalize().dot(wr.clone().sub(el).normalize())) * 180 / Math.PI).toFixed(1);
    res.reach = +(sh.distanceTo(wr) / (sh.distanceTo(el) + el.distanceTo(wr))).toFixed(3);
    return res;
  };
  // Screen position (0..1) and depth of a world point through the scene camera.
  api.project = (p) => { const s = H().stageScene, THREE = T(); s.camera.updateMatrixWorld(true); const v = new THREE.Vector3(...p).applyMatrix4(s.camera.matrixWorldInverse); const d = -v.z; const ty = Math.tan(s.camera.fov * Math.PI / 360), tx = ty * s.camera.aspect; return { x: +(0.5 + v.x / (d * tx) / 2).toFixed(3), y: +(0.5 - v.y / (d * ty) / 2).toFixed(3), d: +d.toFixed(3) }; };
  api.gpoint = (x, y, z) => new (T().Vector3)(x, y, z).applyMatrix4(H().stageScene.guitarist.guitarMount.matrixWorld).toArray();

  // --- near plane: triangles of the lead (body, hair, headwear, strap, guitar, pick) that cross the near plane inside the view rectangle ---
  const meshList = () => { const g = H().stageScene.guitarist; const out = []; g.root.traverse((m) => { if ((m.isMesh || m.isSkinnedMesh) && m.geometry && m.geometry.attributes.position) { let vis = true; for (let o = m; o; o = o.parent) if (!o.visible) vis = false; if (vis) out.push(m); } }); return out; };
  const label = (m) => { const g = H().stageScene.guitarist; for (let o = m; o; o = o.parent) { if (o === g.strapRig.group || o === g.strapRig.root) return 'STRAP'; if (o === g.guitarModelSlot) return 'GUITAR'; if (o === g.pickMesh) return 'PICK'; } for (let o = m; o; o = o.parent) if (/^Custom/.test(o.name)) return o.name.replace('Custom','').replace('Attachment',''); return m.name || 'mesh'; };
  api.nearScan = () => {
    const s = H().stageScene, g = s.guitarist, THREE = T(); const cam = s.camera;
    g.root.updateMatrixWorld(true); cam.updateMatrixWorld(true); const view = cam.matrixWorldInverse.clone();
    const near = cam.near, ty = Math.tan(cam.fov * Math.PI / 360) * near, tx = ty * cam.aspect;
    const v = new THREE.Vector3(); const res = { cut: 0, who: {}, minDepthInView: 9, minWho: '', seen: {} };
    for (const m of meshList()) {
      const pos = m.geometry.attributes.position, n = pos.count; const P = new Float32Array(n * 3);
      if (m.isSkinnedMesh) m.skeleton.update();
      const mv = view.clone().multiply(m.matrixWorld); let seenHere = 0;
      for (let i = 0; i < n; i++) { if (m.isSkinnedMesh) m.getVertexPosition(i, v); else v.fromBufferAttribute(pos, i); v.applyMatrix4(mv); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = -v.z; const d = -v.z; if (d > 0 && Math.abs(v.x) <= d * tx / near && Math.abs(v.y) <= d * ty / near && d < res.minDepthInView) { res.minDepthInView = d; res.minWho = label(m); } if (d > near && Math.abs(v.x) <= d * tx / near && Math.abs(v.y) <= d * ty / near) seenHere++; }
      if (seenHere) { const k = label(m); res.seen[k] = (res.seen[k] || 0) + seenHere; }
      const idx = m.geometry.index; const tn = idx ? idx.count / 3 : n / 3; let cuts = 0;
      for (let t = 0; t < tn; t++) {
        const a = idx ? idx.getX(t * 3) : t * 3, b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        const da = P[a * 3 + 2] - near, db = P[b * 3 + 2] - near, dc = P[c * 3 + 2] - near;
        if ((da < 0) === (db < 0) && (db < 0) === (dc < 0)) continue;
        // intersection segment with the plane depth = near
        const pts = []; const E = (i, j, di, dj) => { if ((di < 0) !== (dj < 0)) { const u = di / (di - dj); pts.push([P[i * 3] + (P[j * 3] - P[i * 3]) * u, P[i * 3 + 1] + (P[j * 3 + 1] - P[i * 3 + 1]) * u]); } };
        E(a, b, da, db); E(b, c, db, dc); E(c, a, dc, da); if (pts.length < 2) continue;
        // does the segment pts[0]-pts[1] meet the rectangle |x|<=tx, |y|<=ty ? (Liang-Barsky)
        let u0 = 0, u1 = 1; const dx = pts[1][0] - pts[0][0], dy = pts[1][1] - pts[0][1]; let ok = true;
        for (const [p, q] of [[-dx, pts[0][0] + tx], [dx, tx - pts[0][0]], [-dy, pts[0][1] + ty], [dy, ty - pts[0][1]]]) { if (p === 0) { if (q < 0) ok = false; } else { const r = q / p; if (p < 0) u0 = Math.max(u0, r); else u1 = Math.min(u1, r); } }
        if (ok && u0 <= u1) cuts++;
      }
      if (cuts) { res.cut += cuts; const k = label(m); res.who[k] = (res.who[k] || 0) + cuts; }
    }
    res.minDepthInView = +res.minDepthInView.toFixed(4);
    return res;
  };
  api.info = () => { const r = H().stageScene.engine.renderer; return { geometries: r.info.memory.geometries, textures: r.info.memory.textures, programs: r.info.programs.length }; };
  return api;
})();
// --- skin-vertex measures (added) ---
(() => {
  const H = () => window.__shredder; const T = () => H().THREE; const G = RV.G; const FN = ['', 'Index', 'Middle', 'Ring', 'Pinky'];
  const cache = new WeakMap();
  const lists = (re) => { // per mesh: vertex indices whose dominant bone matches re, with the bone name
    const g = H().stageScene.guitarist; let c = cache.get(g.model); if (!c) cache.set(g.model, c = {}); if (c[re.source]) return c[re.source];
    const out = [];
    g.model.traverse((m) => { if (!m.isSkinnedMesh) return; const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; if (!si) return; const names = m.skeleton.bones.map((b) => b.name); const idx = [], nm = [];
      for (let i = 0; i < si.count; i++) { let best = -1, bw = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } } if (re.test(names[best] || '')) { idx.push(i); nm.push(names[best]); } }
      if (idx.length) out.push({ m, idx, nm }); });
    return c[re.source] = out;
  };
  RV.skinPoints = (re, toSpace) => { const THREE = T(); const pts = []; const v = new THREE.Vector3(); for (const { m, idx, nm } of lists(re)) { m.skeleton.update(); const mat = toSpace.clone().multiply(m.matrixWorld); for (let k = 0; k < idx.length; k++) { m.getVertexPosition(idx[k], v).applyMatrix4(mat); pts.push([v.x, v.y, v.z, nm[k]]); } } return pts; };
  const distSeg = (p, a, b) => { const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2]; let t = ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby + (p[2] - a[2]) * abz) / (abx * abx + aby * aby + abz * abz); t = Math.min(1, Math.max(0, t)); return [Math.hypot(p[0] - a[0] - abx * t, p[1] - a[1] - aby * t, p[2] - a[2] - abz * t), t]; };
  RV.skinFingers = () => {
    const s = H().stageScene, g = s.guitarist, THREE = T(); const sp = g.guitarSpec; const fg = g.holdState.fingering; g.root.updateMatrixWorld(true);
    const inv = g.guitarMount.matrixWorld.clone().invert(); const gs = new THREE.Vector3().setFromMatrixScale(g.guitarMount.matrixWorld).x * 1000;
    const pts = RV.skinPoints(/^LeftHand(Index|Middle|Ring|Pinky)[1234]$/, inv);
    const res = { placements: [], open: [], inWood: 0, held: fg ? fg.placements.map((p) => `${p.finger}:${p.string}${p.barreToString !== p.string ? '-' + p.barreToString : ''}@${p.fret}`).join(' ') : null };
    if (!fg) return res;
    const axis = (string, x0, x1, fretted) => { const c = G.course(sp, string), r = sp.stringRadii[c]; const P = (x) => { const y = G.y(sp, c, x); const zo = G.planeZ(sp, x) + r; return [x, y, fretted ? Math.min(G.boardZ(sp, x, y) + sp.fretHeight + r, zo) : zo]; }; return { a: P(x0), b: P(x1), r }; };
    for (const pl of fg.placements) for (let st = pl.string; st >= pl.barreToString; st--) {
      const ax = axis(st, G.wireX(sp, pl.fret - 1), G.wireX(sp, pl.fret), true); let best = 9, bt = 0, any = 9, anyWho = '';
      for (const p of pts) { const [d, t] = distSeg(p, ax.a, ax.b); if (p[3].includes(FN[pl.finger]) && d < best) { best = d; bt = t; } if (d < any) { any = d; anyWho = p[3]; } }
      res.placements.push({ f: pl.finger, st, fr: pl.fret, gapMm: +((best - ax.r) * gs).toFixed(2), along: +bt.toFixed(2), nearestAny: anyWho.replace('LeftHand', '') });
    }
    for (let st = 1; st <= 6; st++) { if (!(fg.openStrings & (1 << (st - 1)))) continue; const ax = axis(st, G.wireX(sp, 0), G.wireX(sp, 9), false); let best = 9, who = ''; for (const p of pts) { const [d] = distSeg(p, ax.a, ax.b); if (d < best) { best = d; who = p[3]; } } res.open.push({ st, gapMm: +((best - ax.r) * gs).toFixed(2), who: who.replace('LeftHand', '') }); }
    let deepest = 0; for (const p of pts) { const hw = sp.neckHalfWidthNut + (sp.neckHalfWidth12 - sp.neckHalfWidthNut) * G.t12(sp, p[0]); if (p[0] > sp.nutX || p[0] < sp.fretboardEndX || Math.abs(p[1] - sp.neckCenterY) > hw) continue; const dz = G.boardZ(sp, p[0], p[1]) - p[2]; if (dz > 0.0005 && dz < 0.012) { res.inWood++; deepest = Math.max(deepest, dz); } }
    res.woodMm = +(deepest * gs).toFixed(2);
    const J = (n) => RV.bone(n).getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
    const fa = J('LeftHand').sub(J('LeftForeArm')).normalize(); const hd = J('LeftHandMiddle1').sub(J('LeftHand')).normalize(); res.wristDeg = +(Math.acos(Math.min(1, Math.max(-1, fa.dot(hd)))) * 180 / Math.PI).toFixed(1);
    res.wrist = J('LeftHand').toArray().map((x) => +(x * gs).toFixed(1));
    return res;
  };
  RV.time = (n, each) => { const s = H().stageScene; const ms = []; for (let i = 0; i < n; i++) { if (each) each(i); const t = performance.now(); s.update(1 / 60); ms.push(performance.now() - t); } ms.sort((a, b) => a - b); return { med: +ms[n >> 1].toFixed(2), p95: +ms[Math.floor(n * 0.95)].toFixed(2), max: +ms[n - 1].toFixed(2) }; };
  RV.hit = (frets, pluck) => { const s = H().stageScene; if (pluck === undefined) s.triggerGuitarHit('down', frets); else s.triggerGuitarHit('down', frets, s.povViewmodel ? true : pluck); };
})();
// --- thigh against guitar, sight, framing (added) ---
(() => {
  const H = () => window.__shredder; const T = () => H().THREE; const G = RV.G;
  const fields = new WeakMap(); const CELL = 0.003;
  const field = () => { // back/front height field of the guitar in mount space
    const g = H().stageScene.guitarist, THREE = T(); const slot = g.guitarModelSlot; const key = slot.children[0]; if (fields.has(key)) return fields.get(key);
    g.root.updateMatrixWorld(true); const inv = g.guitarMount.matrixWorld.clone().invert(); const tris = []; const v = new THREE.Vector3();
    let minX = 9, maxX = -9, minY = 9, maxY = -9;
    slot.traverse((m) => { if (!m.isMesh) return; const pos = m.geometry.attributes.position; const mat = inv.clone().multiply(m.matrixWorld); const P = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(mat); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x); minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y); } tris.push({ P, idx: m.geometry.index }); });
    const nx = Math.ceil((maxX - minX) / CELL) + 2, ny = Math.ceil((maxY - minY) / CELL) + 2; const zmin = new Float32Array(nx * ny).fill(9), zmax = new Float32Array(nx * ny).fill(-9);
    const put = (x, y, z) => { const i = Math.floor((x - minX) / CELL), j = Math.floor((y - minY) / CELL); const k = j * nx + i; if (z < zmin[k]) zmin[k] = z; if (z > zmax[k]) zmax[k] = z; };
    for (const { P, idx } of tris) { const n = idx ? idx.count / 3 : P.length / 9; for (let t = 0; t < n; t++) { const a = (idx ? idx.getX(t * 3) : t * 3) * 3, b = (idx ? idx.getX(t * 3 + 1) : t * 3 + 1) * 3, c = (idx ? idx.getX(t * 3 + 2) : t * 3 + 2) * 3; const e = Math.max(Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1]), Math.hypot(P[c] - P[a], P[c + 1] - P[a + 1]), Math.hypot(P[c] - P[b], P[c + 1] - P[b + 1])); const d = Math.min(40, Math.max(1, Math.ceil(e / (CELL * 0.6)))); for (let i = 0; i <= d; i++) for (let j = 0; j <= d - i; j++) { const u = i / d, w = j / d, q = 1 - u - w; put(P[a] * q + P[b] * u + P[c] * w, P[a + 1] * q + P[b + 1] * u + P[c + 1] * w, P[a + 2] * q + P[b + 2] * u + P[c + 2] * w); } } }
    const f = { minX, minY, nx, ny, zmin, zmax }; fields.set(key, f); return f;
  };
  // Deepest a leg vertex is inside the guitar (mm): the least of its depth behind the front, ahead of the back, and its distance to the outline.
  RV.thigh = () => {
    const g = H().stageScene.guitarist, THREE = T(); g.root.updateMatrixWorld(true); const f = field(); const inv = g.guitarMount.matrixWorld.clone().invert(); const gs = new THREE.Vector3().setFromMatrixScale(g.guitarMount.matrixWorld).x * 1000;
    const pts = RV.skinPoints(/^(Left|Right)(UpLeg|Leg)$/, inv); let worst = 0, n = 0;
    const occ = (i, j) => i >= 0 && j >= 0 && i < f.nx && j < f.ny && f.zmax[j * f.nx + i] > -8;
    for (const p of pts) { const i = Math.floor((p[0] - f.minX) / CELL), j = Math.floor((p[1] - f.minY) / CELL); if (!occ(i, j)) continue; const k = j * f.nx + i; const dz = Math.min(p[2] - f.zmin[k], f.zmax[k] - p[2]); if (dz <= 0.0005) continue;
      let edge = 12; for (let r = 1; r < 12 && edge === 12; r++) for (let a = -r; a <= r && edge === 12; a++) if (!occ(i + a, j - r) || !occ(i + a, j + r) || !occ(i - r, j + a) || !occ(i + r, j + a)) edge = r;
      const d = Math.min(dz, edge * CELL); n++; if (d > worst) worst = d; }
    return { mm: +(worst * gs).toFixed(1), n };
  };
  // Angle (deg) between the line of sight from the camera to the fretboard at `fret` and the fretboard's plane.
  RV.sight = (fret = 2.5) => { const s = H().stageScene, g = s.guitarist, THREE = T(); const sp = g.guitarSpec; const x = G.wireX(sp, fret); const p = new THREE.Vector3(x, sp.neckCenterY, G.boardZ(sp, x, sp.neckCenterY)).applyMatrix4(g.guitarMount.matrixWorld); const n = new THREE.Vector3(0, 0, 1).transformDirection(g.guitarMount.matrixWorld); const to = s.camera.position.clone().sub(p); const d = to.length(); return { deg: +(Math.asin(n.dot(to.normalize())) * 180 / Math.PI).toFixed(1), dist: +d.toFixed(3) }; };
  RV.framing = () => { const g = H().stageScene.guitarist, sp = g.guitarSpec; const c0 = G.y(sp, 0, sp.pickupX), cN = G.y(sp, G.courses(sp) - 1, sp.pickupX); return { nut: RV.project(RV.gpoint(sp.nutX, sp.neckCenterY, sp.fretboardZNut)), f3: RV.project(RV.gpoint(G.wireX(sp, 3), sp.neckCenterY, sp.fretboardZNut)), pickBass: RV.project(RV.gpoint(sp.pickupX, c0, sp.stringZ)), pickTreble: RV.project(RV.gpoint(sp.pickupX, cN, sp.stringZ)), bridge: RV.project(RV.gpoint(sp.bridgeX, sp.neckCenterY, sp.stringZBridge)), lhand: RV.project(RV.wpos('LeftHand')), rhand: RV.project(RV.wpos('RightHand')) }; };
})();
