// Candidates of hoverFinger for an idle finger, with what each costs.  node dbg_hover.cjs PORT char guitar chord finger(0..3)
const { openHarness } = require('./h.cjs');
(async () => {
  const charId = process.argv[3], guitarId = process.argv[4], name = process.argv[5], f = +process.argv[6];
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5183, { chars: [charId] });
  for (const s of ['geo_page.js', 'fh_lib.js', 'measure_page.js']) await page.addScriptTag({ path: __dirname + '/' + s });
  const out = await page.evaluate(({ name, charId, guitarId, f }) => {
    const H = window.H, M = window.M; const ctx = M.make(charId, guitarId); const spec = ctx.spec; const fh = M.fh(ctx); const DEG = Math.PI / 180;
    const ch = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power].find((c) => c.name === name);
    ctx.gc.triggerStrum('down', ch.frets); M.step(ctx, 1);
    const fing = M.fingering(ctx); const pl = fh.placements.get(fing);
    fh.wrist.copy(pl.wrist); fh.rotation.copy(pl.rotation); fh.angles.set(pl.angles); fh.inverse.copy(fh.rotation).invert(); fh.elbowSwing = pl.elbowSwing;
    for (let d = 0; d < 4; d++) fh.computeDigit(fh.hand.fingers[d], d * 4);
    const finger = fh.hand.fingers[f]; const o = f * 4; const mm = (v) => +(v * 1000).toFixed(1);
    const chosen = Array.from(pl.angles.slice(o, o + 4)).map((a) => +(a / DEG).toFixed(0));
    const chosenClear = mm(fh.skinClearance(spec, f)); const chosenDepth = mm(fh.skinDepthInNeck(spec, finger));
    // where is the lowest skin of the chosen pose
    const verts = finger.skinVertices; fh.poseSkin(verts); const P = fh.skinPositions; let low = null;
    for (const v of verts) { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; if (x > spec.nutX || x < spec.fretboardEndX || Math.abs(y - spec.neckCenterY) > H.FG.neckHalfWidth(spec, x)) continue; if (z < H.FG.fretboardZ(spec, x, y) - 0.001) continue; const c = z - H.FG.stringPlaneZ(spec, x) - 2 * fh.thickestString; if (!low || c < low.c) low = { c, x, y, z, part: fh.hand.skin.parts[v], acrossShare: (y - spec.neckCenterY) / H.FG.neckHalfWidth(spec, x) }; }
    const task = fh.tasks[f];
    fh.reachFor(f, fh.toHand(task.goal, fh.localGoal)); const waitingSpread = fh.angles[o], waitingMiddle = Math.max(fh.angles[o + 2], 40 * DEG);
    const rows = [];
    for (const shift of [0, -6, 6, -12, 12]) { const spread = Math.min(Math.max(waitingSpread + shift * DEG, [-20, -16, -20, -22][f] * DEG), [22, 16, 20, 20][f] * DEG);
      for (const curl of [0, 60, 85, 105]) { const middle = curl === 0 ? waitingMiddle : curl * DEG; fh.angles[o] = spread; fh.angles[o + 2] = middle; fh.angles[o + 3] = Math.min(middle * 0.67, 75 * DEG);
        for (let option = 0; option < 7; option++) { const height = option === 0 ? 0.009 : option === 1 ? 0.012 : 0; const knuckle = option < 2 ? fh.knuckleForHeight(spec, f, height, false) : [-10, 10, 35, 60, 85][option - 2] * DEG;
          fh.angles[o + 1] = knuckle; fh.computeDigit(finger, o);
          let cost = Math.abs(spread - waitingSpread) / (10 * DEG) + Math.abs(middle - waitingMiddle) / (60 * DEG); cost += option === 0 ? 0 : option === 1 ? 1 : 3;
          const clear = fh.skinClearance(spec, f); const depth = fh.skinDepthInNeck(spec, finger); const blocked = Math.max(0, 0.006 - clear, depth);
          let overlap = 0; if (f > 0) overlap = Math.max(overlap, fh.fingerOverlap(f, f - 1) - 0.0015); if (f + 1 < 4 && fh.tasks[f + 1].kind !== 0) overlap = Math.max(overlap, fh.fingerOverlap(f, f + 1) - 0.0015);
          cost += (blocked / 0.001) * 30 + (overlap / 0.001) * 10;
          rows.push({ sp: +(spread / DEG).toFixed(0), mid: +(middle / DEG).toFixed(0), opt: option, kn: +(knuckle / DEG).toFixed(0), clear: Number.isFinite(clear) ? mm(clear) : 'inf', depth: mm(depth), overlap: mm(Math.max(0, overlap)), cost: +cost.toFixed(1) }); } } }
    rows.sort((a, b) => a.cost - b.cost);
    return { tasks: fh.tasks.slice(0, 4).map((t) => `${t.kind}@f${t.fret}c${t.course}`), goal: task.goal.toArray().map(mm), waiting: [+(waitingSpread / DEG).toFixed(0), +(waitingMiddle / DEG).toFixed(0)], chosen, chosenClear, chosenDepth, low: low && { c: mm(low.c), x: mm(low.x), y: mm(low.y), z: mm(low.z), part: low.part, acrossShare: +low.acrossShare.toFixed(2) }, nut: mm(spec.nutX), fret1: mm(H.FG.fretWireX(spec, 1)), best: rows.slice(0, 12), n: rows.length };
  }, { name, charId, guitarId, f });
  console.log(JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n {'));
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
