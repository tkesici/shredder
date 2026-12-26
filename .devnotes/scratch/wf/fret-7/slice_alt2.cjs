// Two chords not yet known asked in turn, faster than one search takes, right after a guitar change (real page, paced updates).
// usage: node slice_alt.cjs PORT tag
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-7/lib5.cjs');
(async () => {
  const port = +process.argv[2]; const tag = process.argv[3] || 'now';
  process.env.LIB5_CHARS = 'alex'; process.env.LIB5_GUITARS = 'strat';
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 2500 });
  const res = await page.evaluate(async () => {
    const sh = window.__shredder; const s = sh.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false;
    const mod = await import('/src/theory/chords.ts'); const chords = [...mod.CHORD_BANKS.open, ...mod.CHORD_BANKS.power];
    const lead = () => s.guitarist.hold.frettingHand;
    let spent = 0; const patch = () => { const h = lead(); if (h.__timed) return; h.__timed = true; const name = h.searchFor ? 'searchFor' : 'solve'; const orig = h[name].bind(h); h[name] = (...a) => { const t = performance.now(); h.__depth = (h.__depth || 0) + 1; try { return orig(...a); } finally { if (--h.__depth === 0) spent += performance.now() - t; } }; };
    const sleepTo = (t) => new Promise((r) => setTimeout(r, Math.max(0, t - performance.now())));
    const run = async (n, fps) => { const rows = []; let next = performance.now(); for (let i = 0; i < n; i++) { patch(); spent = 0; s.update(1 / fps); rows.push(spent); next += 1000 / fps; await sleepTo(next); } return rows; };
    const known = (f) => !!f && [...lead().memories.values()].some((m) => m.held.has(f));
    const out = {};
    // old: the hand gives up a search under way for another grip (forced by setting the guard that skips the finishing)
    document.querySelector('[data-stage-guitar="classical"]').click();
    for (let w = 0; w < 600 && !(sh.assets.allGuitars.has('classical') && s.guitarist.guitarSpec === sh.assets.allGuitars.get('classical').spec); w++) await new Promise((r) => setTimeout(r, 100));
    await run(30, 60);
    for (const [guitar, every, fps, old] of [['classical', 4, 60, false], ['classical', 4, 60, true], ['classical', 2, 60, false], ['classical', 2, 60, true], ['classical', 3, 20, false], ['classical', 3, 20, true], ['classical', 1, 20, false], ['classical', 1, 20, true]]) {
      const h = lead(); h.memories.clear(); h.spec = null; h.finishingSearch = old;
      // A third chord is shown first (found at once: the hand has nothing to show yet), so that both chords asked for in turn are unknown.
      s.guitarist.triggerStrum('down', chords[0].frets); await run(3, fps);
      const a = chords[19], b = chords[16]; const f = {}; let frames = 0, bothAt = -1, firstAt = {}, maxMs = 0;
      for (let k = 0; k < 75 && bothAt < 0; k++) {
        const c = k % 2 ? b : a; s.guitarist.triggerStrum('down', c.frets);
        const rows = await run(every, fps); frames += every; maxMs = Math.max(maxMs, ...rows);
        if (!f[c.name]) f[c.name] = lead().asked;
        for (const x of [a, b]) if (firstAt[x.name] === undefined && known(f[x.name])) firstAt[x.name] = frames;
        if (known(f[a.name]) && known(f[b.name])) bothAt = frames;
      }
      out[`${guitar}_every${every}_${fps}fps${old ? '_OLD' : ''}`] = { chords: [a.name, b.name], knownAfterFrames: firstAt, bothKnownAfterFrames: bothAt < 0 ? `not within ${frames}` : bothAt, searchMaxMs: +maxMs.toFixed(2) };
    }
    return out;
  });
  for (const [k, v] of Object.entries(res)) console.log(tag, k, JSON.stringify(v));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
