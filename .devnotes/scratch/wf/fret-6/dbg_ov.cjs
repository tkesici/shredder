// Geometry of fingers that share a fret (harness). usage: node dbg_ov.cjs PORT char guitar chord,chord
const { openHarness } = require('./h.cjs');
(async () => {
  const port = +process.argv[2]; const ch = process.argv[3]; const g = process.argv[4]; const only = process.argv[5].split(',');
  const { browser, page, errors } = await openHarness(port, { chars: [ch] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' }); await page.addScriptTag({ path: __dirname + '/measure_page.js' });
  const rows = await page.evaluate(({ ch, g, only }) => {
    const H = window.H, M = window.M, Q = window.Q, T = H.THREE, FG = H.FG; const ctx = M.make(ch, g); const out = [];
    const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power].filter((c) => only.includes(c.name));
    const segDist = (p1, q1, p2, q2) => { const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2); const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r); let s, t; const c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b; s = den > 1e-12 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0; t = (b * s + f) / e; if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); } return p1.clone().addScaledVector(d1, s).distanceTo(p2.clone().addScaledVector(d2, t)); };
    for (const c of chords) { M.play(ctx, c.frets, 30); const sp = ctx.spec; const fh = M.fh(ctx); const r = Q.measure(ctx, c.frets); ctx.gc.root.updateMatrixWorld(true);
      const inv = ctx.gc.guitarMount.matrixWorld.clone().invert(); const arm = fh.arm; const fing = M.fingering(ctx); const busy = {}; for (const p of fing.placements) busy[p.finger - 1] = p;
      const J = arm.fingers.map((f) => f.joints.map((j) => j.getWorldPosition(new T.Vector3()).applyMatrix4(inv)));
      const gs = new T.Vector3().setFromMatrixScale(ctx.gc.guitarMount.matrixWorld).x; const mm = (v) => +(v * 1000 * gs).toFixed(1);
      const rec = { chord: c.name, frets: c.frets.join(','), overlap: mm(r.overlap / gs), pair: r.overlapPair, unmet: +fh.unmet.toFixed(0), fingers: [], pairs: [] };
      const hw = fh.hand.fingers.map((f) => Array.from(f.halfWidths).map((v) => +(v * fh.unit * 1000).toFixed(1))); rec.halfWidths = hw; rec.radii = fh.hand.fingers.map((f) => Array.from(f.radii).map((v) => +(v * fh.unit * 1000).toFixed(1)));
      for (let f = 0; f < 4; f++) { const p = busy[f]; const wire = p ? FG.fretWireX(sp, p.fret) : 0; const space = p ? FG.fretWireX(sp, p.fret - 1) - wire : 1; const tip = J[f][J[f].length - 1];
        rec.fingers.push({ f: f + 1, at: p ? `s${p.string}f${p.fret}` : 'idle', share: p ? +((tip.x - wire) / space).toFixed(2) : null, joints: J[f].map((v) => [mm(v.x - (wire || J[0][0].x)), mm(v.y - sp.neckCenterY), mm(v.z - FG.fretboardZ(sp, v.x, sp.neckCenterY))]) }); }
      for (let f = 0; f < 3; f++) { if (!busy[f] || !busy[f + 1]) continue; const d = []; for (let a = 1; a < J[f].length - 1 + 0; a++) for (let b = 1; b < J[f + 1].length - 1; b++) d.push(`${a}${b}:${mm(segDist(J[f][a], J[f][a + 1], J[f + 1][b], J[f + 1][b + 1]))}`); rec.pairs.push(`${f + 1}-${f + 2} ` + d.join(' ')); }
      const tasks = fh.tasks; rec.note = 'joints: [x from own fret wire (+ toward nut), y from neck centre (+ bass), z above board] in mm; pairs: phalanx a of lower finger vs b of higher: axis distance';
      out.push(rec); }
    return out;
  }, { ch, g, only });
  for (const r of rows) { console.log(`${r.chord} [${r.frets}] overlap ${r.overlap} mm ${r.pair} unmet ${r.unmet}`); for (const f of r.fingers) console.log(`   f${f.f} ${f.at} share ${f.share}  ` + f.joints.map((j) => j.join(',')).join(' | ')); for (const p of r.pairs) console.log('   axis distances ' + p); }
  console.log('halfWidths', JSON.stringify(rows[0].halfWidths), 'radii', JSON.stringify(rows[0].radii));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
