// gate-8a: lane judgement with two close notes on a lane (stubbed song clock), trunk vs candidate. node g1.cjs PORT TAG
process.env.LIB5_GUITARS = 'strat'; process.env.LIB5_CHARS = 'alex';
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs');
const port = +process.argv[2], tag = process.argv[3];
(async () => {
  const { browser, page, errors } = await L.open(port, {});
  try {
    await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 500 });
    const r = await page.evaluate(async () => {
      const c = window.__shredder.controller; const sel = document.getElementById('songSelect'); const out = { pairs: {} };
      c.setMode('rhythm');
      for (const o of sel.options) { sel.value = o.value; sel.dispatchEvent(new Event('change')); const n = c.song.notes; const d = []; for (let k = 0; k < n.length - 1; k++) for (let j = k + 1; j < n.length && n[j].timeSec - n[k].timeSec < 0.35; j++) if (n[j].lane === n[k].lane) d.push(+(n[j].timeSec - n[k].timeSec).toFixed(3)); out.pairs[o.value] = { count: d.length, min: d.length ? Math.min(...d) : null }; }
      for (const o of sel.options) if (/voltage/.test(o.value)) { sel.value = o.value; sel.dispatchEvent(new Event('change')); }
      c.startOrRestartSong();
      await new Promise((r) => setTimeout(r, 300));
      const n = c.song.notes; let i = -1; for (let k = 0; k < n.length - 1; k++) if (n[k + 1].lane === n[k].lane && n[k + 1].timeSec - n[k].timeSec < 0.3) { i = k; break; }
      const P = c.noteStates[n.length - 1];
      const trial = (late, presses) => { c.noteStates.fill(P); c.noteCursor = 0; c.hitsCount = 0; c.missesCount = 0; c.combo = 0; c.score = 0; c.songStartAudioTime = c.audio.getCurrentTime() - (n[i].timeSec + late); const fb = []; for (let p = 0; p < presses; p++) { c.hitRhythmLane(n[i].lane); fb.push(c.highway.feedbackText); } return { late, first: c.noteStates[i] !== P ? 'judged' : 'pending', second: c.noteStates[i + 1] !== P ? 'judged' : 'pending', fb, score: c.score }; };
      out.dt = +(n[i + 1].timeSec - n[i].timeSec).toFixed(3); out.i = i;
      out.trials = [trial(0.13, 1), trial(0.17, 1), trial(0.17, 2), trial(-0.06, 1), trial(0.221, 1)];
      c.stopSong ? c.stopSong() : null;
      return out;
    });
    console.log(tag, JSON.stringify(r));
  } catch (e) { console.log(tag, 'EXC', String(e).slice(0, 300)); }
  console.log(tag, 'errors', JSON.stringify(errors.slice(0, 5)));
  await browser.close();
})();
