// Chord changes on the lead (harness, skinned mesh, dt 1/60): how high moving fingertips rise beyond both end poses,
// joint steps per frame, detours chosen, duration. usage: node changes.cjs PORT char guitar [open|power|cross|all]
const { openHarness } = require('./h.cjs'); const fs = require('fs');
(async () => {
  const [port, ch, g, sel = 'all', outFile] = [+process.argv[2], process.argv[3], process.argv[4], process.argv[5], process.argv[6]];
  const { browser, page, errors } = await openHarness(port, { chars: [ch] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(({ ch, g, sel }) => {
    const H = window.H, M = window.M, FG = H.FG; const ctx = M.make(ch, g); const s = ctx.spec; const fh = M.fh(ctx);
    const open = H.chords.CHORD_BANKS.open, power = H.chords.CHORD_BANKS.power; const pairs = [];
    const add = (A, B) => { for (const a of A) for (const b of B) if (a !== b) pairs.push([a, b]); };
    if (sel === 'open' || sel === 'all') add(open, open); if (sel === 'power' || sel === 'all') add(power, power);
    if (sel === 'cross' || sel === 'all') for (let i = 0; i < 10; i++) { pairs.push([open[i], power[i]]); pairs.push([power[(i + 3) % 10], open[i]]); }
    const thick = Math.max(...s.stringRadii);
    // per finger: lowest distal-phalanx skin above the string tops (guitar space), and the bone angles
    const state = () => { M.skin(ctx); const tips = [Infinity, Infinity, Infinity, Infinity]; for (const sk of ctx.skin) for (let i = 0; i < sk.verts.length; i++) { const sl = sk.slots[i]; if (sl > 11 || sl % 3 !== 2) continue; const f = (sl - 2) / 3; const h = sk.pos[i * 3 + 2] - FG.stringPlaneZ(s, sk.pos[i * 3]) - 2 * thick; if (h < tips[f]) tips[f] = h; } return { tips, angles: M.digits(ctx).slice(0, 4).map((d) => d.angles) }; };
    for (const c of [...open, ...power]) M.play(ctx, c.frets, 12);   // everything worked out first
    const rows = [];
    for (const [a, b] of pairs) {
      M.play(ctx, a.frets, 16); const start = state(); ctx.gc.triggerStrum('down', b.frets);
      const frames = []; let n = 0; for (let i = 0; i < 14; i++) { M.step(ctx, 1); frames.push(state()); if (fh.changeProgress < 1) n = i + 2; }
      const detours = [...fh.detours]; const end = frames[frames.length - 1]; const fingers = [];
      for (let f = 0; f < 4; f++) { const moved = Math.max(...end.angles[f].map((v, k) => Math.abs(v - start.angles[f][k]))) > 0.1 || Math.abs(end.tips[f] - start.tips[f]) > 0.002; let peak = -Infinity, step = 0, prev = start;
        for (const fr of frames) { peak = Math.max(peak, fr.tips[f]); for (let k = 0; k < 4; k++) step = Math.max(step, Math.abs(fr.angles[f][k] - prev.angles[f][k])); prev = fr; }
        fingers.push({ f, moved, detour: detours[f], rise: peak - Math.max(start.tips[f], end.tips[f]), start: start.tips[f], end: end.tips[f], peak, step }); }
      rows.push({ from: a.name, to: b.name, frames: n, fingers, drop: fh.handDrop });
    }
    return rows;
  }, { ch, g, sel });
  if (outFile) fs.writeFileSync(outFile, JSON.stringify(out));
  const mm = (v) => (v * 1000).toFixed(1); const fingers = out.flatMap((r) => r.fingers.filter((x) => x.detour >= 0).map((x) => ({ ...x, who: `${r.from}>${r.to} f${x.f + 1}` })));
  const over = (t) => fingers.filter((x) => x.rise > t).length; const hist = {}; for (const x of fingers) hist[x.detour] = (hist[x.detour] || 0) + 1;
  fingers.sort((a, b) => b.rise - a.rise); const rises = fingers.map((x) => x.rise).sort((a, b) => a - b);
  console.log(`${ch}/${g}/${sel} port ${port}: ${out.length} changes, ${fingers.length} moving fingers | rise beyond both ends >30mm: ${over(0.03)}, >20mm: ${over(0.02)}, >15mm: ${over(0.015)} | median rise ${mm(rises[rises.length >> 1])} p90 ${mm(rises[Math.floor(rises.length * 0.9)])} max ${mm(rises[rises.length - 1])} mm`);
  console.log(`  detours chosen: ${JSON.stringify(hist)} | frames per change: ${Math.min(...out.map((r) => r.frames))}-${Math.max(...out.map((r) => r.frames))} | largest joint step ${(Math.max(...fingers.map((x) => x.step)) * 180 / Math.PI).toFixed(0)} deg | hand drops used: ${out.filter((r) => r.drop > 0).length}`);
  console.log('  worst: ' + fingers.slice(0, 6).map((x) => `${x.who} d${x.detour} ${mm(x.start)}>${mm(x.peak)}>${mm(x.end)}`).join(' | '));
  console.log('  lowest lift of a moving fingertip that changes place: ' + mm(Math.min(...fingers.filter((x) => Math.abs(x.end - x.start) < 0.002).map((x) => x.rise))) + ' mm');
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)).slice(0, 3));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
