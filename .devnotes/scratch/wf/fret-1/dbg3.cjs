// Replays the measurement sequence for one character and dumps labelled residuals at chosen (guitar, chord) poses.
// node dbg3.cjs PORT char "bass:Dm,bass:F5"
const { openHarness } = require('./h.cjs');
(async () => {
  const charId = process.argv[3] || 'maya'; const want = (process.argv[4] || 'bass:Dm').split(',');
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181, { chars: [charId] });
  for (const s of ['geo_page.js', 'fh_lib.js', 'measure_page.js']) await page.addScriptTag({ path: __dirname + '/' + s });
  const out = await page.evaluate(async ({ charId, want }) => {
    const H = window.H, M = window.M, Q = window.Q; const guitars = ['strat', 'sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass']; const ctx = M.make(charId, guitars[0]); const fh = M.fh(ctx); const lines = [];
    const src = (await (await fetch('/src/game/FrettingHand.ts')).text()).split('\n');
    const label = () => { const st = new Error().stack.split('\n'); const m = /FrettingHand\.ts[^:]*:(\d+):/.exec(st[3] || ''); const ln = m ? +m[1] : 0; return (src[ln - 1] || '?').trim().replace(/^this\.push(Requirement|Preference)\(/, '').slice(0, 86); };
    const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power];
    for (const g of guitars) { if (g !== ctx.guitarId) M.setGuitar(ctx, g);
      for (const c of chords) { ctx.gc.triggerStrum('down', c.frets); M.step(ctx, 1);
        if (want.includes(g + ':' + c.name)) { const s = ctx.spec;
          const rec = []; const oR = fh.pushRequirement.bind(fh), oP = fh.pushPreference.bind(fh); const keepAngles = Array.from(fh.angles); const keepGoals = fh.tasks.map((t) => t.goal.clone());
          fh.pushRequirement = (v) => { rec.push(['R', v, label()]); oR(v); }; fh.pushPreference = (v) => { rec.push(['p', v, label()]); oP(v); };
          fh.wholeSkin = true; const cost = fh.evaluate(s); fh.wholeSkin = false; delete fh.pushRequirement; delete fh.pushPreference; fh.angles.set(keepAngles);
          lines.push(`== ${charId}/${g}/${c.name} cost ${cost.toFixed(1)} unmet ${fh.unmet.toFixed(1)} wrist ${JSON.stringify(fh.wrist.toArray().map(M.mm))} shoulder ${JSON.stringify(fh.shoulder.toArray().map(M.mm))} pole ${JSON.stringify(fh.pole.toArray().map((x) => +x.toFixed(2)))} swing ${M.deg(fh.elbowSwing)} thumbPlace ${fh.thumbPlace} finalists ${JSON.stringify(Array.from(fh.finalistCosts).map((x) => +x.toFixed(1)))}`);
          lines.push('  knuckles ' + JSON.stringify([0, 4, 8, 12].map((i) => fh.joints[i].toArray().map(M.mm))));
          lines.push('  tasks ' + fh.tasks.slice(0, 4).map((t, f) => `${'IMRL'[f]}:k${t.kind} fr${t.fret} c${t.course} [${t.contact.toArray().map(M.mm)}] goal [${keepGoals[f].toArray().map(M.mm)}]`).join(' '));
          lines.push('  angles ' + [0, 1, 2, 3, 4].map((d) => '[' + Array.from(fh.target.angles.slice(d * 4, d * 4 + 4)).map(M.deg).join(',') + ']').join(' '));
          for (const [k, v, l] of rec) if (Math.abs(v) > 0.3) lines.push(`   ${k} ${v.toFixed(2).padStart(8)}  ${l}`);
          M.step(ctx, 14); const r = Q.measure(ctx, c.frets); lines.push('  measured: ' + r.fingers.map((f) => `f${f.f + 1} targetErr ${M.mm(f.targetErr || 0)} gap ${M.mm(f.gap)}`).join(' | ') + ` thumbGap ${M.mm(r.thumbGap)}`);
        } else M.step(ctx, 14); } }
    return lines.join('\n');
  }, { charId, want });
  console.log(out);
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
