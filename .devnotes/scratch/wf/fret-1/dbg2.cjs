// Labelled residuals of the solved pose: node dbg2.cjs PORT char guitar "A,F" [all]
const { openHarness } = require('./h.cjs');
(async () => {
  const charId = process.argv[3] || 'alex', guitarId = process.argv[4] || 'strat'; const names = (process.argv[5] || 'A').split(','); const showAll = !!process.argv[6];
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181, { chars: [charId] });
  await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(async ({ names, charId, guitarId, showAll }) => {
    const H = window.H, M = window.M; const ctx = M.make(charId, guitarId); const s = ctx.spec; const fh = M.fh(ctx); const lines = [];
    const src = (await (await fetch('/src/game/FrettingHand.ts')).text()).split('\n');
    const label = () => { const st = new Error().stack.split('\n'); const m = /FrettingHand\.ts[^:]*:(\d+):/.exec(st[3] || ''); const ln = m ? +m[1] : 0; return (src[ln - 1] || '?').trim().replace(/^this\.push(Requirement|Preference)\(/, '').slice(0, 86); };
    for (const name of names) {
      const ch = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power].find((c) => c.name === name);
      fh.placements.clear(); ctx.gc.triggerStrum('down', ch.frets); M.step(ctx, 1);
      const rec = []; const oR = fh.pushRequirement.bind(fh), oP = fh.pushPreference.bind(fh);
      fh.pushRequirement = (v) => { rec.push(['R', v, label()]); oR(v); }; fh.pushPreference = (v) => { rec.push(['p', v, label()]); oP(v); };
      fh.wholeSkin = true; const cost = fh.evaluate(s); fh.wholeSkin = false; delete fh.pushRequirement; delete fh.pushPreference;
      const F = fh.arm.handFingerAxis.clone().applyQuaternion(fh.rotation).toArray().map((x) => +x.toFixed(2)), P = fh.arm.handPalmAxis.clone().applyQuaternion(fh.rotation).toArray().map((x) => +x.toFixed(2));
      lines.push(`== ${charId}/${guitarId}/${name} cost ${cost.toFixed(1)} unmet ${fh.unmet.toFixed(1)} F ${JSON.stringify(F)} P ${JSON.stringify(P)} wrist ${JSON.stringify(fh.wrist.toArray().map(M.mm))} swing ${M.deg(fh.elbowSwing)} thumbPlace ${fh.thumbPlace}`);
      lines.push('  knuckles ' + JSON.stringify([0, 4, 8, 12].map((i) => fh.joints[i].toArray().map(M.mm))) + ' edgeY ' + M.mm(s.neckCenterY - H.FG.neckHalfWidth(s, fh.joints[0].x)) + ' boardZ ' + M.mm(H.FG.fretboardZ(s, fh.joints[0].x, s.neckCenterY)));
      lines.push('  tasks ' + fh.tasks.slice(0, 4).map((t, f) => `${'IMRL'[f]}:k${t.kind} fr${t.fret} c${t.course} [${t.contact.toArray().map(M.mm)}]`).join(' '));
      lines.push('  angles ' + [0, 1, 2, 3, 4].map((d) => '[' + Array.from(fh.target.angles.slice(d * 4, d * 4 + 4)).map(M.deg).join(',') + ']').join(' '));
      for (const [k, v, l] of rec) if (showAll || Math.abs(v) > 0.3) lines.push(`   ${k} ${v.toFixed(2).padStart(8)}  ${l}`);
    }
    return lines.join('\n');
  }, { names, charId, guitarId, showAll });
  console.log(out);
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
