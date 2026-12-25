// Run A1: controller logic checks against the baseline (port 5173). Read-only: nothing is written to the repo.
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs');
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/audit-gameplay/out';
const T0 = Date.now();
const res = {};
const log = (k, v) => { res[k] = v; console.log(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${k} ${JSON.stringify(v)}`); };
(async () => {
  const { browser, page, errors, bootMs } = await L.open(5173, { width: 1100, height: 720 });
  log('bootMs', bootMs);
  await page.click('#btnEnterStage');
  await page.waitForTimeout(600);
  // Software GL starves timers: stop the 3D loop so the game-logic loop runs at full rate.
  await page.evaluate(() => { const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false; });
  await page.waitForTimeout(300);

  // ---- G13 static chart facts
  log('G13_chart', await page.evaluate(() => {
    const c = window.__shredder.controller;
    return c.songs.map((s) => {
      const hits = s.backing.filter((b) => b.kick || b.snare);
      const bar = s.backing.slice(4, 12).map((b) => (b.kick ? 'K' : b.snare ? 'S' : '-') + (b.isDownbeat ? '1' : '0')).join(' ');
      return { id: s.id, notes: s.notes.length, backing: s.backing.length, dur: +s.durationSec.toFixed(3), first: +s.notes[0].timeSec.toFixed(4),
        countIn: s.backing.slice(0, 4).map((b) => +b.timeSec.toFixed(3)), sortedNotes: s.notes.every((n, i) => i === 0 || n.timeSec >= s.notes[i - 1].timeSec),
        sortedBacking: s.backing.every((n, i) => i === 0 || n.timeSec >= s.backing[i - 1].timeSec),
        downbeatShareOfDrumHits: +(hits.filter((b) => b.isDownbeat).length / hits.length).toFixed(2), firstBar: bar,
        minSameLaneGap: +Math.min(...s.notes.map((n, i) => { let g = Infinity; for (let j = i + 1; j < s.notes.length; j++) if (s.notes[j].lane === n.lane) { g = s.notes[j].timeSec - n.timeSec; break; } return g; })).toFixed(4) };
    });
  }));

  // ---- G1 closest-note judging: late press on the first of two same-lane notes (stubbed audio clock)
  const g1 = async (lateSec) => page.evaluate(async (lateSec) => {
    const s = window.__shredder, c = s.controller, a = s.audioEngine;
    const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    c.selectSong('voltage-overload');
    c.startOrRestartSong();
    const real = a.getCurrentTime;
    const start = c.songStartAudioTime;
    let fake = start;
    a.getCurrentTime = () => fake;
    const n = c.song.notes;
    const snap = () => ({ states: [c.noteStates[0], c.noteStates[1]], hits: c.hitsCount, misses: c.missesCount, combo: c.combo, readout: c.highway.feedbackText });
    const out = { lateSec, n0: [n[0].timeSec, n[0].lane], n1: [+n[1].timeSec.toFixed(4), n[1].lane] };
    fake = start + n[0].timeSec + lateSec; await frames();
    c.hitRhythmLane(0); out.afterPress1 = snap();
    fake = start + n[1].timeSec + lateSec; await frames();
    out.beforePress2 = snap();
    c.hitRhythmLane(0); out.afterPress2 = snap();
    a.getCurrentTime = real;
    c.stopSong();
    return out;
  }, lateSec);
  log('G1_late_100ms', await g1(0.10));
  log('G1_late_130ms', await g1(0.13));
  log('G1_late_170ms', await g1(0.17));

  // ---- G2 backing band toggle in rhythm mode
  log('G2_backing_toggle_rhythm', await page.evaluate(async () => {
    const s = window.__shredder, c = s.controller, b = c.bandAudio;
    c.selectSong('midnight-echoes');
    if (c.mode !== 'rhythm') c.setMode('rhythm');
    if (c.backingBandOn) c.toggleBackingBand();
    const toast = document.getElementById('toastContainer').textContent;
    let kicks = 0, snares = 0, bass = 0, hats = 0;
    const ok = b.playKick, os = b.playSnare, ob = b.playBassNote, oh = b.playHiHat;
    b.playKick = function (w) { kicks++; return ok.call(b, w); };
    b.playSnare = function (w) { snares++; return os.call(b, w); };
    b.playBassNote = function (m, d, w) { bass++; return ob.call(b, m, d, w); };
    b.playHiHat = function (o, w) { hats++; return oh.call(b, o, w); };
    c.startOrRestartSong();
    c.songStartAudioTime -= 2.3;                       // skip most of the lead-in
    await new Promise((r) => setTimeout(r, 1800));
    const out = { toast, backingBandOn: c.backingBandOn, ariaPressed: document.getElementById('btnBackingBand').getAttribute('aria-pressed'),
      mode: c.mode, playing: c.rhythmPlaying, elapsed: +c.songElapsed.toFixed(2), kicks, snares, bass, hats };
    b.playKick = ok; b.playSnare = os; b.playBassNote = ob; b.playHiHat = oh;
    c.stopSong(); c.toggleBackingBand(); c.setMode('freeplay');
    return out;
  }));

  // ---- G5 layouts (synthetic events carry the code/key pairs those layouts produce)
  log('G5_layouts', await page.evaluate(() => {
    const s = window.__shredder, c = s.controller;
    const down = (code, key) => window.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true }));
    const up = (code, key) => window.dispatchEvent(new KeyboardEvent('keyup', { code, key, bubbles: true }));
    const tap = (code, key) => { down(code, key); const mv = [s.stageScene.inputVec.x, s.stageScene.inputVec.y]; c.applyMovement(); const mv2 = [s.stageScene.inputVec.x, s.stageScene.inputVec.y]; up(code, key); c.applyMovement(); return mv2; };
    const out = { scheme: c.moveScheme, mode: c.mode };
    tap('KeyY', 'y'); out.qwerty_Y = c.lastReadout;
    tap('KeyR', 'r'); out.qwerty_R = c.lastReadout;
    tap('KeyY', 'y');
    // Colemak: the key printed R sits on physical KeyS; physical KeyR prints P
    out.colemak_R_move = tap('KeyS', 'r'); out.colemak_R_readout = c.lastReadout;
    tap('KeyR', 'p'); out.colemak_physR_readout = c.lastReadout;
    // AZERTY: the key printed Z sits on physical KeyW; physical KeyZ prints W
    const bank0 = c.chordBank;
    out.azerty_Z_move = tap('KeyW', 'z'); out.azerty_Z_bank = [bank0, c.chordBank];
    tap('KeyZ', 'w'); out.azerty_physZ_bank = c.chordBank;
    tap('KeyZ', 'z'); out.qwerty_Z_bank = c.chordBank; tap('KeyZ', 'z');
    // Turkish F: U is on physical KeyA, I on physical KeyS
    tap('KeyY', 'y');
    out.trF_U_move = tap('KeyA', 'u'); out.trF_U_readout = c.lastReadout;
    out.trF_I_move = tap('KeyS', 'i'); out.trF_I_readout = c.lastReadout;
    // Dvorak: O is on physical KeyS
    const drawerHidden0 = document.getElementById('rigDrawer').classList.contains('hidden');
    tap('KeyS', 'o'); out.dvorak_O_drawer = [drawerHidden0, document.getElementById('rigDrawer').classList.contains('hidden')];
    // rhythm lane 4 ("U") on Turkish F
    c.setMode('rhythm');
    c.highway.laneFlashes[3] = 0; tap('KeyA', 'u'); out.trF_lane4_flash = c.highway.laneFlashes[3];
    c.highway.laneFlashes[3] = 0; tap('KeyU', 'u'); out.qwerty_lane4_flash = c.highway.laneFlashes[3];
    c.setMode('freeplay');
    return out;
  }));

  // ---- G16 chord readout after bank toggle
  log('G16_bank_toggle_readout', await page.evaluate(async () => {
    const c = window.__shredder.controller;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyU', key: 'u', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyU', key: 'u', bubbles: true }));
    c.toggleChordBank();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const out = { hud: document.getElementById('hudChord').textContent, activeChord: c.activeChord.name, bank: c.chordBank, toast: document.getElementById('toastContainer').textContent };
    c.toggleChordBank();
    return out;
  }));

  // ---- G8 single-string readout on the bass
  log('G8_bass_readout', await page.evaluate(async () => {
    const s = window.__shredder, c = s.controller, a = s.audioEngine;
    document.querySelector('[data-stage-guitar="bass"]').click();
    const orig = a.getPluckedBuffer; const midis = [];
    a.getPluckedBuffer = function (ctx, midi, pm, ac) { midis.push(midi); return orig.call(a, ctx, midi, pm, ac); };
    const tap = (code, key) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code, key, bubbles: true })); };
    tap('KeyU', 'u'); midis.length = 0;
    tap('Digit6', '6'); const r6 = c.lastReadout; const m6 = midis.slice(); midis.length = 0;
    tap('Digit1', '1'); const r1 = c.lastReadout; const m1 = midis.slice();
    a.getPluckedBuffer = orig;
    const name = (m) => ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'][((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
    const out = { guitar: c.guitarId, pitchOffset: a.pitchOffset, string6: { hud: r6, midiPlayed: m6, namePlayed: m6.map(name) }, string1: { hud: r1, midiPlayed: m1, namePlayed: m1.map(name) } };
    document.querySelector('[data-stage-guitar="strat"]').click();
    return out;
  }));

  // ---- G7 window blur during a song
  log('G7_blur_during_song', await page.evaluate(async () => {
    const s = window.__shredder, c = s.controller, ctx = s.audioEngine.getContext();
    c.selectSong('midnight-echoes'); c.startOrRestartSong();
    await new Promise((r) => setTimeout(r, 300));
    window.dispatchEvent(new Event('blur'));
    const e0 = c.songElapsed;
    c.songStartAudioTime -= 2.4;                       // move to the first notes
    await new Promise((r) => setTimeout(r, 900));
    const out = { playing: c.rhythmPlaying, ctxState: ctx.state, elapsedBefore: +e0.toFixed(2), elapsedAfter: +c.songElapsed.toFixed(2), missesWhileBlurred: c.missesCount, hidden: document.hidden };
    c.stopSong();
    return out;
  }));

  // ---- E5 pause race: Esc twice in quick succession while a song is paused/playing
  const race = async (gapMs, startOpen) => page.evaluate(async ({ gapMs, startOpen }) => {
    const s = window.__shredder, c = s.controller, a = s.audioEngine, ctx = a.getContext();
    const esc = () => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape', key: 'Escape', bubbles: true })); };
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const drawer = document.getElementById('rigDrawer');
    c.selectSong('midnight-echoes'); c.startOrRestartSong();
    await sleep(250);
    if (startOpen) { esc(); await sleep(400); }        // drawer open, clock settled in 'suspended'
    const st0 = ctx.state;
    esc();                                             // startOpen: close (resume) ; else: open (suspend)
    if (gapMs > 0) await sleep(gapMs); 
    esc();                                             // startOpen: reopen (suspend) ; else: close (resume)
    await sleep(500);
    const t1 = ctx.currentTime; await sleep(300); const t2 = ctx.currentTime;
    const out = { gapMs, startOpen, stateBefore: st0, drawerOpen: !drawer.classList.contains('hidden'), ctxState: ctx.state, clockAdvancing: t2 > t1, held: a.heldSuspended, playing: c.rhythmPlaying, inputEnabled: c.playInputEnabled };
    if (!drawer.classList.contains('hidden')) esc();
    await sleep(100);
    c.stopSong(); a.resume();
    await sleep(200);
    return out;
  }, { gapMs, startOpen });
  log('E5_resume_latency', await page.evaluate(async () => {
    const a = window.__shredder.audioEngine, ctx = a.getContext(); const out = [];
    for (let i = 0; i < 3; i++) {
      let t = performance.now(); await ctx.suspend(); const sus = performance.now() - t;
      t = performance.now(); await ctx.resume(); out.push({ suspendMs: +sus.toFixed(1), resumeMs: +(performance.now() - t).toFixed(1) });
    }
    return out;
  }));
  log('E5_race_reopen_gap0', await race(0, true));
  log('E5_race_reopen_gap5', await race(5, true));
  log('E5_race_reopen_gap40', await race(40, true));
  log('E5_race_openclose_gap0', await race(0, false));
  log('E5_race_openclose_gap5', await race(5, false));

  log('errors', errors);
  fs.writeFileSync(`${OUT}/runA1.json`, JSON.stringify(res, null, 1));
  await browser.close();
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });
