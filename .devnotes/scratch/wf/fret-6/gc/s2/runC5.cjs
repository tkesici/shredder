// Chord changes: timing, lift, popping, neck/strings on the way. usage: node runC.cjs PORT char "guitar:kind:pairs" ... out.json
// pairs: all | open | power | cross (open->power and back, 40)
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs'); const fs = require('fs');
const R = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/gc';
(async () => {
  const port = +process.argv[2]; const char = process.argv[3]; const outFile = process.argv[process.argv.length - 1]; const plans = process.argv.slice(4, -1);
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char, guitar: 'strat', cam: 2, settleMs: 1000 });
  for (const f of ['/rv_page.js']) await page.addScriptTag({ path: R + f }); await page.evaluate(() => window.RV.init());
  await page.addScriptTag({ path: R + '/s2/rv3_page.js' }); await page.addScriptTag({ path: R + '/s2/rv4_page.js' });
  const all = [];
  for (const plan of plans) {
    const [guitar, kind, pairsSel] = plan.split(':'); const t0 = Date.now();
    const res = await page.evaluate(({ guitar, kind, pairsSel }) => {
      const RV = window.RV, X = window.X; X.instrument(); X.fakeClock(true);
      RV.setCam(kind === 'pov' ? 1 : 2); RV.setGuitar(guitar); X.steps(3); const drained = X.drain(kind, 4000);
      const chords = RV.chordList(); const open = chords.slice(0, 10), power = chords.slice(10); const pairs = [];
      const add = (A, B) => { for (const a of A) for (const b of B) if (a !== b) pairs.push([a, b]); };
      if (pairsSel === 'all') add(chords, chords); else if (pairsSel === 'open') add(open, open); else if (pairsSel === 'power') add(power, power); else if (pairsSel === 'cross') { for (let i = 0; i < 10; i++) { pairs.push([open[i], power[i]]); pairs.push([power[(i + 3) % 10], open[i]]); } }
      const rows = [];
      for (const [a, b] of pairs) { const r = X.change(kind, a.frets, b.frets, 1 / 60); r.from = a.name; r.to = b.name; rows.push(r); }
      // frame-rate independence on three changes
      const fr = []; for (const [an, bn] of [['E', 'F'], ['F5', 'G5 (High)'], ['A', 'D']]) { const a = chords.find((c) => c.name === an), b = chords.find((c) => c.name === bn); const row = { pair: an + '>' + bn }; for (const hz of [30, 60, 144, 240]) { const r = X.change(kind, a.frets, b.frets, 1 / hz); row[hz] = r.seconds; row.cs = r.changeSeconds; } fr.push(row); }
      return { rows, fr, drained };
    }, { guitar, kind, pairsSel });
    for (const r of res.rows) { r.char = char; r.guitar = guitar; r.kind = kind; all.push(r); }
    console.log(`${char}/${guitar}/${kind}/${pairsSel}: ${res.rows.length} changes in ${((Date.now() - t0) / 1000).toFixed(1)} s; drained in ${res.drained} frames; frame-rate: ${JSON.stringify(res.fr)}`);
  }
  fs.writeFileSync(outFile, JSON.stringify(all));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
