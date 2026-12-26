// audit2 run 1: controller + HUD logic on trunk (port 5191). Read-only.
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs');
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/audit2-gameplay/out';
const T0 = Date.now(); const res = {};
const log = (k, v) => { res[k] = v; console.log(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${k} ${JSON.stringify(v)}`); };
(async () => {
  const { browser, page, errors, bootMs } = await L.open(5191, { width: 1100, height: 720 });
  log('bootMs', bootMs);
  await page.click('#btnEnterStage');
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 180000 });
  await page.waitForTimeout(600);
  await page.evaluate(() => { const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false; });
  await page.waitForTimeout(300);
  const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

  log('G13_chart', await page.evaluate(() => window.__shredder.controller.songs.map((s) => {
    const hits = s.backing.filter((b) => b.kick || b.snare);
    return { id: s.id, downbeatShare: +(hits.filter((b) => b.isDownbeat).length / hits.length).toFixed(2), firstBar: s.backing.slice(4, 12).map((b) => (b.kick ? 'K' : b.snare ? 'S' : '-') + (b.isDownbeat ? '1' : '0')).join(' ') };
  })));

  const g1 = (lateSec) => page.evaluate(async (lateSec) => {
    const s = window.__shredder, c = s.controller, a = s.audioEngine;
    const fr = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    c.selectSong('voltage-overload'); c.startOrRestartSong();
    const real = a.getCurrentTime; const start = c.songStartAudioTime; let fake = start; a.getCurrentTime = () => fake;
    const n = c.song.notes;
    const snap = () => ({ states: [c.noteStates[0], c.noteStates[1]], hits: c.hitsCount, misses: c.missesCount, combo: c.combo, fb: c.highway.feedbackText });
    const out = { lateSec, gap: +(n[1].timeSec - n[0].timeSec).toFixed(4), lanes: [n[0].lane, n[1].lane] };
    fake = start + n[0].timeSec + lateSec; await fr(); c.hitRhythmLane(0); out.p1 = snap();
    fake = start + n[1].timeSec + lateSec; await fr(); c.hitRhythmLane(0); out.p2 = snap();
    a.getCurrentTime = real; c.stopSong(); return out;
  }, lateSec);
  log('G1_late_100ms', await g1(0.10));
  log('G1_late_130ms', await g1(0.13));
  log('G1_late_170ms', await g1(0.17));

  log('G2_backing_off_rhythm', await page.evaluate(async () => {
    const s = window.__shredder, c = s.controller, b = c.bandAudio;
    c.selectSong('midnight-echoes'); if (c.mode !== 'rhythm') c.setMode('rhythm'); if (c.backingBandOn) c.toggleBackingBand();
    let k = 0, sn = 0, bs = 0, h = 0; const ok = b.playKick, os = b.playSnare, ob = b.playBassNote, oh = b.playHiHat;
    b.playKick = function (w) { k++; return ok.call(b, w); }; b.playSnare = function (w) { sn++; return os.call(b, w); };
    b.playBassNote = function (m, d, w) { bs++; return ob.call(b, m, d, w); }; b.playHiHat = function (o, w) { h++; return oh.call(b, o, w); };
    c.startOrRestartSong(); c.songStartAudioTime -= 2.3; await new Promise((r) => setTimeout(r, 1800));
    const out = { backingBandOn: c.backingBandOn, aria: document.getElementById('btnBackingBand').getAttribute('aria-pressed'), playing: c.rhythmPlaying, kicks: k, snares: sn, bass: bs, hats: h };
    b.playKick = ok; b.playSnare = os; b.playBassNote = ob; b.playHiHat = oh; c.stopSong(); c.toggleBackingBand(); c.setMode('freeplay'); return out;
  }));

  log('G5_layouts', await page.evaluate(() => {
    const s = window.__shredder, c = s.controller;
    const down = (code, key) => window.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true }));
    const up = (code, key) => window.dispatchEvent(new KeyboardEvent('keyup', { code, key, bubbles: true }));
    const tap = (code, key) => { down(code, key); c.applyMovement(); const mv = [s.stageScene.inputVec.x, s.stageScene.inputVec.y]; up(code, key); c.applyMovement(); return mv; };
    const out = { scheme: c.moveScheme };
    tap('KeyY', 'y');
    out.colemak_R_move = tap('KeyS', 'r'); out.colemak_R_readout = c.lastReadout;
    const bank0 = c.chordBank; out.azerty_Z_move = tap('KeyW', 'z'); out.azerty_Z_bank = [bank0, c.chordBank];
    tap('KeyY', 'y'); out.trF_U_move = tap('KeyA', 'u'); out.trF_U_readout = c.lastReadout;
    const d0 = document.getElementById('rigDrawer').classList.contains('hidden'); tap('KeyS', 'o'); out.dvorak_O_drawerHidden = [d0, document.getElementById('rigDrawer').classList.contains('hidden')];
    c.setMode('rhythm'); c.highway.laneFlashes[3] = 0; tap('KeyA', 'u'); out.trF_lane4_flash = c.highway.laneFlashes[3]; c.setMode('freeplay');
    return out;
  }));

  log('G16_bank_toggle_readout', await page.evaluate(async () => {
    const c = window.__shredder.controller;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyU', key: 'u', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyU', key: 'u', bubbles: true }));
    c.toggleChordBank(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const out = { hud: document.getElementById('hudChord').textContent, activeChord: c.activeChord.name, bank: c.chordBank }; c.toggleChordBank(); return out;
  }));

  // G8: bass readout (wait until the bass is shown)
  await page.evaluate(() => document.querySelector('[data-stage-guitar="bass"]').click());
  await page.waitForFunction(() => window.__shredder.controller.guitarId === 'bass', null, { timeout: 120000 });
  log('G8_bass_readout', await page.evaluate(() => {
    const s = window.__shredder, c = s.controller, a = s.audioEngine;
    const orig = a.getPluckedBuffer; const midis = []; a.getPluckedBuffer = function (ctx, midi, pm, ac) { midis.push(midi); return orig.call(a, ctx, midi, pm, ac); };
    const tap = (code, key) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code, key, bubbles: true })); };
    tap('KeyU', 'u'); midis.length = 0; tap('Digit6', '6'); const r6 = c.lastReadout; const m6 = midis.slice(); midis.length = 0; tap('Digit1', '1'); const r1 = c.lastReadout; const m1 = midis.slice();
    a.getPluckedBuffer = orig; return { pitchOffset: a.pitchOffset, s6: { hud: r6, midi: m6 }, s1: { hud: r1, midi: m1 } };
  }));
  await page.evaluate(() => document.querySelector('[data-stage-guitar="strat"]').click());
  await page.waitForTimeout(300);

  log('G7_blur_during_song', await page.evaluate(async () => {
    const s = window.__shredder, c = s.controller, ctx = s.audioEngine.getContext();
    c.selectSong('midnight-echoes'); c.startOrRestartSong(); await new Promise((r) => setTimeout(r, 300));
    window.dispatchEvent(new Event('blur')); c.songStartAudioTime -= 2.4; await new Promise((r) => setTimeout(r, 900));
    const out = { playing: c.rhythmPlaying, ctxState: ctx.state, misses: c.missesCount, hidden: document.hidden }; c.stopSong(); c.setMode('freeplay'); return out;
  }));

  // G6: event created on the beat, dispatched after a busy main thread
  log('G6_delayed_dispatch', await page.evaluate(async () => {
    const s = window.__shredder, c = s.controller, a = s.audioEngine; const out = [];
    for (const busy of [120, 200]) {
      c.selectSong('midnight-echoes'); c.startOrRestartSong(); const real = a.getCurrentTime; const start = c.songStartAudioTime;
      const n0 = c.song.notes[0]; const t0 = performance.now(); let fake = start + n0.timeSec; a.getCurrentTime = () => fake + (performance.now() - t0) / 1000;
      await new Promise((r) => requestAnimationFrame(() => r()));
      fake = start + n0.timeSec; const tStart = performance.now(); const ev = new KeyboardEvent('keydown', { code: 'KeyJ', key: 'j', bubbles: true });
      const p0 = performance.now(); while (performance.now() - p0 < busy) {}
      a.getCurrentTime = () => fake + (performance.now() - tStart) / 1000;
      window.dispatchEvent(ev); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ', key: 'j', bubbles: true }));
      out.push({ busy, lane: n0.lane, fb: c.highway.feedbackText, hits: c.hitsCount, lagMs: +(performance.now() - ev.timeStamp).toFixed(0) });
      a.getCurrentTime = real; c.stopSong();
    }
    c.setMode('freeplay'); return out;
  }));

  // G3: hidden HUD still clickable
  await page.keyboard.press('KeyH'); await page.waitForTimeout(250);
  const g3 = await page.evaluate(() => { const b = document.getElementById('btnHudMenu').getBoundingClientRect(); const el = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return { opacity: document.getElementById('hudRoot').style.opacity, hit: el && el.id, pe: getComputedStyle(document.getElementById('btnHudMenu')).pointerEvents, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }; });
  await page.mouse.click(g3.cx, g3.cy); await page.waitForTimeout(300);
  g3.drawerOpenedByInvisibleClick = await page.evaluate(() => !document.getElementById('rigDrawer').classList.contains('hidden'));
  log('G3_hidden_hud_click', g3);
  // G4a/c: focus inside the drawer
  const g4 = {};
  g4.afterOpen = await page.evaluate(() => document.activeElement.id);
  await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(100);
  g4.shiftTabFromClose = await page.evaluate(() => ({ id: document.activeElement.id, insideDrawer: document.getElementById('rigDrawer').contains(document.activeElement) }));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  g4.afterClose = await page.evaluate(() => ({ drawerHidden: document.getElementById('rigDrawer').classList.contains('hidden'), active: document.activeElement.tagName + '#' + document.activeElement.id }));
  await page.keyboard.press('KeyH'); await page.waitForTimeout(250);
  // G4b: rhythm mode, drawer open, Tab to Play behind it
  await page.evaluate(() => window.__shredder.controller.setMode('rhythm')); await frames();
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  let reached = null;
  for (let i = 0; i < 40; i++) { await page.keyboard.press('Shift+Tab'); const id = await page.evaluate(() => document.activeElement.id); if (id === 'btnStartSong') { reached = i + 1; break; } }
  g4.shiftTabsToPlay = reached;
  if (reached) { await page.keyboard.press('Enter'); await page.waitForTimeout(1500); }
  g4.songBehindDrawer = await page.evaluate(() => { const s = window.__shredder, c = s.controller; return { drawerOpen: !document.getElementById('rigDrawer').classList.contains('hidden'), playing: c.rhythmPlaying, inputEnabled: c.playInputEnabled, ctx: s.audioEngine.getContext().state, elapsed: +c.songElapsed.toFixed(2) }; });
  await page.evaluate(() => { const c = window.__shredder.controller; c.stopSong(); });
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  // G4d: recap focus
  g4.recap = await page.evaluate(async () => { const c = window.__shredder.controller; c.startOrRestartSong(); c.finishSong(); await new Promise((r) => setTimeout(r, 100)); return { recapOpen: !document.getElementById('recapModal').classList.contains('hidden'), active: document.activeElement.tagName + '#' + document.activeElement.id }; });
  await page.keyboard.press('Tab'); await page.waitForTimeout(80);
  g4.recapFirstTab = await page.evaluate(() => ({ id: document.activeElement.id, inside: document.getElementById('recapModal').contains(document.activeElement) }));
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  log('G4_dialog_focus', g4);

  // G17: right button on a lane button
  log('G17_right_button_lane', await page.evaluate(() => {
    const c = window.__shredder.controller; c.setMode('rhythm'); const before = c.lastReadout; c.highway.laneFlashes[1] = 0;
    const b = document.querySelector('[data-lane="1"]'); b.dispatchEvent(new PointerEvent('pointerdown', { button: 2, buttons: 2, bubbles: true, cancelable: true }));
    return { before, after: c.lastReadout, flash: c.highway.laneFlashes[1] };
  }));

  // E5: resume() then suspend() in one task with the drawer gate
  log('E5_same_task', await page.evaluate(async () => {
    const s = window.__shredder, a = s.audioEngine, ctx = a.getContext(); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    a.suspend(); await sleep(300); const st0 = ctx.state; a.resume(); a.suspend(); await sleep(400);
    const out = { st0, state: ctx.state, held: a.heldSuspended }; a.resume(); await sleep(200); return out;
  }));

  // G10: highway backing store after a DPR change
  const cdp = await page.context().newCDPSession(page);
  const sz0 = await page.evaluate(() => { const cv = document.getElementById('rhythmCanvas'); return [cv.width, cv.height, cv.clientWidth, cv.clientHeight, devicePixelRatio]; });
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 720, deviceScaleFactor: 2, mobile: false });
  await page.waitForTimeout(800);
  const sz1 = await page.evaluate(() => { const cv = document.getElementById('rhythmCanvas'); return [cv.width, cv.height, cv.clientWidth, cv.clientHeight, devicePixelRatio]; });
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  log('G10_dpr', { before: sz0, afterDpr2: sz1 });

  // GN: WebGL context loss: does the player get told, and does the picture come back after a restore?
  await page.evaluate(() => window.__shredder.stageScene.start());
  log('GN_context_loss', await page.evaluate(async () => {
    const s = window.__shredder, r = s.stageScene.engine.renderer; const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
    const ext = r.getContext().getExtension('WEBGL_lose_context');
    ext.loseContext(); await sleep(1500);
    const lost = { isLost: r.getContext().isContextLost(), fatalShown: !document.getElementById('fatalError').classList.contains('hidden'), toast: document.getElementById('toastContainer').textContent };
    ext.restoreContext(); await sleep(6000);
    const gl = r.getContext(); s.stageScene.engine.render(s.stageScene.camera, performance.now());
    const px = new Uint8Array(4 * 64); gl.readPixels(Math.floor(gl.drawingBufferWidth / 2) - 32, Math.floor(gl.drawingBufferHeight / 2), 64, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let sum = 0; for (let i = 0; i < px.length; i += 4) sum += px[i] + px[i + 1] + px[i + 2];
    return { lost, restored: !gl.isContextLost(), glError: gl.getError(), centreRowLuma: sum, running: s.stageScene.running };
  }));
  await L.shot(page, `${OUT}/r1_after_restore.jpg`);
  log('errors', errors.slice(0, 30));
  fs.writeFileSync(`${OUT}/run1.json`, JSON.stringify(res, null, 1));
  await browser.close();
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });
