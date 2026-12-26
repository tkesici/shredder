// Page side (harness): pick stroke check. PK.run(ctx, firstPerson) -> result object.
(() => {
  const H = window.H, M = window.M, T = H.THREE;
  const lerp = (a, b, t) => a + (b - a) * t;
  const G = {
    courses: (sp) => (sp.stringCount > 6 ? sp.stringCount / 2 : sp.stringCount),
    course: (sp, string) => Math.min(6 - string, G.courses(sp) - 1),
    tb: (sp, x) => (sp.nutX - x) / (sp.nutX - sp.bridgeX),
    y: (sp, c, x) => { const n = G.courses(sp); const span = lerp(sp.stringSpanNut, sp.stringSpanBridge, G.tb(sp, x)); return sp.neckCenterY + (n > 1 ? 0.5 - c / (n - 1) : 0) * span; },
    planeZ: (sp, x) => lerp(sp.stringZNut, sp.stringZBridge, G.tb(sp, x)),
  };
  const PK = (window.PK = { G });
  const CH = { E: [0, 0, 1, 2, 2, 0], C: [0, 1, 0, 2, 3, -1], D: [2, 3, 2, 0, -1, -1] };
  PK.reachR = (ctx) => { const a = ctx.gc.hold.rightArm; const s = a.upper.getWorldPosition(new T.Vector3()), e = a.fore.getWorldPosition(new T.Vector3()), h = a.hand.getWorldPosition(new T.Vector3()); return s.distanceTo(h) / (s.distanceTo(e) + e.distanceTo(h)); };
  PK.run = (ctx, firstPerson, speed = 0, sprint = false, HZ = 240) => {
    const g = ctx.gc, sp = ctx.spec; g.setFirstPerson(firstPerson); if (firstPerson) g.setGaze(-46 * Math.PI / 180, 25 * Math.PI / 180); M.step(ctx, 50);
    g.pickMesh.geometry.computeBoundingBox(); const tipLocal = new T.Vector3(0, g.pickMesh.geometry.boundingBox.min.y, 0);
    const tip = () => { g.root.updateMatrixWorld(true); g.pickMesh.updateWorldMatrix(true, false); return tipLocal.clone().applyMatrix4(g.pickMesh.matrixWorld).applyMatrix4(g.guitarMount.matrixWorld.clone().invert()); };
    const gs = new T.Vector3().setFromMatrixScale(g.guitarMount.matrixWorld).x * 1000; const nC = G.courses(sp);
    const res = { missed: [], wrong: [], maxErr: 0, maxUnder: 0, late: 0, first: {}, reachMax: 0, reachMin: 9 };
    const run = (label, frets, dir, pluck) => {
      M.step(ctx, 50, speed, sprint); const DT = 1 / HZ; let prev = tip();
      if (pluck === null) g.triggerStrum(dir, frets); else g.triggerStringPluck(frets, pluck);
      const want = new Set(); if (pluck === null) { for (let st = 1; st <= 6; st++) if (frets[st - 1] >= 0) want.add(G.course(sp, st)); } else want.add(G.course(sp, pluck + 1));
      const touched = new Map();
      for (let f = 1; f <= 150 * HZ / 240; f++) { M.step(ctx, 1, speed, sprint, DT); const p = tip(); const t = f * DT * 1000;
        for (let c = 0; c < nC; c++) { const y = G.y(sp, c, sp.pickupX); if ((prev.y - y) * (p.y - y) < 0) { const u = (y - prev.y) / (p.y - prev.y); const z = prev.z + (p.z - prev.z) * u; if (z - (G.planeZ(sp, sp.pickupX) + 2 * sp.stringRadii[c]) < 0.0006 / (gs / 1000)) { if (!touched.has(c)) touched.set(c, t); } } }
        res.maxUnder = Math.max(res.maxUnder, (G.planeZ(sp, sp.pickupX) - p.z) * gs);
        res.maxErr = Math.max(res.maxErr, Math.abs(p.y - sp.neckCenterY - g.holdState.pickAcross) * gs, Math.abs(p.z - sp.stringZ - g.holdState.pickLift) * gs);
        const r = PK.reachR(ctx); res.reachMax = Math.max(res.reachMax, r); res.reachMin = Math.min(res.reachMin, r);
        prev = p; }
      const miss = [...want].filter((c) => !touched.has(c)); const extra = [...touched.keys()].filter((c) => !want.has(c));
      const times = [...touched.values()];
      if (pluck === null) { if (miss.length || extra.length) res.missed.push(`${label}: not touched [${miss}] wrongly [${extra}]`); if (times.length) { res.late = Math.max(res.late, Math.max(...times) - (want.size - 1) * (dir === 'down' ? 18 : 14)); res.first[label] = Math.min(...times).toFixed(0) + '..' + Math.max(...times).toFixed(0); } }
      else { if (miss.length || extra.length) res.wrong.push(`idx${pluck}: wanted ${[...want]} touched [${[...touched.keys()]}]`); if (times.length) res.first['p' + pluck] = Math.min(...times).toFixed(0); }
    };
    run('Edn', CH.E, 'down', null); run('Eup', CH.E, 'up', null); run('Cdn', CH.C, 'down', null); run('Dup', CH.D, 'up', null);
    for (let k = 0; k < 6; k++) run('pluck', CH.E, 'down', k);
    return res;
  };
})();
