// audit2-fix A: in-game checks of the fixes on port 5201 (or PORT env)
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const PORT = +(process.env.PORT || 5201);
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/audit2-fix/out';
const res = {}; const T0 = Date.now(); const log = (k, v) => { res[k] = v; console.log(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${k} ${JSON.stringify(v)}`); };
(async () => {
  const { browser, page, errors, bootMs } = await L.open(PORT, { width: 1100, height: 720 });
  log('bootMs', bootMs);
  await page.click('#btnEnterStage');
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 180000 });
  await page.waitForTimeout(600);
  await page.evaluate(() => { const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false; });
  const g1 = (late) => page.evaluate(async (late) => {
    const s = window.__shredder, c = s.controller, a = s.audioEngine;
    const fr = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    c.selectSong('voltage-overload'); c.startOrRestartSong();
    const n = c.song.notes; const real = a.getCurrentTime; const start = c.songStartAudioTime; let fake = start; a.getCurrentTime = () => fake;
    const out = { late, gap: +(n[1].timeSec - n[0].timeSec).toFixed(4), lanes: [n[0].lane, n[1].lane] };
    fake = start + n[0].timeSec + late; await fr(); c.hitRhythmLane(n[0].lane); out.p1 = { st: [c.noteStates[0], c.noteStates[1]], fb: c.highway.feedbackText };
    fake = start + n[1].timeSec + late; await fr(); c.hitRhythmLane(n[1].lane); out.p2 = { st: [c.noteStates[0], c.noteStates[1]], fb: c.highway.feedbackText, hits: c.hitsCount, misses: c.missesCount, combo: c.combo };
    a.getCurrentTime = real; c.stopSong(); return out;
  }, late);
  log('G1_late_100', await g1(0.10)); log('G1_late_130', await g1(0.13)); log('G1_late_170', await g1(0.17)); log('G1_early_60', await g1(-0.06));

  log('G2_backing_off_rhythm', await page.evaluate(async () => {
    const s = window.__shredder, c = s.controller, b = c.bandAudio;
    c.selectSong('midnight-echoes'); if (c.mode !== 'rhythm') c.setMode('rhythm');
    const run = async () => {
      let k = 0, sn = 0, bs = 0, h = 0; const ok = b.playKick, os = b.playSnare, ob = b.playBassNote, oh = b.playHiHat;
      b.playKick = function (w) { k++; return ok.call(b, w); }; b.playSnare = function (w) { sn++; return os.call(b, w); };
      b.playBassNote = function (m, d, w) { bs++; return ob.call(b, m, d, w); }; b.playHiHat = function (o, w) { h++; return oh.call(b, o, w); };
      c.startOrRestartSong(); c.songStartAudioTime -= 2.3;
      await new Promise((r) => setTimeout(r, 1800));
      b.playKick = ok; b.playSnare = os; b.playBassNote = ob; b.playHiHat = oh; c.stopSong();
      return { on: c.backingBandOn, kicks: k, snares: sn, bass: bs, hats: h };
    };
    const on = await run(); c.toggleBackingBand(); const off = await run(); c.toggleBackingBand();
    c.setMode('freeplay'); return { on, off };
  }).catch((e) => 'ERR ' + e.message));

  // G4
  await page.evaluate(() => window.__shredder.controller.setMode('rhythm')); await page.waitForTimeout(200);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  const g4 = { active0: await page.evaluate(() => document.activeElement.id) };
  await page.keyboard.press('Shift+Tab'); g4.afterShiftTab = await page.evaluate(() => ({ id: document.activeElement.id, inside: document.getElementById('rigDrawer').contains(document.activeElement) }));
  const seen = new Set(); let outside = 0, reachedPlay = false;
  for (let i = 0; i < 40; i++) { await page.keyboard.press(i < 20 ? 'Shift+Tab' : 'Tab'); const r = await page.evaluate(() => ({ id: document.activeElement.id || document.activeElement.textContent.trim().slice(0, 12), inside: document.getElementById('rigDrawer').contains(document.activeElement) })); seen.add(r.id); if (!r.inside) outside++; if (r.id === 'btnStartSong') reachedPlay = true; }
  g4.tabCycle = { distinct: seen.size, outside, reachedPlay };
  // song started from behind the open drawer (Play cannot be reached any more: start it the way Replay does)
  g4.songBehindDrawer = await page.evaluate(async () => { const s = window.__shredder, c = s.controller, a = s.audioEngine; c.startOrRestartSong(); await new Promise((r) => setTimeout(r, 1200)); const o = { drawerOpen: !document.getElementById('rigDrawer').classList.contains('hidden'), playing: c.rhythmPlaying, input: c.playInputEnabled, ctx: a.getContext().state, held: a.heldSuspended, elapsed: +(a.getCurrentTime() - c.songStartAudioTime).toFixed(2) }; return o; });
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  g4.afterClose = await page.evaluate(async () => { const s = window.__shredder, c = s.controller, a = s.audioEngine; const t0 = a.getCurrentTime(); await new Promise((r) => setTimeout(r, 400)); return { ctx: a.getContext().state, held: a.heldSuspended, advanced: +(a.getCurrentTime() - t0).toFixed(2), active: document.activeElement.tagName }; });
  await page.evaluate(() => window.__shredder.controller.stopSong());
  g4.recap = await page.evaluate(async () => { const c = window.__shredder.controller; document.getElementById('btnStartSong').focus(); c.startOrRestartSong(); c.finishSong(); await new Promise((r) => setTimeout(r, 100)); return { open: !document.getElementById('recapModal').classList.contains('hidden'), active: document.activeElement.id, inside: document.getElementById('recapModal').contains(document.activeElement) }; });
  await page.keyboard.press('Tab'); g4.recapTab1 = await page.evaluate(() => ({ id: document.activeElement.id, inside: document.getElementById('recapModal').contains(document.activeElement) }));
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); g4.recapTab3 = await page.evaluate(() => ({ id: document.activeElement.id, inside: document.getElementById('recapModal').contains(document.activeElement) }));
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  log('G4', g4);
  await page.evaluate(() => window.__shredder.controller.setMode('freeplay')); await page.waitForTimeout(150);

  // G7: window blur during a song
  log('G7_blur_during_song', await page.evaluate(async () => {
    const s = window.__shredder, c = s.controller, a = s.audioEngine;
    c.selectSong('midnight-echoes'); c.startOrRestartSong(); await new Promise((r) => setTimeout(r, 300));
    window.dispatchEvent(new Event('blur')); await new Promise((r) => setTimeout(r, 300)); const t0 = a.getCurrentTime(); await new Promise((r) => setTimeout(r, 600));
    const out = { drawerOpen: !document.getElementById('rigDrawer').classList.contains('hidden'), playing: c.rhythmPlaying, ctx: a.getContext().state, held: a.heldSuspended, clockAdvanced: +(a.getCurrentTime() - t0).toFixed(3) };
    c.stopSong(); return out;
  }));
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  log('G7_blur_freeplay', await page.evaluate(() => { window.dispatchEvent(new Event('blur')); return { drawerOpen: !document.getElementById('rigDrawer').classList.contains('hidden') }; }));
  await page.evaluate(() => window.__shredder.controller.setMode('freeplay'));

  // G3
  await page.keyboard.press('KeyH'); await page.waitForTimeout(400);
  const b = await page.evaluate(() => { const r = document.getElementById('btnHudMenu').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, op: getComputedStyle(document.getElementById('hudRoot')).opacity }; });
  b.hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id || document.elementFromPoint(x, y)?.tagName, b);
  await page.mouse.click(b.x, b.y); await page.waitForTimeout(250);
  b.drawerOpened = await page.evaluate(() => !document.getElementById('rigDrawer').classList.contains('hidden'));
  b.notices = await page.evaluate(() => { const tc = document.getElementById('toastContainer'); const f = document.createElement('div'); f.className = 'notice-failure'; f.textContent = 'x'; const t = document.createElement('div'); t.textContent = 'y'; tc.append(f, t); const o = { failureOpacity: getComputedStyle(f).opacity, toastOpacity: getComputedStyle(t).opacity }; f.remove(); t.remove(); return o; });
  b.tabbableInHud = await page.evaluate(() => { document.body.focus(); return document.getElementById('hudRoot').inert; });
  log('G3', b);
  if (b.drawerOpened) await page.keyboard.press('Escape');
  await page.keyboard.press('KeyH'); await page.waitForTimeout(300);
  log('G3_restored', await page.evaluate(() => ({ inert: document.getElementById('hudRoot').inert, op: document.getElementById('hudRoot').style.opacity })));

  // G16 / G17 / E5
  log('misc', await page.evaluate(async () => {
    const s = window.__shredder, c = s.controller, a = s.audioEngine; const out = {};
    const tap = (code, key) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code, key, bubbles: true })); };
    tap('KeyU', 'u'); c.toggleChordBank(); await new Promise((r) => setTimeout(r, 100));
    out.G16 = { hud: document.getElementById('hudChord').textContent, active: c.activeChord.name }; c.toggleChordBank();
    c.setMode('rhythm'); c.highway.laneFlashes[1] = 0; document.querySelector('[data-lane="1"]').dispatchEvent(new PointerEvent('pointerdown', { button: 2, buttons: 2, bubbles: true, cancelable: true })); out.G17_rightFlash = c.highway.laneFlashes[1];
    c.highway.laneFlashes[1] = 0; document.querySelector('[data-lane="1"]').dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, bubbles: true, cancelable: true })); out.G17_leftFlash = c.highway.laneFlashes[1]; c.setMode('freeplay');
    const ctx = a.getContext(); const sl = (ms) => new Promise((r) => setTimeout(r, ms));
    a.suspend(); await sl(300); const st0 = ctx.state; a.resume(); a.suspend(); await sl(400); const t0 = a.getCurrentTime(); await sl(300);
    out.E5 = { st0, state: ctx.state, held: a.heldSuspended, clockAdvanced: +(a.getCurrentTime() - t0).toFixed(3) };
    // the reverse order (suspend while running, then resume in the same task) must end running
    a.resume(); await sl(300); a.suspend(); a.resume(); await sl(400); out.E5_reverse = { state: ctx.state, held: a.heldSuspended };
    return out;
  }));

  // G8
  await page.evaluate(() => document.querySelector('[data-stage-guitar="bass"]').click());
  await page.waitForFunction(() => window.__shredder.controller.guitarId === 'bass', null, { timeout: 120000 });
  log('G8_bass_readout', await page.evaluate(() => {
    const s = window.__shredder, c = s.controller, a = s.audioEngine;
    const orig = a.getPluckedBuffer; const midis = []; a.getPluckedBuffer = function (ctx, midi, pm, ac) { midis.push(midi); return orig.call(a, ctx, midi, pm, ac); };
    const tap = (code, key) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code, key, bubbles: true })); };
    tap('KeyU', 'u'); midis.length = 0; tap('Digit6', '6'); const r6 = c.lastReadout; const m6 = midis.slice(); midis.length = 0; tap('Digit1', '1'); const r1 = c.lastReadout; const m1 = midis.slice();
    a.getPluckedBuffer = orig; return { s6: { hud: r6, midi: m6 }, s1: { hud: r1, midi: m1 } };
  }));
  await page.evaluate(() => document.querySelector('[data-stage-guitar="strat"]').click());
  await page.waitForTimeout(300);

  // G11 in game: a decaying flick on the canvas
  log('G11_stage_flick', await page.evaluate(async () => {
    const s = window.__shredder.stageScene; const canvas = s.engine.renderer.domElement; const steps = []; const orig = s.callbacks.onScrollGuitar;
    s.callbacks.onScrollGuitar = (d) => steps.push(d);
    let d = 48; for (let i = 0; i < 85; i++) { canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: d, bubbles: true, cancelable: true })); d *= 0.955; await new Promise((r) => setTimeout(r, 16)); }
    const flick = steps.length; await new Promise((r) => setTimeout(r, 400));
    // two separate notches with a pause, then a small Firefox line-mode notch, then one slow macOS-like tick of 4 px
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true })); await new Promise((r) => setTimeout(r, 400));
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true })); await new Promise((r) => setTimeout(r, 400));
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 3, deltaMode: 1, bubbles: true, cancelable: true })); await new Promise((r) => setTimeout(r, 400));
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 4, bubbles: true, cancelable: true })); await new Promise((r) => setTimeout(r, 400));
    s.callbacks.onScrollGuitar = orig;
    return { flickSteps: flick, laterSteps: steps.slice(flick) };
  }));

  // rhythm panel on short screens (G15)
  await page.evaluate(() => window.__shredder.controller.setMode('rhythm'));
  const panel = () => page.evaluate(() => { const p = document.getElementById('rhythmPanel').getBoundingClientRect(); const l = document.querySelector('[data-lane="0"]').getBoundingClientRect(); const top = document.getElementById('btnHudMenu').getBoundingClientRect(); const cv = document.getElementById('rhythmCanvas'); return { panel: [Math.round(p.top), Math.round(p.bottom)], lanes: [Math.round(l.top), Math.round(l.bottom)], hudButtonsBottom: Math.round(top.bottom), canvas: [cv.clientHeight, cv.height], vh: innerHeight }; });
  const g15 = {};
  for (const cam of [0, 1]) {
    await page.evaluate((c) => window.__shredder.controller.setCameraMode(c), cam);
    for (const [w, h] of [[1100, 720], [844, 390], [667, 375], [568, 320]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(700); g15[`cam${cam}_${w}x${h}`] = await panel(); }
  }
  log('G15_rhythm_panel', g15);
  await page.evaluate(() => window.__shredder.controller.setCameraMode(0));
  await page.setViewportSize({ width: 960, height: 600 }); await page.waitForTimeout(600);

  // G10 + EN2: devicePixelRatio change with the same CSS size
  const cdp = await page.context().newCDPSession(page);
  const st = () => page.evaluate(() => { const s = window.__shredder.stageScene, r = s.engine.renderer, cv = document.getElementById('rhythmCanvas'); return { dpr: devicePixelRatio, pr: r.getPixelRatio(), buf: [r.domElement.width, r.domElement.height], css: [r.domElement.clientWidth, r.domElement.clientHeight], hw: [cv.width, cv.height, cv.clientWidth, cv.clientHeight] }; });
  const d0 = await st();
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 960, height: 600, deviceScaleFactor: 2, mobile: false }); await page.waitForTimeout(800);
  const d1 = await st();
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 960, height: 600, deviceScaleFactor: 1, mobile: false }); await page.waitForTimeout(800);
  const d2 = await st();
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  log('G10_EN2_dpr', { d0, d1, d2 });
  log('errors', errors.slice(0, 20));
  require('fs').writeFileSync(`${OUT}/fixA.json`, JSON.stringify(res, null, 1));
  await browser.close();
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });
