// Rhythm-mode plumbing with the stage's render loop paused (as S/logic_test.cjs does), so the main thread can hit notes in time.
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const port = +process.argv[2];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 2, settleMs: 1500 });
  await page.evaluate(async () => { const F = await import('/src/theory/fingering.ts'); const H = await import('/src/game/FrettingHand.ts'); window.T = { F, H }; });
  await page.keyboard.press('KeyU'); await page.waitForTimeout(400);
  for (const songIdx of [0, 1, 2]) {
    const res = await page.evaluate(async (songIdx) => {
      const sh = window.__shredder; const c = sh.controller, s = sh.stageScene; cancelAnimationFrame(s.animFrameId);
      const SN = ['e', 'B', 'G', 'D', 'A', 'E']; const lab = (f) => !f ? 'null' : f.placements.length ? f.placements.map((q) => `${q.finger}:${SN[q.string - 1]}/${q.fret}`).join(' ') : 'OPEN';
      if (!c.songs[songIdx]) return null; c.setMode('rhythm'); c.selectSong(c.songs[songIdx].id); c.startOrRestartSong();
      const notes = c.song.notes; const out = []; const bassSeen = []; let i = 0; const N = Math.min(16, notes.length); let lastBass = null;
      await new Promise((res) => { const iv = setInterval(() => {
        const el = c.audio.getCurrentTime() - c.songStartAudioTime; const b = lab(s.bassHoldState.fingering); if (b !== lastBass) { bassSeen.push([+el.toFixed(2), b]); lastBass = b; }
        while (i < N && el >= notes[i].timeSec - 0.01) { const n = notes[i]; const h0 = c.hitsCount; c.hitRhythmLane(n.lane); const g = s.guitarist, p = s.povViewmodel;
          out.push({ label: n.label, hit: c.hitsCount === h0 + 1, ok: g.heldShape === n.frets && p.heldShape === n.frets && g.holdState.fingering === window.T.F.fingeringFor(n.frets) && p.fingering === window.T.F.fingeringFor(n.frets) }); i++; }
        if (i >= N) { clearInterval(iv); res(); } }, 4); });
      // a press with no note in reach
      const before = s.guitarist.heldShape; const m0 = c.missesCount; const el = c.audio.getCurrentTime() - c.songStartAudioTime; let miss = null;
      if (notes[N] && notes[N].timeSec - el > 0.5) { c.hitRhythmLane((notes[N].lane + 1) % 4); miss = { moved: s.guitarist.heldShape !== before, counted: c.missesCount === m0 + 1 }; }
      const last = notes[N - 1].timeSec; const expected = []; let prev = null; for (const b of c.song.backing) { if (b.bassMidi === undefined || b.timeSec > last) continue; const l = lab(window.T.F.bassNoteFingering(b.bassMidi)); if (l !== prev) { expected.push([+b.timeSec.toFixed(2), l]); prev = l; } }
      const r = { song: c.song.id || c.song.title, judged: out.filter((o) => o.hit).length, shapesOk: out.filter((o) => o.ok).length, of: out.length, labels: [...new Set(out.map((o) => o.label))], miss, bassSeen, expected };
      c.stopSong(); return r;
    }, songIdx);
    if (!res) break;
    console.log(JSON.stringify(res));
  }
  console.log('page errors:', errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
