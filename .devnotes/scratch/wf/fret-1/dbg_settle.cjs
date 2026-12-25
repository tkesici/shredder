const { openHarness } = require('./h.cjs');
(async () => {
  const charId = process.argv[3], guitarId = process.argv[4], name = process.argv[5], f = +process.argv[6];
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181, { chars: [charId] });
  for (const s of ['geo_page.js', 'fh_lib.js', 'measure_page.js']) await page.addScriptTag({ path: __dirname + '/' + s });
  const out = await page.evaluate(({ name, charId, guitarId, f }) => {
    const H = window.H, M = window.M, Q = window.Q, FG = H.FG; const ctx = M.make(charId, guitarId); const s = ctx.spec; const fh = M.fh(ctx); const log = [];
    const ch = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power].find((c) => c.name === name);
    const oFind = fh.findPadContact.bind(fh); fh.findPadContact = (d, o, dir) => { oFind(d, o, dir); if (o === f * 4) { const t = fh.tasks[f]; const last = fh.joints[f * 4 + 3].clone().sub(fh.joints[f * 4 + 2]).normalize(); log.push({ contact: fh.contactPoint.toArray().map(M.mm), target: t.contact.toArray().map(M.mm), goal: t.goal.toArray().map(M.mm), angles: Array.from(fh.angles.slice(o, o + 4)).map(M.deg), tipJ: fh.joints[f * 4 + 2].toArray().map(M.mm), lean: M.deg(Math.acos(-last.z)), tipTris: d.tipTriangles.length / 3, tipVerts: d.tipVertices.length }); } };
    const oSettle = fh.settlePad.bind(fh); fh.settlePad = (ff) => { if (ff === f) { const t = fh.tasks[f]; fh.reachFor(f, fh.toHand(t.goal, fh.localGoal)); fh.computeDigit(fh.hand.fingers[f], f * 4); fh.findContact(fh.hand.fingers[f], f * 4, fh.pressDirection); log.push({ before: 'vertex contact', contact: fh.contactPoint.toArray().map(M.mm), goal: t.goal.toArray().map(M.mm), angles: Array.from(fh.angles.slice(f * 4, f * 4 + 4)).map(M.deg) }); } oSettle(ff); };
    ctx.gc.triggerStrum('down', ch.frets); M.step(ctx, 1);
    return log;
  }, { name, charId, guitarId, f });
  for (const l of out) console.log(JSON.stringify(l));
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
