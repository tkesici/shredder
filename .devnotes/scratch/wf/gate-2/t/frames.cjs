// Where fingering solves fall among the frames of play.  usage: node frames.cjs PORT out.json
// Hand-stepped StageScene.update() at real-time frame spacing; every solve is logged with its hand, its frame and
// whether it was a background one (from prepareNext) or the fingering the frame needed.
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs');
(async () => {
  const port = +process.argv[2]; const outFile = process.argv[3];
  const { browser, page, errors, bootMs } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await page.addScriptTag({ path: '/tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/t/compat.js' });
  await page.evaluate(async () => {
    const sh = window.__shredder; const s = sh.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false;
    const mod = await import('/src/theory/chords.ts'); const chords = [...mod.CHORD_BANKS.open, ...mod.CHORD_BANKS.power];
    const F = (window.F = { log: [], frame: 0, background: false });
    const hands = () => ({ lead: s.guitarist.hold.frettingHand, pov: s.povViewmodel.frettingHand, bass: s.bassistHold.frettingHand });
    F.hands = hands;
    F.patch = () => { for (const [name, h] of Object.entries(hands())) { if (h.__patched) continue; h.__patched = true;
      const solve = h.solve.bind(h); h.solve = (...a) => { const t = performance.now(); const r = solve(...a); F.log.push({ hand: name, frame: F.frame, ms: +(performance.now() - t).toFixed(1), background: F.background }); return r; };
      if (h.prepareNext) { const pn = h.prepareNext.bind(h); h.prepareNext = (...a) => { F.background = true; try { return pn(...a); } finally { F.background = false; } }; }
      else { // trunk before the fix: announced solves run inside update's while loop; tell them apart by the fingering asked for
      }
    } };
    F.patch();
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    /** Runs `n` frames `frameMs` apart; a hit every `hitEvery` frames (0: none) cycling through the chords from `chord0`. */
    F.run = async (label, n, frameMs, hitEvery, chord0) => {
      F.patch(); const start = F.frame; const frames = []; let k = chord0 || 0; const t00 = performance.now();
      for (let i = 0; i < n; i++) {
        const due = t00 + i * frameMs; while (performance.now() < due) await sleep(Math.max(0, Math.min(4, due - performance.now())));
        let hit = false; if (hitEvery && i % hitEvery === 0) { s.triggerGuitarHit('down', chords[k % chords.length].frets); k++; hit = true; }
        s.hype = 0.3; s.beatPulse = 0; const a = performance.now(); s.update(1 / 60); const ms = performance.now() - a;
        const h = hands(); const changing = (s.cameraMode === 1 ? h.pov : h.lead).changeProgress < 1;
        frames.push({ ms: +ms.toFixed(2), hit, changing }); F.frame++;
      }
      const solves = F.log.filter((e) => e.frame >= start && e.frame < start + n).map((e) => ({ ...e, frame: e.frame - start }));
      const solveFrames = [...new Set(solves.map((e) => e.frame))].sort((a, b) => a - b);
      let run = 0, maxRun = 0, minGap = Infinity; for (let i = 0; i < solveFrames.length; i++) { run = i > 0 && solveFrames[i] === solveFrames[i - 1] + 1 ? run + 1 : 1; maxRun = Math.max(maxRun, run); if (i > 0) minGap = Math.min(minGap, solveFrames[i] - solveFrames[i - 1]); }
      const bg = solves.filter((e) => e.background);
      const quiet = frames.filter((f, i) => !solveFrames.includes(i)).map((f) => f.ms).sort((a, b) => a - b);
      return { label, frames: n, frameMs, hitEvery, solves: solves.length, byHand: { lead: solves.filter((e) => e.hand === 'lead').length, pov: solves.filter((e) => e.hand === 'pov').length, bass: solves.filter((e) => e.hand === 'bass').length },
        background: bg.length, neededNow: solves.length - bg.length,
        backgroundOnHitFrame: bg.filter((e) => frames[e.frame].hit).length, backgroundWhileChanging: bg.filter((e) => frames[e.frame].changing).length,
        neededOnHitFrame: solves.filter((e) => !e.background && frames[e.frame].hit).length,
        solveFramesN: solveFrames.length, maxConsecutiveSolveFrames: maxRun, minGapFrames: Number.isFinite(minGap) ? minGap : null,
        worstFrameMs: Math.max(...frames.map((f) => f.ms)), worstSolveMs: solves.length ? Math.max(...solves.map((e) => e.ms)) : 0, meanSolveMs: solves.length ? +(solves.reduce((p, e) => p + e.ms, 0) / solves.length).toFixed(1) : 0,
        quietMean: +(quiet.reduce((p, c) => p + c, 0) / quiet.length).toFixed(2), quietP95: quiet[Math.floor(quiet.length * 0.95)],
        left: Object.fromEntries(Object.entries(hands()).map(([k, h]) => [k, window.__q(h)])),
        solveFrames: solveFrames.join(' '), series: frames.map((f) => (f.hit ? 'H' : '') + f.ms.toFixed(1)).join(' ') };
    };
    F.guitar = (id) => document.querySelector(`[data-stage-guitar="${id}"]`).click();
    F.cam = (c) => document.querySelector(`[data-cam="${c}"]`).click();
  });
  const res = { port, bootMs, scenarios: [] };
  const run = async (pre, ...args) => { const r = await page.evaluate(async ({ pre, args }) => { if (pre) new Function('F', pre)(window.F); return window.F.run(...args); }, { pre, args }); res.scenarios.push(r); const { series, solveFrames, ...brief } = r; console.log(JSON.stringify(brief)); console.log('   solve frames:', solveFrames); return r; };
  await run(null, 'A third person, just entered, idle', 240, 16.7, 0, 0);
  await run("F.guitar('sunburst')", 'B third person, guitar switch, a hit every 20 frames', 300, 16.7, 20, 0);
  await run("F.cam(1)", 'C switch to first person, idle', 180, 16.7, 0, 0);
  await run("F.guitar('ibanez')", 'D first person, guitar switch, a hit every 20 frames', 300, 16.7, 20, 0);
  await run("F.guitar('acoustic')", 'E first person, guitar switch, idle', 300, 16.7, 0, 0);
  await run("F.guitar('bass')", 'F first person, guitar switch to bass, a hit every 12 frames (200 ms)', 300, 16.7, 12, 0);
  await run("F.guitar('classical'); F.cam(0)", 'G third person, guitar switch, slow frames (50 ms), a hit every 8 frames', 160, 50, 8, 0);
  res.errors = errors.filter((e) => !/404/.test(e)).slice(0, 5); if (res.errors.length) console.log('errors', res.errors);
  fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
