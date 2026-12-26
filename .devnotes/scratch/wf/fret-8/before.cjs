// A chord played before its grip is prepared: frames until the hand starts its change, and search ms per frame (60 fps paced, no rendering).
// usage: node before.cjs PORT label [cam]
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const port = +process.argv[2]; const label = process.argv[3] || String(port); const cam = +(process.argv[4] || 0);
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 2, settleMs: 1000 });
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden') && !document.querySelector('.is-loading'), null, { timeout: 240000 });
  const trials = JSON.parse(process.env.TRIALS || '[["sunburst","G5 (High)"],["ibanez","C5"],["acoustic","A5"],["12string","E5"],["classical","C"],["strat","D5"]]');
  // load every guitar once so that a click applies it at once
  for (const [g] of trials) { await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), g); await page.waitForFunction((g) => { const sh = window.__shredder; return sh.assets.allGuitars.has(g) && sh.stageScene.guitarist.guitarSpec === sh.assets.allGuitars.get(g).spec && !document.querySelector('.is-loading'); }, g, { timeout: 240000 }); }
  await page.evaluate((c) => document.querySelector(`[data-cam="${c}"]`).click(), cam); await page.waitForTimeout(500);
  await page.evaluate((p) => { window.__PROF = p[0]; window.__TRACE = p[1]; }, [!!process.env.PROF, !!process.env.TRACE]);
  const res = await page.evaluate(async (trials) => {
    const sh = window.__shredder; const s = sh.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false;
    const mod = await import('/src/theory/chords.ts'); const chords = [...mod.CHORD_BANKS.open, ...mod.CHORD_BANKS.power];
    const lead = () => s.guitarist.hold.frettingHand; const h = lead();
    let spent = 0; const name = h.searchFor ? 'searchFor' : 'solve'; const orig = h[name].bind(h); h[name] = (...a) => { const t = performance.now(); h.__depth = (h.__depth || 0) + 1; try { return orig(...a); } finally { if (--h.__depth === 0) spent += performance.now() - t; } };
    const sleepTo = (t) => new Promise((r) => setTimeout(r, Math.max(0, t - performance.now())));
    const run = async (max, until) => { const rows = []; let next = performance.now(); for (let i = 0; i < max; i++) { spent = 0; const t = performance.now(); s.update(1 / 60); rows.push([+spent.toFixed(2), +(performance.now() - t).toFixed(2)]); if (until && until(i)) break; next += 1000 / 60; await sleepTo(next); } return rows; };
    const acc = {}; const proto = Object.getPrototypeOf(h);
    const wrapGen = (n) => { const o = proto[n]; proto[n] = function* (...a) { const g = o.apply(this, a); for (;;) { const t = performance.now(); const r = g.next(); acc[n] = (acc[n] || 0) + performance.now() - t; if (r.done) return r.value; yield; } }; };
    const wrapFn = (n) => { const o = proto[n]; proto[n] = function (...a) { const t = performance.now(); try { return o.apply(this, a); } finally { acc[n] = (acc[n] || 0) + performance.now() - t; } }; };
    if (window.__PROF) for (const n of ['findGrip', 'refine', 'hoverFinger', 'placeThumb', 'evaluate', 'detourFor', 'handDropFor']) { if (!proto[n]) continue; if (proto[n].constructor.name === 'GeneratorFunction') wrapGen(n); else wrapFn(n); }
    const out = [];
    for (const [g, cn] of trials) {
      sh.stageScene.setGuitar ? 0 : 0; document.querySelector(`[data-stage-guitar="${g}"]`).click(); await new Promise((r) => setTimeout(r, 200));
      const ok = s.guitarist.guitarSpec === sh.assets.allGuitars.get(g).spec;
      await run(3);
      const c = chords.find((x) => x.name === cn); const before = lead().target; s.guitarist.triggerStrum('down', c.frets); let startAt = -1; let fullAt = -1; let firstTarget = null; let prevA = Array.from(lead().current.angles); let maxStep = 0, stepAtFull = 0;
      const trace = []; const nm = (f) => f ? (f.placements ? f.placements.map((p) => p.fret).join('') : '?') : 'idle'; const rows = await run(window.__TRACE ? 14 : 90, (i) => { if (window.__TRACE) { const L = lead(); const se = L.searching; trace.push([i, se ? `${se.quick ? 'Q' : 'F'}${se.asked ? 'a' : ''}:${nm(se.fingering)}:${se.stance === L.quickGrip?.stance ? 'qs' : 'os'}` : '-', L.quickGrip ? `qg:${nm(L.quickGrip.fingering)}:${L.quickGrip.placement ? 'P' : 'null'}` : 'noqg', L.quickBorrowedFrom ? (L.quickBorrowed ? 'B' : 'Bnull') : 'noB', L.ahead]); } const ca = lead().current.angles; let st = 0; for (let k = 0; k < 20; k++) st = Math.max(st, Math.abs(ca[k] - prevA[k])); prevA = Array.from(ca); st *= 57.3; maxStep = Math.max(maxStep, st); const t = lead().target; if (startAt < 0 && t && t !== before) { startAt = i; firstTarget = t; } if (startAt >= 0 && fullAt < 0 && t !== firstTarget) fullAt = i; const known = [...lead().memories.values()].some((m) => m.held.get(lead().asked) === t); if (startAt >= 0 && known && fullAt < 0) fullAt = i; if (i === fullAt + 1) stepAtFull = st; return fullAt >= 0 && i > fullAt + 1; });
      const sm = rows.map((r) => r[0]); const prof = Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, +v.toFixed(1)])); for (const k in acc) acc[k] = 0;
      out.push({ g, chord: cn, applied: ok, startsAfterFrames: startAt, fullGripAfterFrames: fullAt, searchMaxMs: Math.max(...sm), searchFirst: sm.slice(0, 6), updateMax: Math.max(...rows.map((r) => r[1])), maxStepDeg: +maxStep.toFixed(1), trace, stepAfterFull: +stepAtFull.toFixed(1), prof });
    }
    return out;
  }, trials);
  for (const r of res) console.log(label, JSON.stringify(r));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
