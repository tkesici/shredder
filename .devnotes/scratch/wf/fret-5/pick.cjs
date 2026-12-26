// Picking hand: does the pick's tip cross the sounding strings in the order and at the pace of the sound? Harness, 240 Hz.
const { openHarness } = require('./h.cjs');
(async () => {
  const port = +process.argv[2] || 5184; const ch = process.argv[3] || 'alex'; const guitar = process.argv[4] || 'strat'; const fp = process.argv[5] !== 'tp';
  const { browser, page, errors } = await openHarness(port, { chars: [ch] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(({ ch, guitar, fp }) => {
    const H = window.H, M = window.M, T = H.THREE, FG = H.FG; const ctx = M.make(ch, guitar); const gc = ctx.gc; const spec = ctx.spec; const DT = 1 / 240;
    gc.setFirstPerson(fp); M.step(ctx, 60);
    const tip = () => { gc.root.updateMatrixWorld(true); const p = new T.Vector3(0, -0.0135, 0).applyMatrix4(gc.pickMesh.matrixWorld).applyMatrix4(new T.Matrix4().copy(gc.guitarMount.matrixWorld).invert()); return p; };
    const yOf = (i) => FG.courseY(spec, FG.courseOfString(spec, i + 1), spec.pickupX);
    const run = (label, frets, dir, pluck) => {
      M.step(ctx, 200, 0, false, DT); // settle at rest
      const rest = tip(); if (pluck === undefined) gc.triggerStrum(dir, frets); else gc.triggerStringPluck(frets, pluck);
      const tr = []; for (let i = 0; i < 200; i++) { M.step(ctx, 1, 0, false, DT); const p = tip(); tr.push([(i + 1) * DT, p.x, p.y, p.z]); }
      const sounding = pluck === undefined ? [0, 1, 2, 3, 4, 5].filter((i) => frets[i] >= 0) : [pluck]; const order = dir === 'down' ? [...sounding].sort((a, b) => b - a) : [...sounding].sort((a, b) => a - b);
      const stagger = dir === 'down' ? 0.018 : 0.014; const cross = []; let lowest = 9, lowestAll = 9;
      for (const i of [0, 1, 2, 3, 4, 5]) { const y = yOf(i); const zTop = FG.stringPlaneZ(spec, spec.pickupX); const hits = [];
        for (let k = 1; k < tr.length; k++) { const a = tr[k - 1][2] - y, b = tr[k][2] - y; if ((a > 0) !== (b > 0)) { const u = a / (a - b); hits.push({ t: +(1000 * (tr[k - 1][0] + u * DT)).toFixed(1), liftMm: +(1000 * (tr[k - 1][3] + u * (tr[k][3] - tr[k - 1][3]) - spec.stringZ)).toFixed(2) }); } }
        cross.push({ string: i + 1, sounds: sounding.includes(i), hits }); }
      for (const r of tr) { lowestAll = Math.min(lowestAll, r[3] - spec.stringZ); }
      // crossing of each sounding string during the stroke: the first crossing at the strings' plane (lift < 1.5 mm)
      const times = order.map((i) => { const c = cross[i].hits.find((h) => Math.abs(h.liftMm) < 1.5); return c ? c.t : null; });
      const rel = times.map((t) => (t === null ? null : +(t - times[0]).toFixed(1)));
      const mutedTouched = cross.filter((c) => !c.sounds && c.hits.some((h) => h.liftMm < 1.5)).map((c) => c.string);
      const pickX = tr.map((r) => r[1]); const drift = Math.max(...pickX) - Math.min(...pickX);
      return { label, order: order.map((i) => i + 1), firstCrossMs: times[0], relMs: rel, audioRelMs: order.map((_, k) => +(k * stagger * 1000).toFixed(1)), mutedTouchedAtStringPlane: mutedTouched, lowestTipOverStringPlaneMm: +(lowestAll * 1000).toFixed(2), tipOverTopMm: +((lowestAll + spec.stringZ - spec.frontZ) * 1000).toFixed(1), alongNeckDriftMm: +(drift * 1000).toFixed(1), backAtRestMm: +(tip().distanceTo(rest) * 1000).toFixed(2), restAcrossMm: +((rest.y - spec.neckCenterY) * 1000).toFixed(1), restLiftMm: +((rest.z - spec.stringZ) * 1000).toFixed(1) };
    };
    const E = [0, 0, 1, 2, 2, 0], D = [2, 3, 2, 0, -1, -1], A = [0, 2, 2, 2, 0, -1], C = [0, 1, 0, 2, 3, -1], P = [-1, -1, -1, 2, 2, 0];
    return [run('E down', E, 'down'), run('E up', E, 'up'), run('D down', D, 'down'), run('D up', D, 'up'), run('A down', A, 'down'), run('C down', C, 'down'), run('E5 down', P, 'down'), run('pluck string 3', E, 'down', 2), run('pluck string 6', E, 'down', 5), run('pluck string 1', E, 'down', 0)];
  }, { ch, guitar, fp });
  for (const r of out) console.log(JSON.stringify(r));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
