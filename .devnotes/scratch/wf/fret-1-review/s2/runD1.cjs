// Why does a finger take the straightening detour? + frame strips of such changes. usage: node runD1.cjs PORT char outDir
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs'); const path = require('path');
const R = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review';
(async () => {
  const port = +process.argv[2]; const char = process.argv[3]; const outDir = process.argv[4]; fs.mkdirSync(outDir, { recursive: true });
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char, guitar: 'strat', cam: 2, settleMs: 1000 });
  await page.addScriptTag({ path: R + '/rv_page.js' }); await page.evaluate(() => window.RV.init());
  await page.addScriptTag({ path: R + '/s2/rv3_page.js' }); await page.addScriptTag({ path: R + '/s2/rv4_page.js' });
  const cases = [['pov', 'E', 'Am', 0, 'povz'], ['pov', 'E', 'B7', 0, 'povz'], ['lead', 'A', 'F', 2, 'nut'], ['lead', 'A', 'G', 1, 'sh']];
  for (const [kind, from, to, digit, view] of cases) {
    const res = await page.evaluate(({ kind, from, to, digit }) => {
      const RV = window.RV, X = window.X; X.instrument(); X.fakeClock(true); const T = RV.THREE;
      RV.setCam(kind === 'pov' ? 1 : 2); X.steps(3); X.drain(kind, 4000);
      const chords = RV.chordList(); const A = chords.find((c) => c.name === from), B = chords.find((c) => c.name === to);
      RV.s.triggerGuitarHit('down', A.frets); X.steps(40);
      const ctx = RV.ctx(kind); const fh = ctx.fh; const spec = ctx.spec;
      // the placement the hand will change to (cached), without starting the change
      const FGm = RV.FGm; const fingB = RV.fingeringOn(spec, B.frets); const toP = fh.placements.get(fingB); if (!toP) return { error: 'target not cached' };
      const DEG = Math.PI / 180;
      const FD = [[-4.5, 2.7], [-9, 5.4], [-15, 9], [-22, 13], [-30, 18], [-25, -25], [-40, -45], [10, 35], [25, 55], [-10, 70]];
      const CP = [0.15, 0.3, 0.5, 0.7, 0.85]; const smooth = (t) => t * t * (3 - 2 * t); const clampf = (v, a, b) => Math.max(a, Math.min(b, v));
      const from0 = { wrist: fh.current.wrist.clone(), rotation: fh.current.rotation.clone(), angles: Float32Array.from(fh.current.angles) };
      const d = digit; const o = d * 4; const finger = fh.hand.fingers[d]; const table = [];
      for (let detour = 0; detour < FD.length; detour++) {
        const row = { detour, cp: [] }; let room = Infinity;
        for (const progress of CP) {
          const eased = smooth(progress), swell = Math.sin(Math.PI * progress);
          fh.wrist.lerpVectors(from0.wrist, toP.wrist, eased); fh.rotation.slerpQuaternions(from0.rotation, toP.rotation, eased);
          for (let k = 0; k < 4; k++) fh.angles[o + k] = from0.angles[o + k] + (toP.angles[o + k] - from0.angles[o + k]) * eased;
          fh.angles[o + 1] = clampf(fh.angles[o + 1] + FD[detour][0] * DEG * swell, -15 * DEG, 90 * DEG); fh.angles[o + 2] = clampf(fh.angles[o + 2] + FD[detour][1] * DEG * swell, 0, 110 * DEG);
          fh.frameHand(); fh.computeDigit(finger, o);
          const over = fh.skinClearance(spec, d) - 0.001; const depth = fh.skinDepthInNeck(spec, finger);
          row.cp.push([+(over * 1000).toFixed(2), +(depth * 1000).toFixed(2)]); room = Math.min(room, over, -depth);
        }
        row.room = +(room * 1000).toFixed(2); table.push(row);
      }
      // the end poses' own clearance by the solver's measure
      const ends = [];
      for (const P of [from0, toP]) { fh.wrist.copy(P.wrist); fh.rotation.copy(P.rotation); for (let k = 0; k < 20; k++) fh.angles[k] = P.angles[k]; fh.frameHand(); fh.computeDigit(finger, o); ends.push([+(fh.skinClearance(spec, d) * 1000).toFixed(2), +(fh.skinDepthInNeck(spec, finger) * 1000).toFixed(2)]); }
      return { table, ends };
    }, { kind, from, to, digit }).catch((e) => ({ error: String(e) }));
    console.log(`\n${kind} ${from}>${to} digit ${digit}:`, res.error ? res.error : `end poses [clearance over strings, depth in neck] mm: from ${JSON.stringify(res.ends[0])} to ${JSON.stringify(res.ends[1])}`);
    if (res.table) for (const r of res.table) console.log(`  detour ${r.detour}: room ${r.room} mm; per checkpoint [overStrings-1mm, depthInNeck] ${JSON.stringify(r.cp)}`);
    // frame strip of the real change
    const frames = await page.evaluate(({ kind, from, to, view }) => {
      const RV = window.RV, X = window.X; const chords = RV.chordList(); const A = chords.find((c) => c.name === from), B = chords.find((c) => c.name === to);
      RV.s.triggerGuitarHit('down', A.frets); X.steps(40); const imgs = [RV.view(kind, view)];
      RV.s.triggerGuitarHit('down', B.frets); const ctx = RV.ctx(kind); let n = 0;
      do { X.step(1 / 60); imgs.push(RV.view(kind, view)); n++; } while (ctx.fh.changeProgress < 1 && n < 12);
      return { imgs, detours: Array.from(ctx.fh.detours), drop: ctx.fh.handDrop };
    }, { kind, from, to, view });
    frames.imgs.forEach((d, i) => fs.writeFileSync(path.join(outDir, `${char}_${kind}_${from}_${to}_${String(i).padStart(2, '0')}.jpg`), Buffer.from(d.split(',')[1], 'base64')));
    console.log(`  strip: ${frames.imgs.length} frames, detours ${frames.detours}, drop ${frames.drop}`);
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
