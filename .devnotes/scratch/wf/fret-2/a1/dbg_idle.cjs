const { openHarness } = require('./h.cjs');
(async () => {
  const charId = process.argv[3], guitarId = process.argv[4], name = process.argv[5], f = +process.argv[6];
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181, { chars: [charId] });
  for (const s of ['geo_page.js', 'fh_lib.js', 'measure_page.js']) await page.addScriptTag({ path: __dirname + '/' + s });
  const out = await page.evaluate(({ name, charId, guitarId, f }) => {
    const H = window.H, M = window.M, Q = window.Q, FG = H.FG; const ctx = M.make(charId, guitarId); const s = ctx.spec; const fh = M.fh(ctx);
    const ch = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power].find((c) => c.name === name);
    ctx.gc.triggerStrum('down', ch.frets); M.step(ctx, 1);
    const solverAngles = Array.from(fh.angles).map(M.deg); const solverClear = fh.skinClearance(s, f); const solverPos = Array.from(fh.skinPositions);
    M.step(ctx, 14); const r = Q.measure(ctx, ch.frets);
    // compare skin positions: solver (guitar space) vs skinned mesh
    const sk = ctx.skin[0]; let worst = 0, worstV = -1; const verts = fh.hand.fingers[f].skinVertices;
    // match by nearest: for each solver vertex find nearest measured vertex of that finger
    for (const v of verts) { let best = 1e9; for (let i = 0; i < sk.verts.length; i++) { const sl = sk.slots[i]; if (Math.floor(sl / 3) !== f || sl > 14) continue; const d = Math.hypot(sk.pos[i * 3] - solverPos[v * 3], sk.pos[i * 3 + 1] - solverPos[v * 3 + 1], sk.pos[i * 3 + 2] - solverPos[v * 3 + 2]); if (d < best) best = d; } if (best > worst) { worst = best; worstV = v; } }
    const dg = M.digits(ctx);
    return { solverAngles: solverAngles.slice(f * 4, f * 4 + 4), measuredAngles: dg[f].angles.map(M.deg), solverClear: M.mm(solverClear), measured: r.idle.map((i) => [i.f, M.mm(i.clear)]), worstVertexMismatchMm: M.mm(worst), nSolverVerts: verts.length, tasks: fh.tasks.map((t) => t.kind), wristErr: M.mm(new H.THREE.Vector3().copy(fh.current.wrist).applyMatrix4(ctx.gc.guitarMount.matrixWorld).distanceTo(fh.arm.hand.getWorldPosition(new H.THREE.Vector3()))) };
  }, { name, charId, guitarId, f });
  console.log(JSON.stringify(out));
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
