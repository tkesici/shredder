// Browser-side acceptance measurements (window.Q). Needs fh_lib.js (M) and geo_page.js (G).
(() => {
  const Q = (window.Q = {}); const H = window.H, M = window.M, G = window.G, T = H.THREE, FG = H.FG;
  const DEG = Math.PI / 180;
  Q.casterFor = (ctx) => {
    if (ctx.caster && ctx.casterGuitar === ctx.guitarId) return ctx.caster;
    const s = ctx.spec; const g = ctx.guitarAsset;
    ctx.caster = G.buildColumnCaster(g.root, { x0: s.fretboardEndX - 0.12, x1: s.nutX + 0.07, y0: s.neckCenterY - 0.13, y1: s.neckCenterY + 0.13, cell: 0.004 }); ctx.casterGuitar = ctx.guitarId; return ctx.caster;
  };
  /** How deep a guitar-space point lies inside the guitar (0 if outside). Strings and frets above the fretboard do not count. */
  Q.depthInside = (ctx, x, y, z) => {
    const s = ctx.spec; const caster = Q.casterFor(ctx);
    const span = (xx, yy) => { const hits = caster.cast(xx, yy); if (hits.length < 2) return null; let top = hits[hits.length - 1]; const overBoard = Math.abs(yy - s.neckCenterY) <= FG.neckHalfWidth(s, xx) && xx <= s.nutX && xx >= s.fretboardEndX; if (overBoard) top = FG.fretboardZ(s, xx, yy); return [hits[0], top]; };
    const here = span(x, y); if (!here || z <= here[0] || z >= here[1]) return 0;
    let depth = Math.min(z - here[0], here[1] - z);
    // lateral: walk outwards until the point is no longer inside
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { for (let d = 0.0005; d < depth; d += 0.0005) { const sp = span(x + dx * d, y + dy * d); if (!sp || z <= sp[0] || z >= sp[1]) { depth = d; break; } } }
    return depth;
  };
  /** The solver's own idea of the neck (a prism from the spec): distance to it, negative inside. */
  Q.prismDistance = (s, x, y, z) => { const half = FG.neckHalfWidth(s, x); const top = FG.fretboardZ(s, x, s.neckCenterY); const across = Math.abs(y - s.neckCenterY);
    if (across >= half) { const edgeBack = FG.neckBackZ(s, x, s.neckCenterY + half); const beyond = z > top ? z - top : z < edgeBack ? edgeBack - z : 0; return Math.hypot(across - half, beyond); }
    const back = FG.neckBackZ(s, x, y); if (z >= top) return z - top; if (z <= back) return back - z; return -Math.min(top - z, z - back, half - across); };
  /** Capsules (flesh centre lines with radii) of every digit in guitar space. */
  Q.capsules = (ctx) => {
    const arm = ctx.arm, hand = ctx.handModel; const hq = arm.hand.getWorldQuaternion(new T.Quaternion()); const unit = M.fh(ctx).unit; const out = [];
    [...hand.fingers, hand.thumb].forEach((dm) => {
      const caps = []; const hinv = hq.clone().invert();
      const d0 = dm.chain.axes[0].clone().applyQuaternion(dm.chain.joints[0].getWorldQuaternion(new T.Quaternion()).premultiply(hinv)); const spread = Math.atan2(d0.dot(dm.side), d0.dot(dm.forward));
      const fwd = dm.forward.clone().multiplyScalar(Math.cos(spread)).addScaledVector(dm.side, Math.sin(spread)); const hingeW = new T.Vector3().crossVectors(fwd, dm.palmward).applyQuaternion(hq);
      for (let j = 0; j < 3; j++) { const q = dm.chain.joints[j].getWorldQuaternion(new T.Quaternion()); const along = dm.chain.axes[j].clone().applyQuaternion(q); const across = new T.Vector3().crossVectors(hingeW, along); const a = dm.chain.joints[j].getWorldPosition(new T.Vector3()).addScaledVector(across, dm.fleshOffsets[j]);
        const len = j < 2 ? dm.chain.lengths[j] : Math.max(dm.tipLength - dm.radii[2], 0.002); const b = a.clone().addScaledVector(along, len); caps.push({ a: a.applyMatrix4(ctx.inv), b: b.applyMatrix4(ctx.inv), r: dm.radii[j] * unit }); }
      out.push(caps);
    });
    return out;
  };

  /** Triangles (9 numbers each, guitar space) of every digit: those with at least two vertices on the digit. */
  Q.digitTriangles = (ctx) => {
    const out = [[], [], [], [], []];
    for (const sk of ctx.skin) { const p = sk.pos, t = sk.tris, sl = sk.slots; for (let i = 0; i < t.length; i += 3) { const a = t[i], b = t[i + 1], c = t[i + 2]; const da = sl[a] < 15 ? Math.floor(sl[a] / 3) : -1, db = sl[b] < 15 ? Math.floor(sl[b] / 3) : -1, dc = sl[c] < 15 ? Math.floor(sl[c] / 3) : -1;
      const d = da >= 0 && (da === db || da === dc) ? da : db >= 0 && db === dc ? db : -1; if (d < 0) continue; out[d].push(p[a * 3], p[a * 3 + 1], p[a * 3 + 2], p[b * 3], p[b * 3 + 1], p[b * 3 + 2], p[c * 3], p[c * 3 + 1], p[c * 3 + 2]); } }
    return out;
  };
  const rayHits = (p, dir, tris) => { let n = 0; for (let i = 0; i < tris.length; i += 9) { const e1x = tris[i + 3] - tris[i], e1y = tris[i + 4] - tris[i + 1], e1z = tris[i + 5] - tris[i + 2], e2x = tris[i + 6] - tris[i], e2y = tris[i + 7] - tris[i + 1], e2z = tris[i + 8] - tris[i + 2];
      const px = dir[1] * e2z - dir[2] * e2y, py = dir[2] * e2x - dir[0] * e2z, pz = dir[0] * e2y - dir[1] * e2x; const det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-18) continue; const inv = 1 / det;
      const tx = p[0] - tris[i], ty = p[1] - tris[i + 1], tz = p[2] - tris[i + 2]; const u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x; const v = (dir[0] * qx + dir[1] * qy + dir[2] * qz) * inv; if (v < 0 || u + v > 1) continue;
      if ((e2x * qx + e2y * qy + e2z * qz) * inv > 1e-9) n++; } return n; };
  const pointTriDist = (p, t, i) => { // closest point on triangle (Ericson)
    const ax = t[i], ay = t[i + 1], az = t[i + 2], bx = t[i + 3], by = t[i + 4], bz = t[i + 5], cx = t[i + 6], cy = t[i + 7], cz = t[i + 8];
    const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az, apx = p[0] - ax, apy = p[1] - ay, apz = p[2] - az;
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; let qx, qy, qz;
    if (d1 <= 0 && d2 <= 0) { qx = ax; qy = ay; qz = az; } else { const bpx = p[0] - bx, bpy = p[1] - by, bpz = p[2] - bz; const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
      if (d3 >= 0 && d4 <= d3) { qx = bx; qy = by; qz = bz; } else { const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); qx = ax + v * abx; qy = ay + v * aby; qz = az + v * abz; } else { const cpx = p[0] - cx, cpy = p[1] - cy, cpz = p[2] - cz; const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
        if (d6 >= 0 && d5 <= d6) { qx = cx; qy = cy; qz = cz; } else { const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); qx = ax + w * acx; qy = ay + w * acy; qz = az + w * acz; } else { const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); qx = bx + w * (cx - bx); qy = by + w * (cy - by); qz = bz + w * (cz - bz); } else { const den = 1 / (va + vb + vc); const v = vb * den, w = vc * den; qx = ax + abx * v + acx * w; qy = ay + aby * v + acy * w; qz = az + abz * v + acz * w; } } } } } }
    return Math.hypot(p[0] - qx, p[1] - qy, p[2] - qz); };
  /** Depth of point p inside the tube of triangles (0 if outside). `cap` gives the tube's axis, to cast sideways rays. */
  Q.depthInTriangles = (p, tris, cap) => {
    const ax = cap.b.x - cap.a.x, ay = cap.b.y - cap.a.y, az = cap.b.z - cap.a.z; // two directions perpendicular to the axis
    let d1 = [ay * 1 - az * 0, az * 0 - ax * 1, 0]; if (Math.hypot(...d1) < 1e-6) d1 = [0, az, -ay]; const l1 = Math.hypot(...d1); d1 = d1.map((v) => v / l1);
    const d2 = [ay * d1[2] - az * d1[1], az * d1[0] - ax * d1[2], ax * d1[1] - ay * d1[0]]; const l2 = Math.hypot(...d2);
    for (const dir of [d1, d1.map((v) => -v), d2.map((v) => v / l2), d2.map((v) => -v / l2)]) if (rayHits(p, dir, tris) % 2 === 0) return 0;
    let best = Infinity; for (let i = 0; i < tris.length; i += 9) best = Math.min(best, pointTriDist(p, tris, i)); return best;
  };
  const segPointDist = (p, a, b) => { const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z; const t = Math.max(0, Math.min(1, ((p[0] - a.x) * abx + (p[1] - a.y) * aby + (p[2] - a.z) * abz) / (abx * abx + aby * aby + abz * abz || 1e-12))); return Math.hypot(p[0] - a.x - abx * t, p[1] - a.y - aby * t, p[2] - a.z - abz * t); };

  /** Measures the pose the character is in now. Returns a flat record of numbers (metres / radians). */
  Q.measure = (ctx, frets) => {
    const s = ctx.spec; const fh = M.fh(ctx); let fingering = H.FH.fingeringOn(s, frets); M.skin(ctx);
    // a fingering the hand could not manage is replaced by its simpler one: measure what is actually held
    let fellBack = false; if (fingering.simpler && fingering.placements.length && fh.placements.get(fingering) === (fingering.simpler.placements.length ? fh.placements.get(fingering.simpler) : fh.restPlacements.get(3))) { fingering = fingering.simpler; fellBack = true; frets = frets.map((fr, si) => (fingering.placements.some((p) => p.string === si + 1) ? fingering.placements.find((p) => p.string === si + 1).fret : -1)); }
    const dg = M.digits(ctx); const wr = M.wrist(ctx); const caps = Q.capsules(ctx); const c = s.neckCenterY; const courses = FG.courseCount(s);
    const rec = { fingers: [], wristFlex: wr.flex, wristDev: wr.deviation, reachShare: wr.reachShare, fellBack };
    const busy = [false, false, false, false];
    for (const pl of fingering.placements) {
      const f = pl.finger - 1; busy[f] = true; const course = FG.courseOfString(s, pl.string); const endCourse = FG.courseOfString(s, pl.barreToString);
      const wireN = FG.fretWireX(s, pl.fret), wireP = FG.fretWireX(s, pl.fret - 1); const mask = 7 << (f * 3);
      const one = { f, fret: pl.fret, string: pl.string, barre: endCourse !== course };
      // skin height over each stopped string, scanned along the fret space
      const gaps = []; const xs = [];
      for (let k = Math.min(course, endCourse); k <= Math.max(course, endCourse); k++) {
        // a barre only has to stop strings that sound at its fret
        if (one.barre) { const sounding = frets.some((fr, si) => fr === pl.fret && FG.courseOfString(s, si + 1) === k); if (!sounding) continue; }
        let best = Infinity, bestX = NaN; const samples = [];
        for (let x = wireN - 0.004; x <= wireP + 0.004; x += 0.0005) { const y = FG.courseY(s, k, x); const z = M.skinBottom(ctx, x, y, mask, FG.fretboardZ(s, x, y) - 0.004); if (z === Infinity) continue; const gap = z - FG.frettedStringTopZ(s, k, x); samples.push([x, gap]); if (gap < best) best = gap; }
        // where the skin presses: middle of the stretch within half a millimetre of its lowest point
        let sx = 0, n = 0; for (const [x, gap] of samples) if (gap < best + 0.0005) { sx += x; n++; } bestX = n ? sx / n : NaN;
        gaps.push(best); xs.push(bestX);
      }
      one.gap = Math.max(...gaps); one.gapMin = Math.min(...gaps);
      // where along the fret space the skin presses each string (share of the space behind the wire)
      one.pressShare = xs.map((x) => (x - wireN) / (wireP - wireN)); one.inSpace = xs.every((x) => x > wireN + 0.0005 && x < wireP - 0.0005);
      if (!one.barre) {
        const pc = M.padContact(ctx, f); one.pad = pc;
        one.across = pc[1] - FG.courseY(s, course, pc[0]); one.padShare = (pc[0] - wireN) / (wireP - wireN); one.padInSpace = pc[0] > wireN + 0.0005 && pc[0] < wireP - 0.0005;
        one.padGap = pc[2] - FG.frettedStringTopZ(s, course, pc[0]);
        const lastDir = dg[f].dirG; one.lean = Math.acos(Math.max(-1, Math.min(1, -lastDir.z)));
      }
      one.angles = dg[f].angles; rec.fingers.push(one);
    }
    // planned targets of the solver for the same fingering (independent of what it achieved)
    fh.planTasks(s, fingering.placements.length ? fingering : null, 3);
    for (const one of rec.fingers) if (!one.barre) { const t = fh.tasks[one.f].contact; one.targetErr = Math.hypot(one.pad[0] - t.x, one.pad[1] - t.y); }
    // idle fingers: clearance above the open strings, and their angles
    rec.idle = [];
    for (let f = 0; f < 4; f++) { if (busy[f]) continue; let clear = Infinity; for (const sk of ctx.skin) for (let i = 0; i < sk.verts.length; i++) { const sl = sk.slots[i]; if (sl < f * 3 || sl > f * 3 + 2) continue; const x = sk.pos[i * 3], y = sk.pos[i * 3 + 1], z = sk.pos[i * 3 + 2]; if (Math.abs(y - c) > FG.neckHalfWidth(s, x) || x > s.nutX || x < s.fretboardEndX || z < FG.fretboardZ(s, x, y) - 0.001) continue; let top = -Infinity; for (let k = 0; k < courses; k++) top = Math.max(top, FG.openStringTopZ(s, k, x)); clear = Math.min(clear, z - top); }
      rec.idle.push({ f, clear, angles: dg[f].angles }); }
    rec.thumbAngles = dg[4].angles;
    // penetration of any hand vertex into the guitar
    let pen = 0, penSlot = -1, penAt = null; const penBySlot = new Array(16).fill(0); for (const sk of ctx.skin) for (let i = 0; i < sk.verts.length; i++) { const d = Q.depthInside(ctx, sk.pos[i * 3], sk.pos[i * 3 + 1], sk.pos[i * 3 + 2]); const sl = sk.slots[i]; if (d > penBySlot[sl]) penBySlot[sl] = d; if (d > pen) { pen = d; penSlot = sl; penAt = [sk.pos[i * 3], sk.pos[i * 3 + 1], sk.pos[i * 3 + 2]]; } }
    rec.pen = pen; rec.penSlot = penSlot; rec.penBySlot = penBySlot; rec.penAt = penAt; rec.penPrism = penAt ? Q.prismDistance(s, penAt[0], penAt[1], penAt[2]) : null; rec.penFret = penAt ? -12 * Math.log2(1 - (s.nutX - penAt[0]) / s.scaleLength) : null;
    // digits running through each other: skin vertices of one digit's outer phalanges inside the skin of another digit
    let overlap = 0, overlapPair = '';
    const digitTris = Q.digitTriangles(ctx);
    for (const sk of ctx.skin) for (let i = 0; i < sk.verts.length; i++) { const sl = sk.slots[i]; if (sl > 14 || sl % 3 === 0) continue; const d = Math.floor(sl / 3); const p = [sk.pos[i * 3], sk.pos[i * 3 + 1], sk.pos[i * 3 + 2]];
      for (let o = 0; o < 5; o++) { if (o === d) continue; let near = false; for (let j = 0; j < 3; j++) { const cp = caps[o][j]; if (segPointDist(p, cp.a, cp.b) < cp.r + 0.004) near = true; } if (!near) continue;
        const depth = Q.depthInTriangles(p, digitTris[o], caps[o][1]); if (depth > overlap) { overlap = depth; overlapPair = M.DIGITS[d] + (sl % 3) + '>' + M.DIGITS[o]; } } }
    rec.overlap = overlap; rec.overlapPair = overlapPair;
    // thumb: gap between its pad and the back of the neck
    const caster = Q.casterFor(ctx); let thumbGap = Infinity;
    for (const sk of ctx.skin) for (let i = 0; i < sk.verts.length; i++) { if (sk.slots[i] !== 14) continue; const x = sk.pos[i * 3], y = sk.pos[i * 3 + 1], z = sk.pos[i * 3 + 2]; const hits = caster.cast(x, y); if (!hits.length) continue; if (z <= hits[0]) thumbGap = Math.min(thumbGap, hits[0] - z); else thumbGap = Math.min(thumbGap, 0); }
    rec.thumbGap = thumbGap;
    // the same, for a thumb that rests anywhere on the neck (hooked over the edge too): least distance of any thumb skin to the neck
    let thumbRest = Infinity; for (const sk of ctx.skin) for (let i = 0; i < sk.verts.length; i++) { if (sk.slots[i] < 12 || sk.slots[i] > 14) continue; thumbRest = Math.min(thumbRest, Q.prismDistance(s, sk.pos[i * 3], sk.pos[i * 3 + 1], sk.pos[i * 3 + 2])); }
    rec.thumbRest = thumbRest;
    // open strings that should ring: clearance to any skin over the stretch the hand covers
    let xmin = Infinity, xmax = -Infinity; for (const d of dg.slice(0, 4)) for (const p of d.pts) { xmin = Math.min(xmin, p.x); xmax = Math.max(xmax, p.x); }
    let openClear = Infinity; for (let si = 0; si < 6; si++) { if (frets[si] !== 0) continue; if (6 - (si + 1) > courses - 1) continue; const k = FG.courseOfString(s, si + 1); for (let x = xmin - 0.01; x <= Math.min(xmax + 0.01, s.nutX - 0.001); x += 0.002) { const y = FG.courseY(s, k, x); const z = M.skinBottom(ctx, x, y, 0xffff, FG.fretboardZ(s, x, y) - 0.001); if (z !== Infinity) openClear = Math.min(openClear, z - FG.openStringTopZ(s, k, x)); } }
    rec.openClear = openClear;
    // muted strings: same, for strings the chord does not sound
    let mutedClear = Infinity; for (let si = 0; si < 6; si++) { if (frets[si] !== -1) continue; if (6 - (si + 1) > courses - 1) continue; const k = FG.courseOfString(s, si + 1); for (let x = xmin - 0.01; x <= Math.min(xmax + 0.01, s.nutX - 0.001); x += 0.002) { const y = FG.courseY(s, k, x); const z = M.skinBottom(ctx, x, y, 0xffff, FG.fretboardZ(s, x, y) - 0.001); if (z !== Infinity) mutedClear = Math.min(mutedClear, z - FG.openStringTopZ(s, k, x)); } }
    rec.mutedClear = mutedClear;
    return rec;
  };
})();
