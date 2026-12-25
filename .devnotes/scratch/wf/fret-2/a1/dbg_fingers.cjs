// Joint positions, angles and girths of the fingers of one solved chord (lead stance, harness).  node dbg_fingers.cjs PORT char guitar chord
const { openHarness } = require('./h.cjs');
(async () => {
  const charId = process.argv[3], guitarId = process.argv[4], name = process.argv[5];
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5183, { chars: [charId] });
  for (const s of ['geo_page.js', 'fh_lib.js', 'measure_page.js']) await page.addScriptTag({ path: __dirname + '/' + s });
  const out = await page.evaluate(({ name, charId, guitarId }) => {
    const H = window.H, M = window.M; const ctx = M.make(charId, guitarId); const spec = ctx.spec; const fh = M.fh(ctx); const DEG = Math.PI / 180; const mm = (v) => +(v * 1000).toFixed(1);
    const ch = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power].find((c) => c.name === name);
    ctx.gc.triggerStrum('down', ch.frets); M.step(ctx, 1);
    const pl = fh.placements.get(M.fingering(ctx));
    fh.wrist.copy(pl.wrist); fh.rotation.copy(pl.rotation); fh.angles.set(pl.angles); fh.inverse.copy(fh.rotation).invert();
    const res = { unit: fh.unit, wrist: pl.wrist.toArray().map(mm), fret2: [mm(H.FG.fretWireX(spec, 1)), mm(H.FG.fretWireX(spec, 2))], strings: [0, 1, 2, 3, 4, 5].map((c) => mm(H.FG.courseY(spec, c, H.FG.fretWireX(spec, 2)))), boardZ: mm(H.FG.fretboardZ(spec, H.FG.fretWireX(spec, 2), spec.neckCenterY)), fingers: [] };
    for (let d = 0; d < 4; d++) { const finger = fh.hand.fingers[d]; fh.computeDigit(finger, d * 4);
      res.fingers.push({ d, task: fh.tasks[d].kind + '@f' + fh.tasks[d].fret + 'c' + fh.tasks[d].course, angles: Array.from(pl.angles.slice(d * 4, d * 4 + 4)).map((a) => +(a / DEG).toFixed(0)), joints: [0, 1, 2, 3].map((j) => fh.joints[d * 4 + j].toArray().map(mm)), hinge: fh.hinges[d].toArray().map((v) => +v.toFixed(2)),
        halfWidths: finger.halfWidths.map((v) => mm(v * fh.unit)), radii: finger.radii.map((v) => mm(v * fh.unit)), flesh: finger.fleshOffsets.map((v) => mm(v * fh.unit)), lengths: [...finger.chain.lengths.slice(0, 2), finger.tipLength].map((v) => mm(v * fh.unit)), tipRadius: mm(finger.tipRadius * fh.unit) }); }
    res.overlaps = [[0, 1], [1, 2], [2, 3]].map(([a, b]) => mm(fh.fingerOverlap(a, b)));
    return res;
  }, { name, charId, guitarId });
  console.log(JSON.stringify(out).replace(/\{"d"/g, '\n {"d"').replace(/"overlaps"/, '\n"overlaps"'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
