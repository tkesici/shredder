// Reviewer's page-side measuring library (independent of the author's scripts).
// Everything is measured from the SKINNED vertex positions of the meshes that are drawn, in the real game.
(function () {
  const RV = (window.RV = {});
  const DIG = { Index: 0, Middle: 1, Ring: 2, Pinky: 3, Thumb: 4 };
  const DIGNAMES = ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'];
  RV.DIGNAMES = DIGNAMES;
  const PALM = 15, FOREARM = 16;

  function partOf(name) {
    if (name === 'LeftHand') return PALM;
    const m = /^LeftHand(Index|Middle|Ring|Pinky|Thumb)(\d)$/.exec(name);
    if (m) return DIG[m[1]] * 3 + Math.min(+m[2], 3) - 1;
    if (/^LeftForeArm/.test(name)) return FOREARM;
    return -1;
  }

  RV.init = async function () {
    const sh = window.__shredder;
    RV.sh = sh; RV.s = sh.stageScene; RV.THREE = sh.THREE;
    RV.FG = await import('/src/game/FretboardGeometry.ts');
    RV.CHORDS = (await import('/src/theory/chords.ts')).CHORD_BANKS;
    cancelAnimationFrame(RV.s.animFrameId);
    RV.s.running = false;
    return true;
  };

  RV.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  RV.step = function (n, dt) { for (let i = 0; i < n; i++) RV.s.update(dt || 1 / 60); };
  /** Steps in real time so the prepare queue (30 ms spacing on performance.now()) drains as in the game. */
  RV.drain = async function (ctxKind, maxMs) {
    const t0 = performance.now(); let steps = 0; let maxUpdate = 0, sumUpdate = 0;
    while (performance.now() - t0 < (maxMs || 4000)) {
      const tu = performance.now(); RV.s.update(1 / 60); const du = performance.now() - tu; steps++; maxUpdate = Math.max(maxUpdate, du); sumUpdate += du;
      const fh = RV.ctx(ctxKind).fh;
      if (window.__q(fh) === 0) break;
      await RV.sleep(33);
    }
    return { ms: Math.round(performance.now() - t0), steps, left: window.__q(RV.ctx(ctxKind).fh), cached: RV.ctx(ctxKind).fh.placements.size, maxUpdateMs: +maxUpdate.toFixed(1), meanUpdateMs: +(sumUpdate / steps).toFixed(1) };
  };

  RV.ctx = function (kind) {
    const s = RV.s;
    if (kind === 'lead') return { kind, model: s.guitarist.model, mount: s.guitarist.guitarMount, guitarRoot: s.guitarist.guitarModelSlot, spec: s.guitarist.guitarSpec, fh: s.guitarist.hold.frettingHand, fingering: () => s.guitarist.holdState.fingering };
    if (kind === 'pov') return { kind, model: s.povViewmodel.bodyModel, mount: s.povViewmodel.guitarMount, guitarRoot: s.povViewmodel.guitarMount, spec: s.povViewmodel.guitarSpec, fh: s.povViewmodel.frettingHand, fingering: () => s.povViewmodel.fingering };
    if (kind === 'bassist') return { kind, model: s.bassistModel, mount: s.bassMount, guitarRoot: s.bassMount, spec: s.bassSpec, fh: s.bassistHold.frettingHand, fingering: () => s.bassHoldState.fingering };
    throw new Error('ctx ' + kind);
  };

  function topOf(o) { while (o.parent) o = o.parent; return o; }

  // ---------------------------------------------------------------- hand skin
  RV.hand = function (model) {
    if (model.__rvHand) return model.__rvHand;
    const meshes = []; let total = 0;
    const partArr = []; const tris = [];
    model.traverse((o) => {
      if (!o.isSkinnedMesh || !o.visible) return;
      const geo = o.geometry; const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight; if (!si) return;
      const bones = o.skeleton.bones; const partOfBone = bones.map((b) => partOf(b.name));
      if (!partOfBone.some((p) => p >= 0)) return;
      const n = si.count; const part = new Int8Array(n).fill(-1);
      for (let i = 0; i < n; i++) {
        let best = -1, bw = 0;
        for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } }
        if (best >= 0) part[i] = partOfBone[best];
      }
      const index = geo.index; const cnt = index ? index.count : n; const g = new Int32Array(n).fill(-1); const idx = [];
      for (let t = 0; t + 2 < cnt; t += 3) {
        const a = index ? index.getX(t) : t, b = index ? index.getX(t + 1) : t + 1, c = index ? index.getX(t + 2) : t + 2;
        if (part[a] < 0 || part[b] < 0 || part[c] < 0) continue;
        for (const v of [a, b, c]) if (g[v] < 0) { g[v] = total++; idx.push(v); partArr.push(part[v]); }
        tris.push(g[a], g[b], g[c]);
      }
      if (idx.length) meshes.push({ mesh: o, idx });
    });
    const bones = {}; model.traverse((o) => { if (o.isBone && /^Left(Hand|ForeArm|Arm|Shoulder)/.test(o.name) && !bones[o.name]) bones[o.name] = o; });
    const H = { model, meshes, count: total, part: Int8Array.from(partArr), tris: Int32Array.from(tris), pos: new Float64Array(total * 3), bones, samples: null, meshNames: meshes.map((m) => m.mesh.name + ':' + m.idx.length) };
    // triangles wholly on one digit (closed tube apart from its base)
    H.digitTris = [[], [], [], [], []];
    for (let t = 0; t < H.tris.length; t += 3) {
      const pa = H.part[H.tris[t]], pb = H.part[H.tris[t + 1]], pc = H.part[H.tris[t + 2]];
      if (pa >= 15 || pb >= 15 || pc >= 15) continue;
      const d = Math.floor(pa / 3); if (Math.floor(pb / 3) !== d || Math.floor(pc / 3) !== d) continue;
      H.digitTris[d].push(H.tris[t], H.tris[t + 1], H.tris[t + 2]);
    }
    model.__rvHand = H; return H;
  };

  const tmpV = () => new RV.THREE.Vector3();
  function poseHand(H, Ginv) {
    const v = tmpV(); let o = 0;
    for (const m of H.meshes) {
      const M = Ginv.clone().multiply(m.mesh.matrixWorld);
      for (const i of m.idx) { m.mesh.getVertexPosition(i, v).applyMatrix4(M); H.pos[o++] = v.x; H.pos[o++] = v.y; H.pos[o++] = v.z; }
    }
  }
  function buildSamples(H) {
    const DIGIT_SPACING = 0.0006, PALM_SPACING = 0.0018, FOREARM_SPACING = 0.004;
    const tri = [], uu = [], vv = [], sp = [];
    const P = H.pos;
    for (let t = 0; t < H.tris.length; t += 3) {
      const a = H.tris[t], b = H.tris[t + 1], c = H.tris[t + 2];
      const pa = H.part[a], pb = H.part[b], pc = H.part[c];
      const anyDigit = pa < 15 || pb < 15 || pc < 15; const allFore = pa === 16 && pb === 16 && pc === 16;
      const d = (i, j) => Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]);
      const e = Math.max(d(a, b), d(b, c), d(c, a));
      const n = Math.max(1, Math.min(48, Math.ceil(e / (anyDigit ? DIGIT_SPACING : allFore ? FOREARM_SPACING : PALM_SPACING))));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        const u = i / n, v = j / n, w = 1 - u - v;
        tri.push(t); uu.push(u); vv.push(v); sp.push(w >= u && w >= v ? pa : u >= v ? pb : pc);
      }
    }
    const dig = [[], [], [], [], []], dist = [[], [], [], [], []], hand = [], all = [];
    for (let i = 0; i < sp.length; i++) { const q = sp[i]; all.push(i); if (q < 15) { dig[Math.floor(q / 3)].push(i); if (q % 3 === 2) dist[Math.floor(q / 3)].push(i); } if (q <= 15) hand.push(i); }
    H.samples = { n: tri.length, tri: Int32Array.from(tri), u: Float32Array.from(uu), v: Float32Array.from(vv), part: Int8Array.from(sp), x: new Float32Array(tri.length), y: new Float32Array(tri.length), z: new Float32Array(tri.length),
      dig: dig.map((a) => Int32Array.from(a)), dist: dist.map((a) => Int32Array.from(a)), hand: Int32Array.from(hand) };
  }
  function poseSamples(H) {
    const S = H.samples, P = H.pos, T = H.tris;
    for (let i = 0; i < S.n; i++) {
      const t = S.tri[i]; const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3; const u = S.u[i], v = S.v[i], w = 1 - u - v;
      S.x[i] = w * P[a] + u * P[b] + v * P[c]; S.y[i] = w * P[a + 1] + u * P[b + 1] + v * P[c + 1]; S.z[i] = w * P[a + 2] + u * P[b + 2] + v * P[c + 2];
    }
  }

  // ---------------------------------------------------------------- guitar solid (column height field of the real meshes)
  RV.fields = new Map();
  RV.field = function (ctx) {
    const key = ctx.kind + ':' + ctx.spec.nutX + ':' + ctx.spec.scaleLength + ':' + ctx.spec.stringCount + ':' + ctx.spec.fretboardEndX;
    let F = RV.fields.get(key); if (F && F.spec === ctx.spec) return F;
    const spec = ctx.spec; const cell = 0.0005;
    const x0 = spec.fretboardEndX - 0.16, x1 = spec.nutX + 0.24, y0 = spec.neckCenterY - 0.2, y1 = spec.neckCenterY + 0.2;
    const nx = Math.ceil((x1 - x0) / cell), ny = Math.ceil((y1 - y0) / cell);
    const top = new Float32Array(nx * ny).fill(-Infinity), bot = new Float32Array(nx * ny).fill(Infinity);
    topOf(ctx.mount).updateMatrixWorld(true);
    const Ginv = ctx.mount.matrixWorld.clone().invert(); const v = tmpV(); let triCount = 0;
    ctx.guitarRoot.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      const M = Ginv.clone().multiply(o.matrixWorld); const pos = o.geometry.attributes.position; const index = o.geometry.index;
      const n = pos.count; const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(M); X[i] = v.x; Y[i] = v.y; Z[i] = v.z; }
      const cnt = index ? index.count : n;
      for (let t = 0; t + 2 < cnt; t += 3) {
        const a = index ? index.getX(t) : t, b = index ? index.getX(t + 1) : t + 1, c = index ? index.getX(t + 2) : t + 2;
        const ax = X[a], ay = Y[a], bx = X[b], by = Y[b], cx = X[c], cy = Y[c];
        const minx = Math.min(ax, bx, cx), maxx = Math.max(ax, bx, cx), miny = Math.min(ay, by, cy), maxy = Math.max(ay, by, cy);
        if (maxx < x0 || minx > x1 || maxy < y0 || miny > y1) continue;
        const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(det) < 1e-16) continue;
        triCount++;
        const i0 = Math.max(0, Math.floor((minx - x0) / cell)), i1 = Math.min(nx - 1, Math.ceil((maxx - x0) / cell));
        const j0 = Math.max(0, Math.floor((miny - y0) / cell)), j1 = Math.min(ny - 1, Math.ceil((maxy - y0) / cell));
        for (let j = j0; j <= j1; j++) {
          const py = y0 + (j + 0.5) * cell;
          for (let i = i0; i <= i1; i++) {
            const px = x0 + (i + 0.5) * cell;
            const u = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / det; const w = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / det;
            if (u < -1e-4 || w < -1e-4 || u + w > 1.0001) continue;
            const z = u * Z[a] + w * Z[b] + (1 - u - w) * Z[c]; const k = j * nx + i;
            if (z > top[k]) top[k] = z; if (z < bot[k]) bot[k] = z;
          }
        }
      }
    });
    F = { spec, cell, x0, y0, nx, ny, top, bot, triCount };
    /** Depth of a point inside the solid (0 outside): least of the vertical exits and the nearest sideways exit. */
    F.depth = function (x, y, z) {
      const i = Math.floor((x - x0) / cell), j = Math.floor((y - y0) / cell); if (i < 0 || j < 0 || i >= nx || j >= ny) return 0;
      const k = j * nx + i; if (!(z < top[k] && z > bot[k])) return 0;
      let best = Math.min(top[k] - z, z - bot[k]); const R = Math.min(Math.ceil(best / cell), 30);
      for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
        const dist = Math.hypot(di, dj) * cell; if (dist >= best) continue;
        const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) { best = dist; continue; }
        const kk = jj * nx + ii; if (!(z < top[kk] && z > bot[kk])) best = dist;
      }
      return best;
    };
    /** Approximate distance from an outside point to the solid within `reach` (Infinity if none). */
    F.gap = function (x, y, z, reach) {
      const i = Math.floor((x - x0) / cell), j = Math.floor((y - y0) / cell); const R = Math.ceil(reach / cell); let best = Infinity;
      for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
        const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const kk = jj * nx + ii; const t = top[kk], b = bot[kk]; if (!(t >= b)) continue;
        const dz = z > t ? z - t : z < b ? b - z : 0; const dl = Math.max(0, Math.hypot(di, dj) - 0.71) * cell;
        const d = Math.hypot(dz, dl); if (d < best) best = d;
      }
      return best;
    };
    F.topAt = (x, y) => { const i = Math.floor((x - x0) / cell), j = Math.floor((y - y0) / cell); return i < 0 || j < 0 || i >= nx || j >= ny ? NaN : top[j * nx + i]; };
    F.botAt = (x, y) => { const i = Math.floor((x - x0) / cell), j = Math.floor((y - y0) / cell); return i < 0 || j < 0 || i >= nx || j >= ny ? NaN : bot[j * nx + i]; };
    RV.fields.set(key, F); return F;
  };

  // ---------------------------------------------------------------- geometry helpers
  function pointTriDist2(px, py, pz, P, a, b, c) {
    // squared distance from point to triangle (Ericson, Real-Time Collision Detection)
    const ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[b], by = P[b + 1], bz = P[b + 2], cx = P[c], cy = P[c + 1], cz = P[c + 2];
    const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az, apx = px - ax, apy = py - ay, apz = pz - az;
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
    let qx, qy, qz;
    if (d1 <= 0 && d2 <= 0) { qx = ax; qy = ay; qz = az; } else {
      const bpx = px - bx, bpy = py - by, bpz = pz - bz; const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
      if (d3 >= 0 && d4 <= d3) { qx = bx; qy = by; qz = bz; } else {
        const vc = d1 * d4 - d3 * d2;
        if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); qx = ax + v * abx; qy = ay + v * aby; qz = az + v * abz; } else {
          const cpx = px - cx, cpy = py - cy, cpz = pz - cz; const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
          if (d6 >= 0 && d5 <= d6) { qx = cx; qy = cy; qz = cz; } else {
            const vb = d5 * d2 - d1 * d6;
            if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); qx = ax + w * acx; qy = ay + w * acy; qz = az + w * acz; } else {
              const va = d3 * d6 - d5 * d4;
              if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); qx = bx + w * (cx - bx); qy = by + w * (cy - by); qz = bz + w * (cz - bz); } else {
                const den = 1 / (va + vb + vc); const v = vb * den, w = vc * den; qx = ax + abx * v + acx * w; qy = ay + aby * v + acy * w; qz = az + abz * v + acz * w;
              }
            }
          }
        }
      }
    }
    return (px - qx) ** 2 + (py - qy) ** 2 + (pz - qz) ** 2;
  }
  /** Number of triangles of `tris` a ray from p along unit d crosses. */
  function rayCrossings(px, py, pz, dx, dy, dz, P, tris) {
    let n = 0;
    for (let t = 0; t < tris.length; t += 3) {
      const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3;
      const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2], e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
      const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x; const det = e1x * hx + e1y * hy + e1z * hz;
      if (Math.abs(det) < 1e-18) continue; const f = 1 / det; const sx = px - P[a], sy = py - P[a + 1], sz = pz - P[a + 2];
      const u = f * (sx * hx + sy * hy + sz * hz); if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x; const v = f * (dx * qx + dy * qy + dz * qz); if (v < 0 || u + v > 1) continue;
      const tt = f * (e2x * qx + e2y * qy + e2z * qz); if (tt > 1e-9) n++;
    }
    return n;
  }

  // ---------------------------------------------------------------- the measurement of one pose
  RV.measure = function (ctx, opt) {
    opt = opt || {};
    const FG = RV.FG, spec = ctx.spec, H = RV.hand(ctx.model), T = RV.THREE;
    topOf(ctx.model).updateMatrixWorld(true); topOf(ctx.mount).updateMatrixWorld(true);
    const G = ctx.mount.matrixWorld, Ginv = G.clone().invert();
    const TM = (RV.TM = RV.TM || {}); let tm = performance.now(); const lap = (k) => { const n = performance.now(); TM[k] = (TM[k] || 0) + n - tm; tm = n; };
    poseHand(H, Ginv); lap('poseHand'); if (!H.samples) buildSamples(H); lap('buildSamples'); poseSamples(H); lap('poseSamples');
    const S = H.samples, P = H.pos, F = RV.field(ctx); lap('field');
    const courses = FG.courseCount(spec);
    const cyOf = (c, x) => FG.courseY(spec, c, x), board = (x, y) => FG.fretboardZ(spec, x, y), halfW = (x) => FG.neckHalfWidth(spec, x);
    const bone = (name) => { const b = H.bones[name]; return b ? b.getWorldPosition(tmpV()).applyMatrix4(Ginv) : null; };

    const fingering = ctx.fingering(); const fh = ctx.fh;
    let shown = fingering; let fellBack = false;
    if (fingering && fingering.placements.length && fingering.simpler) {
      const p = fh.placements.get(fingering); const sim = fingering.simpler;
      const ps = sim.placements.length ? fh.placements.get(sim) : fh.restPlacements.get(3);
      if (p && ps && p === ps) { fellBack = true; shown = sim; }
    }
    const placements = shown ? shown.placements : [];
    const out = { fellBack, changeProgress: fh.changeProgress, fingers: [], idle: [], open: [], sounding: [] };

    // hand frame from bones
    const W = bone('LeftHand'), E = bone('LeftForeArm'), Sh = bone('LeftArm');
    const K = DIGNAMES.slice(0, 4).map((n) => bone('LeftHand' + n + '1'));
    const f = K[1].clone().sub(W).normalize(); const t = K[0].clone().sub(K[3]); t.addScaledVector(f, -t.dot(f)).normalize(); const p = f.clone().cross(t).normalize();
    const e = W.clone().sub(E).normalize();
    const alongHand = e.dot(f), towardPalm = e.dot(p), towardThumb = e.dot(t);
    out.wristFlex = Math.atan2(-towardPalm, alongHand) * 180 / Math.PI; out.wristDev = Math.atan2(-towardThumb, Math.hypot(alongHand, towardPalm)) * 180 / Math.PI;
    out.reachShare = Sh.distanceTo(W) / (Sh.distanceTo(E) + E.distanceTo(W));
    out.wristErr = fh.current.wrist.distanceTo(W);
    out.wristX = W.x; out.wristY = W.y; out.wristZ = W.z;

    // joint angles of all five digits
    const angles = []; const distalDir = [];
    for (let d = 0; d < 5; d++) {
      const n = DIGNAMES[d]; const J = [1, 2, 3].map((k) => bone('LeftHand' + n + k)); let tip = bone('LeftHand' + n + '4');
      if (!tip) {
        // no tip joint: direction to the far end of the distal phalanx's skin
        let far = 0; const c = tmpV(); let cnt = 0; const dists = [];
        for (let v = 0; v < H.count; v++) if (H.part[v] === d * 3 + 2) dists.push([Math.hypot(P[v * 3] - J[2].x, P[v * 3 + 1] - J[2].y, P[v * 3 + 2] - J[2].z), v]);
        dists.sort((a, b) => b[0] - a[0]); far = Math.max(1, Math.round(dists.length * 0.3));
        for (let i = 0; i < far; i++) { const v = dists[i][1]; c.x += P[v * 3]; c.y += P[v * 3 + 1]; c.z += P[v * 3 + 2]; cnt++; }
        tip = c.multiplyScalar(1 / cnt);
      }
      const a = J[1].clone().sub(J[0]).normalize(), b = J[2].clone().sub(J[1]).normalize(), c = tip.clone().sub(J[2]).normalize();
      distalDir.push(c);
      if (d < 4) {
        const hinge = a.clone().cross(p); // axis flexion turns about (toward the palm positive)
        const sgn = (u, v) => { const x = u.clone().cross(v); const ang = Math.atan2(x.length(), u.dot(v)); return (x.dot(hinge) >= 0 ? 1 : -1) * ang * 180 / Math.PI; };
        const inPlane = a.clone().addScaledVector(p, -a.dot(p));
        angles.push({ spread: Math.atan2(inPlane.dot(t), inPlane.dot(f)) * 180 / Math.PI, knuckle: Math.atan2(a.dot(p), inPlane.length()) * 180 / Math.PI, middle: sgn(a, b), end: sgn(b, c) });
      } else {
        const ang = (u, v) => Math.atan2(u.clone().cross(v).length(), u.dot(v)) * 180 / Math.PI;
        angles.push({ spread: 0, knuckle: 0, middle: ang(a, b), end: ang(b, c) });
      }
    }
    out.angles = angles;

    // which strings ring open / are stopped where
    const stopFret = new Array(courses).fill(0);
    for (const pl of placements) { const c0 = FG.courseOfString(spec, pl.string), c1 = FG.courseOfString(spec, pl.barreToString); for (let c = c0; c <= c1; c++) stopFret[c] = Math.max(stopFret[c], pl.fret); }
    const ringsOpen = []; for (let c = 0; c < courses; c++) ringsOpen.push(shown ? ((shown.openStrings >> (5 - c)) & 1) === 1 : false);

    const busy = new Array(4).fill(null); for (const pl of placements) busy[pl.finger - 1] = pl;

    for (let d = 0; d < 4; d++) {
      const pl = busy[d];
      if (!pl) {
        // idle finger: clearance of its skin over the strings where it is over the fretboard
        let clear = Infinity, over = 0, lowX = 0, lowY = 0, clearThick = Infinity; const rmax = Math.max(...spec.stringRadii);
        for (const i of S.dig[d]) {
          const x = S.x[i], y = S.y[i], z = S.z[i];
          if (x > spec.nutX || x < spec.fretboardEndX || Math.abs(y - spec.neckCenterY) > halfW(x) || z < board(x, y) - 0.001) continue;
          over++;
          // nearest course
          let c = Math.round((cyOf(0, x) - y) / ((cyOf(0, x) - cyOf(courses - 1, x)) / (courses - 1))); c = Math.max(0, Math.min(courses - 1, c));
          const cl = z - FG.openStringTopZ(spec, c, x); if (cl < clear) { clear = cl; lowX = x; lowY = y; }
          clearThick = Math.min(clearThick, z - FG.stringPlaneZ(spec, x) - 2 * rmax);
        }
        out.idle.push({ f: d, over, clear: over ? clear : null, clearThick: over ? clearThick : null, fretAt: over ? fretOf(lowX) : null });
        continue;
      }
      const c0 = FG.courseOfString(spec, pl.string), c1 = FG.courseOfString(spec, pl.barreToString); const isBarre = c1 !== c0;
      const wire = FG.fretWireX(spec, pl.fret), prev = FG.fretWireX(spec, pl.fret - 1), space = prev - wire;
      const rec = { f: d, barre: isBarre, string: pl.string, fret: pl.fret, course: c0 };
      // pad: lowest skin of the last phalanx, by height above the fretboard
      let hmin = Infinity;
      const HS = new Float32Array(S.dist[d].length); let hi = 0; let offBoard = 0, hminAll = Infinity;
      // the pad is on the far half of the last phalanx: skin nearer its joint is the underside of a finger reaching across the board
      const J3 = bone('LeftHand' + DIGNAMES[d] + '3'), cdir = distalDir[d]; let smax = 0;
      for (const i of S.dist[d]) { const sproj = (S.x[i] - J3.x) * cdir.x + (S.y[i] - J3.y) * cdir.y + (S.z[i] - J3.z) * cdir.z; if (sproj > smax) smax = sproj; }
      for (const i of S.dist[d]) {
        let h = S.z[i] - board(S.x[i], S.y[i]); if (h < hminAll) hminAll = h;
        const sproj = (S.x[i] - J3.x) * cdir.x + (S.y[i] - J3.y) * cdir.y + (S.z[i] - J3.z) * cdir.z;
        // only skin over the fretboard can be the pad; the rest hangs beside the neck
        if (Math.abs(S.y[i] - spec.neckCenterY) > halfW(S.x[i])) { h = Infinity; offBoard++; } else if (sproj < 0.45 * smax) h = Infinity;
        HS[hi++] = h; if (h < hmin) hmin = h;
      }
      rec.tipLen = smax;
      rec.offBoardShare = offBoard / S.dist[d].length; rec.lowestOffBoard = hminAll - hmin;
      if (!Number.isFinite(hmin)) { hi = 0; hmin = hminAll; for (const i of S.dist[d]) HS[hi++] = S.z[i] - board(S.x[i], S.y[i]); rec.padOffBoard = true; }
      // how steeply the last phalanx comes down on the board: 90 = square onto it, 0 = lying flat along it
      { const c = distalDir[d]; rec.tipElev = Math.asin(Math.max(-1, Math.min(1, -c.z))) * 180 / Math.PI; }
      let px = 0, py = 0, pz = 0, cnt = 0, xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
      hi = 0;
      for (const i of S.dist[d]) { const h = HS[hi++]; if (h > hmin + 0.0006) continue; px += S.x[i]; py += S.y[i]; pz += S.z[i]; cnt++; xmin = Math.min(xmin, S.x[i]); xmax = Math.max(xmax, S.x[i]); ymin = Math.min(ymin, S.y[i]); ymax = Math.max(ymax, S.y[i]); }
      px /= cnt; py /= cnt; pz /= cnt;
      rec.padX = px; rec.padY = py; rec.padH = hmin;
      rec.padShare = (px - wire) / space; rec.padFret = fretOf(px);
      rec.padToWire = xmin - wire; rec.padToPrevWire = prev - xmax;
      let nc = 0, nd = Infinity; for (let c = 0; c < courses; c++) { const dd = Math.abs(py - cyOf(c, px)); if (dd < nd) { nd = dd; nc = c; } }
      rec.padCourse = nc; rec.across = py - cyOf(c0, px);
      // gaps over the strings it has to stop, inside its fret space (any part of the finger may do the stopping)
      rec.strings = [];
      for (let c = c0; c <= c1; c++) {
        if (isBarre) { let elsewhere = false; for (const q of placements) if (q !== pl && FG.courseOfString(spec, q.string) === c && q.fret > pl.fret) elsewhere = true; if (elsewhere) continue; }
        const r = Math.max(spec.stringRadii[c], 0.0004); let gap = Infinity, gx = 0, gpart = -1, gapAny = Infinity, gxAny = 0;
        for (const i of S.dig[d]) {
          const x = S.x[i]; if (Math.abs(S.y[i] - cyOf(c, x)) > r) continue;
          const g = S.z[i] - FG.frettedStringTopZ(spec, c, x); if (S.z[i] < board(x, S.y[i]) - 0.004) continue;
          if (g < gapAny && x < spec.nutX && x > spec.fretboardEndX) { gapAny = g; gxAny = x; }
          if (x <= wire || x >= prev) continue; if (g < gap) { gap = g; gx = x; gpart = S.part[i] % 3; }
        }
        rec.strings.push({ course: c, gap, share: Number.isFinite(gap) ? (gx - wire) / space : null, phalanx: gpart, gapAny, fretAny: Number.isFinite(gapAny) ? fretOf(gxAny) : null });
      }
      rec.gap = Math.max(...rec.strings.map((s) => s.gap));
      if (isBarre) {
        let ymaxAll = -Infinity; for (const i of S.dig[d]) if (S.y[i] > ymaxAll) ymaxAll = S.y[i];
        rec.overshoot = ymaxAll - cyOf(c0, wire + space * 0.3); rec.knuckleOutside = (spec.neckCenterY - halfW(K[d].x)) - K[d].y;
      }
      out.fingers.push(rec);
    }
    function fretOf(x) { let n = 0; while (n < 30 && FG.fretWireX(spec, n) > x) n++; return n; } // fret space the X lies in (0: beyond the nut)

    lap('fingers');
    // open (ringing) strings must not be touched by any skin of the hand
    for (let c = 0; c < courses; c++) {
      if (!ringsOpen[c] || stopFret[c] > 0) continue;
      const r = spec.stringRadii[c]; let clear = Infinity, cx = 0, cpart = -1;
      for (const i of S.hand) {
        const x = S.x[i]; if (x > spec.nutX || x < spec.bridgeX) continue; if (Math.abs(S.y[i] - cyOf(c, x)) > r) continue; if (S.z[i] < board(x, S.y[i]) - 0.002) continue;
        const cl = S.z[i] - FG.openStringTopZ(spec, c, x); if (cl < clear) { clear = cl; cx = x; cpart = S.part[i]; }
      }
      out.open.push({ course: c, clear: Number.isFinite(clear) ? clear : null, part: cpart, fret: Number.isFinite(clear) ? fretOf(cx) : null });
    }
    // strings stopped by a finger must not be touched by another finger on their sounding side
    for (let c = 0; c < courses; c++) {
      if (stopFret[c] <= 0) continue; const r = spec.stringRadii[c]; const wx = FG.fretWireX(spec, stopFret[c]);
      const zw = board(wx, cyOf(c, wx)) + spec.fretHeight + 2 * r, zb = spec.stringZBridge + 2 * r; let clear = Infinity, cpart = -1, cx = 0;
      let stopper = -1; for (const q of placements) { const a = FG.courseOfString(spec, q.string), b = FG.courseOfString(spec, q.barreToString); if (c >= a && c <= b && q.fret === stopFret[c]) stopper = q.finger - 1; }
      for (const i of S.hand) {
        const x = S.x[i]; if (x > wx - 0.001 || x < spec.bridgeX) continue; if (S.part[i] < 15 && Math.floor(S.part[i] / 3) === stopper) continue;
        if (Math.abs(S.y[i] - cyOf(c, x)) > r) continue; if (S.z[i] < board(x, S.y[i]) - 0.002) continue;
        const zs = zw + (zb - zw) * ((wx - x) / (wx - spec.bridgeX)); const cl = S.z[i] - zs; if (cl < clear) { clear = cl; cpart = S.part[i]; cx = x; }
      }
      if (Number.isFinite(clear)) out.sounding.push({ course: c, clear, part: cpart, fret: fretOf(cx) });
    }

    lap('strings');
    // penetration into the real guitar mesh, per vertex
    const pen = { finger: { d: 0 }, thumb: { d: 0 }, palm: { d: 0 }, forearm: { d: 0 } };
    for (let v = 0; v < H.count; v++) {
      const d = F.depth(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); if (d <= 0) continue; const part = H.part[v];
      const g = part === FOREARM ? pen.forearm : part === PALM ? pen.palm : part >= 12 ? pen.thumb : pen.finger;
      if (d > g.d) { g.d = d; g.part = part; g.x = P[v * 3]; g.y = P[v * 3 + 1]; g.z = P[v * 3 + 2]; g.fret = fretOf(P[v * 3]); }
    }
    out.pen = pen;
    // the same on the dense samples (a coarse mesh can pass an edge or face through with no vertex inside)
    const penS = { finger: 0, thumb: 0, palm: 0, forearm: 0 }; const penSAt = {};
    for (let i = 0; i < S.n; i += 2) {
      const d = F.depth(S.x[i], S.y[i], S.z[i]); if (d <= 0) continue; const part = S.part[i];
      const g = part === FOREARM ? 'forearm' : part === PALM ? 'palm' : part >= 12 ? 'thumb' : 'finger'; if (d > penS[g]) { penS[g] = d; penSAt[g] = [S.x[i], S.y[i], S.z[i], part]; }
    }
    out.penS = penS; out.penSAt = penSAt;

    lap('pen');
    // thumb: nearest approach of its skin to the guitar, and where
    {
      let best = Infinity, bx = 0, by = 0, bz = 0, bpart = -1;
      const TS = S.dig[4]; let bq = 0;
      const probe = (q) => { const i = TS[q]; const x = S.x[i], y = S.y[i], z = S.z[i]; const dep = F.depth(x, y, z); const g = dep > 0 ? -dep : F.gap(x, y, z, 0.005); if (g < best) { best = g; bx = x; by = y; bz = z; bpart = S.part[i]; bq = q; } };
      for (let q = 0; q < TS.length; q += 11) probe(q);
      const q0 = Math.max(0, bq - 300), q1 = Math.min(TS.length, bq + 300); for (let q = q0; q < q1; q += 2) probe(q);
      // thumb's last phalanx pad centre
      let tx = 0, ty = 0, tz = 0, n = 0; for (let v = 0; v < H.count; v++) if (H.part[v] === 14) { tx += P[v * 3]; ty += P[v * 3 + 1]; tz += P[v * 3 + 2]; n++; }
      tx /= n; ty /= n; tz /= n;
      const hw = halfW(tx); const acrossShare = (ty - spec.neckCenterY) / hw;
      out.thumb = { gap: best, at: [bx, by, bz], part: bpart, tipX: tx, tipFret: fretOf(tx), acrossShare, behindBoard: board(tx, ty) - tz, where: Math.abs(acrossShare) <= 1.0 ? (tz < board(tx, ty) ? 'back' : 'front') : acrossShare > 0 ? 'bass-side' : 'treble-side' };
    }

    lap('thumb');
    // digit against digit: samples of one inside the closed surface of another
    if (!opt.skipOverlap) {
      const ov = []; const hingeDir = t; // sideways across the hand: rays leave a finger through its sides, never its open base
      const bbox = []; for (let d = 0; d < 5; d++) { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (const v of H.digitTris[d]) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], P[v * 3 + k]); b[k + 3] = Math.max(b[k + 3], P[v * 3 + k]); } bbox.push(b); }
      for (let A = 0; A < 5; A++) for (let B = 0; B < 5; B++) {
        if (A === B) continue; const tb = H.digitTris[B], bb = bbox[B]; let worst = 0, wpart = -1, wat = null, wnear = -1;
        for (let q = 0; q < S.dig[A].length; q += 3) {
          const i = S.dig[A][q]; const x = S.x[i], y = S.y[i], z = S.z[i];
          if (x < bb[0] || y < bb[1] || z < bb[2] || x > bb[3] || y > bb[4] || z > bb[5]) continue;
          const n1 = rayCrossings(x, y, z, hingeDir.x, hingeDir.y, hingeDir.z, P, tb); if (n1 % 2 === 0) continue;
          const n2 = rayCrossings(x, y, z, -hingeDir.x, -hingeDir.y, -hingeDir.z, P, tb); if (n2 % 2 === 0) continue;
          let d2 = Infinity, near = -1; for (let q = 0; q < tb.length; q += 3) { const dd = pointTriDist2(x, y, z, P, tb[q] * 3, tb[q + 1] * 3, tb[q + 2] * 3); if (dd < d2) { d2 = dd; near = H.part[tb[q]]; } }
          const dep = Math.sqrt(d2); if (dep > worst) { worst = dep; wpart = S.part[i]; wat = [x, y, z]; wnear = near; }
        }
        if (worst > 0.0002) ov.push({ a: A, b: B, depth: worst, phA: wpart % 3, phB: wnear % 3, at: wat });
      }
      out.overlap = ov;
    }
    lap('overlap');
    return out;
  };

  /** Lower-level: skinned hand vertex positions in guitar space (for one-off probes). */
  RV.pose = function (ctx) {
    const H = RV.hand(ctx.model); topOf(ctx.model).updateMatrixWorld(true); topOf(ctx.mount).updateMatrixWorld(true);
    const Ginv = ctx.mount.matrixWorld.clone().invert(); poseHand(H, Ginv); if (!H.samples) buildSamples(H); poseSamples(H); return H;
  };

  RV.chordList = function () { return [...RV.CHORDS.open.map((c) => ({ name: c.name, frets: c.frets, bank: 'open' })), ...RV.CHORDS.power.map((c) => ({ name: c.name, frets: c.frets, bank: 'power' }))]; };

  RV.setGuitar = function (id) { document.querySelector(`[data-stage-guitar="${id}"]`).click(); return RV.s.guitarist.guitarSpec === RV.sh.assets.getGuitarSync(id).spec; };
  RV.setCam = function (c) { document.querySelector(`[data-cam="${c}"]`).click(); return RV.s.cameraMode; };
})();

// ---------------------------------------------------------------- renders (through the engine)
(function () {
  const RV = window.RV;
  const topOf = (o) => { while (o.parent) o = o.parent; return o; };
  /** Render from a camera given in the GUITAR space of a context (metres). Returns a JPEG data URL. */
  RV.shotGuitar = function (kind, eye, target, up, fov) {
    const s = RV.s, T = RV.THREE; const ctx = RV.ctx(kind);
    topOf(ctx.mount).updateMatrixWorld(true);
    const G = ctx.mount.matrixWorld; const r = s.engine.renderer;
    const cam = new T.PerspectiveCamera(fov || 30, r.domElement.width / r.domElement.height, 0.02, 80);
    const p = new T.Vector3(eye[0], eye[1], eye[2]).applyMatrix4(G), t = new T.Vector3(target[0], target[1], target[2]).applyMatrix4(G);
    const u = new T.Vector3(up[0], up[1], up[2]).transformDirection(G);
    cam.position.copy(p); cam.up.copy(u); cam.lookAt(t); cam.updateMatrixWorld(true);
    s.engine.render(cam, performance.now());
    return r.domElement.toDataURL('image/jpeg', 0.92);
  };
  /** The game's own camera, optionally zoomed onto a guitar-space point of the context. */
  RV.shotGame = function (kind, zoomTarget, fov) {
    const s = RV.s, T = RV.THREE; const r = s.engine.renderer;
    s.camera.updateMatrixWorld(true);
    if (!zoomTarget) { s.engine.render(s.camera, performance.now()); return r.domElement.toDataURL('image/jpeg', 0.92); }
    const ctx = RV.ctx(kind); topOf(ctx.mount).updateMatrixWorld(true);
    const cam = new T.PerspectiveCamera(fov || 20, r.domElement.width / r.domElement.height, 0.02, 80);
    s.camera.getWorldPosition(cam.position); const u = new T.Vector3(0, 1, 0).transformDirection(s.camera.matrixWorld); cam.up.copy(u);
    cam.lookAt(new T.Vector3(zoomTarget[0], zoomTarget[1], zoomTarget[2]).applyMatrix4(ctx.mount.matrixWorld)); cam.updateMatrixWorld(true);
    s.engine.render(cam, performance.now()); return r.domElement.toDataURL('image/jpeg', 0.92);
  };
  /** Guitar-space X of the middle of a chord's hand position. */
  RV.chordCentreX = function (kind) {
    const ctx = RV.ctx(kind); const f = ctx.fingering(); const FG = RV.FG; const spec = ctx.spec;
    if (!f || !f.placements.length) return FG.fretWireX(spec, 3);
    let lo = 99, hi = 0; for (const p of f.placements) { lo = Math.min(lo, p.fret); hi = Math.max(hi, p.fret); }
    return (FG.fretWireX(spec, lo - 1) + FG.fretWireX(spec, hi)) / 2;
  };
  /** Standard views of the fretting hand. */
  RV.view = function (kind, name) {
    const ctx = RV.ctx(kind); const spec = ctx.spec; const cx = RV.chordCentreX(kind); const cy = spec.neckCenterY; const z = RV.FG.stringPlaneZ(spec, cx);
    if (name === 'sq') return RV.shotGuitar(kind, [cx, cy - 0.012, z + 0.42], [cx, cy - 0.012, z], [0, 1, 0], 14);            // square onto the fretboard, bass side up, nut to the right
    if (name === 'sh') return RV.shotGuitar(kind, [cx - 0.16, cy + 0.26, z + 0.30], [cx, cy, z], [0, 0.4, 1], 17); // over the player's left shoulder (from the body side, above the bass edge)
    if (name === 'nut') return RV.shotGuitar(kind, [cx + 0.34, cy - 0.03, z + 0.10], [cx, cy, z], [0, 0, 1], 22);   // from the headstock along the neck
    if (name === 'back') return RV.shotGuitar(kind, [cx, cy + 0.05, z - 0.40], [cx, cy, z - 0.02], [0, 1, 0], 24);  // the back of the neck (thumb)
    if (name === 'tre') return RV.shotGuitar(kind, [cx, cy - 0.36, z + 0.10], [cx, cy, z], [0, 0, 1], 22);          // from below the treble edge (the audience's view of the knuckles)
    if (name === 'pov') return RV.shotGame(kind, null);
    if (name === 'povz') return RV.shotGame(kind, [cx, cy, z], 17);
    throw new Error('view ' + name);
  };
})();

// Gate-2 shim: lets the reviewers' tools (written against the trunk's FrettingHand internals) read the candidate's.
(function () {
  const mem = (fh) => { let m = null; if (fh && fh.memories) for (const [st, me] of fh.memories) if (st.spec === fh.spec) m = me; return m; };
  const isPlacement = (k) => k && k.wrist && k.angles;
  const idleOf = (me) => me.idle.get(3) || [...me.idle.values()][0];
  const resolve = (me, f) => { let k = me.held.get(f); for (let i = 0; i < 6; i++) { if (k === undefined) return undefined; if (k === null) return idleOf(me); if (isPlacement(k)) return k; if (!k.placements || k.placements.length === 0) return idleOf(me); k = me.held.get(k); } return undefined; };
  window.__mem = mem;
  window.__q = (fh) => { if (!fh.memories) return fh.announced.length; const me = mem(fh); return me && me.announcement === fh.announcement ? fh.announced.length - me.prepared : fh.announced.length; };
  window.__compatFH = (fh) => {
    if (!fh || !fh.memories || fh.__compat) return fh; fh.__compat = true;
    Object.defineProperty(fh, 'placements', { get() { const me = mem(fh); return { get: (f) => (me ? resolve(me, f) : undefined), has: (f) => !!me && me.held.has(f), get size() { return me ? me.held.size : 0; } }; } });
    Object.defineProperty(fh, 'restPlacements', { get() { const me = mem(fh); return { get: (k) => (me ? me.idle.get(k) || idleOf(me) : undefined) }; } });
    return fh;
  };
  if (window.RV && window.RV.ctx) { const ctx0 = window.RV.ctx; window.RV.ctx = function (kind) { const c = ctx0(kind); window.__compatFH(c.fh); return c; }; }
})();
