// Run D: whole-song impact of closest-note judging for a uniformly late player, hidden-tab + drawer
// combination, song <select> keyboard use, stale judgement text.
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs');
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/audit-gameplay/out';
const T0 = Date.now();
const res = {};
const log = (k, v) => { res[k] = v; console.log(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${k} ${JSON.stringify(v)}`); };
(async () => {
  const { browser, page, errors, bootMs } = await L.open(5173, { width: 1100, height: 720 });
  log('bootMs', bootMs);
  await page.click('#btnEnterStage'); await page.waitForTimeout(600);
  await page.evaluate(() => { const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false; });
  await page.waitForTimeout(300);

  // ---- G1 impact: every press of a whole song is late by the same amount (stubbed audio clock)
  const lateRun = (songId, late) => page.evaluate(async ({ songId, late }) => {
    const s = window.__shredder, c = s.controller, a = s.audioEngine, b = c.bandAudio;
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    const saved = {}; for (const k of ['playKick', 'playSnare', 'playHiHat', 'playCrash', 'playBassNote', 'playCrowdCheer']) { saved[k] = b[k]; b[k] = () => {}; }
    const strum = a.strum, scratch = a.playMissScratch; a.strum = () => {}; a.playMissScratch = () => {};
    c.selectSong(songId); c.startOrRestartSong();
    const real = a.getCurrentTime; const start = c.songStartAudioTime; let fake = start; a.getCurrentTime = () => fake;
    let wrong = 0; const fb = c.highway.showFeedback; c.highway.showFeedback = function (t, col) { if (t === 'WRONG NOTE') wrong++; return fb.call(c.highway, t, col); };
    for (const n of c.song.notes) { fake = start + n.timeSec + late; await frame(); c.hitRhythmLane(n.lane); }
    fake = start + c.song.durationSec + 0.01; await frame(); await frame();
    const txt = (id) => document.getElementById(id).textContent.trim();
    const out = { songId, lateMs: late * 1000, notes: c.song.notes.length, hits: c.hitsCount, misses: c.missesCount, wrongNotePresses: wrong, maxCombo: c.maxCombo, score: c.score, recapOpen: !document.getElementById('recapModal').classList.contains('hidden'), recap: { stars: txt('recapStars'), accuracy: txt('recapAccuracy'), combo: txt('recapCombo'), score: txt('recapScore') } };
    a.getCurrentTime = real; c.highway.showFeedback = fb; a.strum = strum; a.playMissScratch = scratch; for (const k in saved) b[k] = saved[k];
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
    await frame(); c.stopSong();
    return out;
  }, { songId, late });
  log('G1_song_late_100', await lateRun('voltage-overload', 0.10));
  log('G1_song_late_130', await lateRun('voltage-overload', 0.13));
  log('G1_song_late_130_easy', await lateRun('midnight-echoes', 0.13));

  // ---- hidden tab while the drawer already pauses the song
  log('pause_hidden_plus_drawer', await page.evaluate(async () => {
    const s = window.__shredder, c = s.controller, ctx = s.audioEngine.getContext();
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const esc = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
    const setHidden = (h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); };
    c.selectSong('midnight-echoes'); c.startOrRestartSong(); await sleep(300);
    const out = { running0: ctx.state };
    esc(); await sleep(300); out.drawerOpen = ctx.state;
    setHidden(true); await sleep(200); out.hidden = ctx.state;
    setHidden(false); await sleep(300); out.visibleDrawerStillOpen = ctx.state; const t1 = ctx.currentTime; await sleep(200); out.clockFrozen = ctx.currentTime === t1;
    esc(); await sleep(300); out.drawerClosed = ctx.state; const t2 = ctx.currentTime; await sleep(200); out.clockRunning = ctx.currentTime > t2; out.playing = c.rhythmPlaying;
    // hidden without a dialog
    setHidden(true); await sleep(200); out.hiddenOnly = ctx.state; setHidden(false); await sleep(300); out.backVisible = ctx.state;
    c.stopSong(); delete document.hidden;
    return out;
  }));

  // ---- stale judgement text after leaving rhythm mode
  log('stale_feedback', await page.evaluate(async () => {
    const c = window.__shredder.controller; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    c.setMode('rhythm'); c.startOrRestartSong(); await sleep(150);
    c.hitRhythmLane(0);                                   // lead-in press: "WRONG NOTE"
    await sleep(100); const age0 = c.highway.feedbackAge;
    c.setMode('freeplay'); await sleep(2000); const age1 = c.highway.feedbackAge;
    c.setMode('rhythm'); await sleep(120);
    const out = { text: c.highway.feedbackText, ageWhenLeaving: +age0.toFixed(2), ageAfter2sInFreeplay: +age1.toFixed(2), stillShownOnReturn: age1 < 0.65, missesFromLeadInPress: 1 };
    return out;
  }));

  // ---- song <select> with the keyboard
  await page.focus('#songSelect');
  const sel = { before: await page.evaluate(() => [document.activeElement.id, window.__shredder.controller.song.id]) };
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(200);
  sel.afterArrow1 = await page.evaluate(() => [document.activeElement.id || document.activeElement.tagName, window.__shredder.controller.song.id]);
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(200);
  sel.afterArrow2 = await page.evaluate(() => [document.activeElement.id || document.activeElement.tagName, window.__shredder.controller.song.id]);
  log('select_keyboard', sel);

  log('errors', errors);
  fs.writeFileSync(`${OUT}/runD.json`, JSON.stringify(res, null, 1));
  await browser.close();
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });
