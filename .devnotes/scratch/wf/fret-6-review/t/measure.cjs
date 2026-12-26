// Acceptance measurement: every lead character x guitar x chord of both banks, third person.
// usage: node measure.cjs PORT [chars] [guitars] [chords]   -> prints summary, writes measure.json
const { openHarness } = require(__dirname + '/h.cjs'); const fs = require('fs');
const LIMITS = { targetErr: 0.0025, across: 0.0025, gap: 0.001, pen: 0.001, knuckle: [-15, 90], spread: 22, middle: [0, 110], end: [0, 75], wristFlex: 65, wristDev: 30, idleClear: 0.004, overlap: 0.001, thumbGap: 0.0015, sink: -0.0015 };
(async () => {
  const port = +process.argv[2] || 5184; const chars = (process.argv[3] || 'alex,devon,chloe,maya').split(','); const guitars = (process.argv[4] || 'strat,sunburst,ibanez,acoustic,12string,classical,bass').split(','); const only = process.argv[5] ? process.argv[5].split(',') : null;
  const out = process.argv[6] || __dirname + '/measure.json';
  const { browser, page, errors } = await openHarness(port, { chars });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' }); await page.addScriptTag({ path: __dirname + '/measure_page.js' });
  const rows = [];
  for (const ch of chars) {
    const t0 = Date.now();
    const part = await page.evaluate(({ ch, guitars, only, VIEW }) => {
      const H = window.H, M = window.M, Q = window.Q; const ctx = M.make(ch, guitars[0]); const res = []; const FP = VIEW === 'fp'; const spin = (ms) => { const t = performance.now(); while (performance.now() - t < ms); }; const settle = (min) => { const fh = M.fh(ctx); let n = 0; for (; n < 600; n++) { M.step(ctx, 1); spin(16); if (n >= min && !fh.searching && fh.changeProgress >= 1) break; } return n; }; const view = () => { if (FP) { ctx.gc.setFirstPerson(true); ctx.wear = ctx.gc.watched(ctx.spec).wear; } settle(30); }; view(); let maxSettle = 0;
      const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power].filter((c) => !only || only.includes(c.name));
      for (const g of guitars) { if (g !== ctx.guitarId) { M.setGuitar(ctx, g); view(); }
        for (const c of chords) { const t = performance.now(); ctx.gc.triggerStrum('down', c.frets); M.step(ctx, 1); const solveMs = performance.now() - t; const fh = M.fh(ctx); const pre = { unmet: fh.unmet, wrist: fh.wrist.toArray(), reach: fh.shoulder.distanceTo(fh.wrist) / (fh.upperLength + fh.foreLength), thumbPlace: fh.thumbPlace, swing: fh.elbowSwing }; const ns = settle(14); maxSettle = Math.max(maxSettle, ns); const r = Q.measure(ctx, c.frets); r.settle = ns; r.view = VIEW; r.searching = !!fh.searching; r.prog = fh.changeProgress; r.solver = pre; r.wristErr = new H.THREE.Vector3().copy(fh.current.wrist).applyMatrix4(ctx.gc.guitarMount.matrixWorld).distanceTo(fh.arm.hand.getWorldPosition(new H.THREE.Vector3())); r.char = ch; r.guitar = g; r.chord = c.name; r.solveMs = solveMs; res.push(r); } }
      return res;
    }, { ch, guitars, only, VIEW: process.env.VIEW || 'tp' });
    rows.push(...part); console.error(`${ch}: ${part.length} poses in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
  await browser.close();
  fs.writeFileSync(out, JSON.stringify(rows));
  // ---- summary
  const deg = (r) => { let a = r; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a * 180 / Math.PI; }, mm = (v) => v * 1000; const id = (r) => `${r.char}/${r.guitar}/${r.chord}`;
  const checks = {}; const add = (name, ok, value, who) => { const c = checks[name] || (checks[name] = { pass: 0, fail: 0, worst: [] }); if (ok) c.pass++; else c.fail++; c.worst.push([value, who, ok]); };
  for (const r of rows) {
    for (const f of r.fingers) { const who = `${id(r)} f${f.f + 1}`;
      if (!f.barre) { add('pad on target (<=2.5mm)', f.targetErr <= LIMITS.targetErr, mm(f.targetErr), who); add('pad across string (<=2.5mm)', Math.abs(f.across) <= LIMITS.across, Math.abs(mm(f.across)), who); add('pad inside fret space', f.padInSpace, Math.abs(f.padShare - 0.5), who); }
      add(f.barre ? 'barre touches its strings (gap<=1mm)' : 'skin touches string (gap<=1mm)', f.gap <= LIMITS.gap, mm(f.gap), who); add('press point inside fret space', f.inSpace, Math.max(...f.pressShare.map((u) => Math.abs(u - 0.5))), who);
      add('pad not sunk below string (>-1.5mm)', f.gapMin >= LIMITS.sink, -mm(f.gapMin), who);
      const [sp, kn, mi, en] = f.angles.map(deg); add('fretting finger joints in range', Math.abs(sp) <= LIMITS.spread + 0.5 && kn >= LIMITS.knuckle[0] - 0.5 && kn <= LIMITS.knuckle[1] + 0.5 && mi >= -0.5 && mi <= LIMITS.middle[1] + 0.5 && en >= -0.5 && en <= LIMITS.end[1] + 0.5, Math.max(Math.abs(sp) - LIMITS.spread, kn - 90, -15 - kn, mi - 110, -mi, en - 75, -en), who); }
    for (const f of r.idle) { const who = `${id(r)} f${f.f + 1}`; add('idle finger clears strings (>=4mm)', f.clear >= LIMITS.idleClear, -mm(f.clear), who); const [sp, kn, mi, en] = f.angles.map(deg); add('idle finger joints in range', Math.abs(sp) <= LIMITS.spread + 0.5 && kn >= -15.5 && kn <= 90.5 && mi >= -0.5 && mi <= 110.5 && en >= -0.5 && en <= 75.5, Math.max(Math.abs(sp) - LIMITS.spread, kn - 90, -15 - kn, mi - 110, -mi, en - 75, -en), who); }
    add('no skin >1mm inside guitar', r.pen <= LIMITS.pen, mm(r.pen), `${id(r)} slot${r.penSlot}`);
    add('wrist flexion <=65deg', Math.abs(deg(r.wristFlex)) <= LIMITS.wristFlex, Math.abs(deg(r.wristFlex)), id(r)); add('wrist deviation <=30deg', Math.abs(deg(r.wristDev)) <= LIMITS.wristDev, Math.abs(deg(r.wristDev)), id(r));
    add('digits do not interpenetrate (<=1mm)', r.overlap <= LIMITS.overlap, mm(r.overlap), `${id(r)} ${r.overlapPair}`);
    add('thumb pad under the neck touches it (gap<=1.5mm)', r.thumbGap === null || r.thumbGap <= LIMITS.thumbGap, mm(r.thumbGap || 0), id(r)); add('thumb rests on neck (any of it within 1.5mm)', r.thumbRest <= LIMITS.thumbGap, mm(r.thumbRest), id(r));
    add('arm reaches (wrist<=97% of arm)', r.reachShare <= 0.97, r.reachShare, id(r)); add('hand where the solver put it (<=0.5mm)', r.wristErr <= 0.0005, mm(r.wristErr), id(r));
    if (Number.isFinite(r.openClear)) add('open strings untouched (>=0mm)', r.openClear >= 0, -mm(r.openClear), id(r));
    if (Number.isFinite(r.mutedClear)) add('muted strings untouched (>=0mm)', r.mutedClear >= 0, -mm(r.mutedClear), id(r));
  }
  console.log(`poses: ${rows.length}`);
  const fb = rows.filter((r) => r.fellBack); console.log(`fell back to the simpler fingering (measured as such): ${fb.length}  ${fb.map(id).join(', ')}`);
  for (const [name, c] of Object.entries(checks)) { c.worst.sort((a, b) => b[0] - a[0]); console.log(`${c.fail === 0 ? 'PASS' : 'FAIL'} ${name.padEnd(42)} ${String(c.pass).padStart(5)} ok ${String(c.fail).padStart(4)} fail   worst: ${c.worst.slice(0, 4).map((w) => `${w[0].toFixed(2)} ${w[1]}`).join(' | ')}`); }
  const ms = rows.map((r) => r.solveMs).sort((a, b) => a - b); console.log(`first-play time per chord (includes one solve): median ${ms[ms.length >> 1].toFixed(1)} ms, p90 ${ms[Math.floor(ms.length * 0.9)].toFixed(1)} ms, max ${ms[ms.length - 1].toFixed(1)} ms`);
  // failures by guitar and by character
  const by = (key) => { const m = {}; for (const r of rows) { const k = r[key]; m[k] = m[k] || { poses: 0, bad: 0 }; m[k].poses++; const bad = r.fingers.some((f) => (!f.barre && f.targetErr > LIMITS.targetErr) || f.gap > LIMITS.gap) || r.pen > LIMITS.pen || r.overlap > LIMITS.overlap || r.thumbGap > LIMITS.thumbGap; if (bad) m[k].bad++; } return m; };
  console.log('poses with any contact/penetration/overlap/thumb failure by guitar:', JSON.stringify(by('guitar'))); console.log('... by character:', JSON.stringify(by('char')));
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)).slice(0, 5));
})().catch((e) => { console.error(e); process.exit(1); });
