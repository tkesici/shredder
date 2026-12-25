// Run C: screenshots at small viewports (Playwright viewport API), delayed-dispatch judging demo,
// in-stage wheel inertia, pointer lock basics, launch control sanity.
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs');
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/audit-gameplay/out';
const T0 = Date.now();
const res = {};
const log = (k, v) => { res[k] = v; console.log(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${k} ${JSON.stringify(v)}`); };
(async () => {
  const { browser, page, errors, bootMs } = await L.open(5173, { width: 1100, height: 720 });
  log('bootMs', bootMs);
  const vp = async (w, h, name) => { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(2500); if (name) await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 82, timeout: 120000 }); };
  const st = (expr) => page.evaluate(new Function('const s = window.__shredder; const c = s.controller; return ' + expr));

  // ---- launch control sanity (controls that are ready right after boot)
  await page.click('[data-guitar="ibanez"]'); await page.click('[data-headwear="cap"]'); await page.click('#btnToggleShades');
  await page.evaluate(() => { document.querySelectorAll('#hairColorRow .swatch-dot')[2].click(); document.querySelectorAll('#outfitColorRow .swatch-dot')[1].click(); });
  await page.click('#btnPreviewGuitar'); await page.waitForTimeout(300); await page.click('#btnPreviewLook');
  log('launch_controls', await page.evaluate(() => ({ guitarActive: document.querySelector('[data-guitar].active').dataset.guitar, preset: window.__shredder.controller.preset, guitarId: window.__shredder.controller.guitarId, headwear: document.querySelector('[data-headwear].active').dataset.headwear, shades: document.getElementById('btnToggleShades').classList.contains('active') })));
  await page.click('[data-guitar="strat"]'); await page.click('[data-headwear="none"]'); await page.click('#btnToggleShades');

  // ---- small viewport screenshots: launch
  await vp(568, 320, 'c_launch_568x320');
  await vp(667, 375, 'c_launch_667x375');
  await vp(390, 844, 'c_launch_390x844');
  await vp(1100, 720);

  await page.click('#btnEnterStage'); await page.waitForTimeout(800);

  // ---- pointer lock basics
  const pl = {};
  await page.mouse.click(550, 300); await page.waitForTimeout(1200);
  pl.afterCanvasClick = await page.evaluate(() => ({ locked: !!document.pointerLockElement, reticleShown: !document.getElementById('reticleDot').classList.contains('hidden') }));
  await page.keyboard.press('KeyO'); await page.waitForTimeout(1200);
  pl.afterO = await page.evaluate(() => ({ locked: !!document.pointerLockElement, drawerOpen: !document.getElementById('rigDrawer').classList.contains('hidden'), reticleShown: !document.getElementById('reticleDot').classList.contains('hidden') }));
  await page.keyboard.press('KeyO'); await page.waitForTimeout(400);
  log('pointer_lock', pl);

  // ---- small viewport screenshots: in game
  await vp(390, 844, 'c_hud_freeplay_390x844');
  await page.evaluate(() => window.__shredder.controller.setMode('rhythm'));
  await vp(568, 320, 'c_hud_rhythm_568x320');
  await vp(390, 844, 'c_hud_rhythm_390x844');
  await vp(1100, 720);
  await page.evaluate(() => window.__shredder.controller.setMode('freeplay'));

  // from here on the 3D loop is paused so timers are not starved
  await page.evaluate(() => { const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false; });
  await page.waitForTimeout(300);

  // ---- in-stage wheel inertia (same thresholds as the launch screen: |deltaY| >= 4, 150 ms)
  log('G11_wheel_inertia_stage', await page.evaluate(async () => {
    const c = window.__shredder.controller; const canvas = document.querySelector('#stage-canvas canvas');
    c.applyPreset('lead', false);
    const seen = [c.guitarId]; const presets = [c.preset]; let d = 48; let toasts = 0;
    const mo = new MutationObserver((l) => { for (const m of l) toasts += m.addedNodes.length; }); mo.observe(document.getElementById('toastContainer'), { childList: true });
    while (d >= 1) {
      canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: d, bubbles: true, cancelable: true }));
      if (c.guitarId !== seen[seen.length - 1]) { seen.push(c.guitarId); presets.push(c.preset); }
      d *= 0.955; await new Promise((r) => setTimeout(r, 16));
    }
    await new Promise((r) => setTimeout(r, 50)); mo.disconnect();
    const out = { switches: seen.length - 1, sequence: seen, presets, toasts };
    document.querySelector('[data-stage-guitar="strat"]').click();
    return out;
  }));

  // ---- G6 demo: a key event created exactly on the beat but delivered late (busy main thread)
  const lateDispatch = (delayMs) => page.evaluate(async (delayMs) => {
    const s = window.__shredder, c = s.controller, ctx = s.audioEngine.getContext();
    c.selectSong('midnight-echoes'); c.startOrRestartSong();
    c.songStartAudioTime -= 1.6;                                   // shorten the lead-in
    const n0 = c.song.notes[0]; const code = ['KeyJ', 'KeyK', 'KeyL', 'KeyU'][n0.lane];
    await new Promise((r) => { const iv = setInterval(() => { if (ctx.currentTime - c.songStartAudioTime >= n0.timeSec) { clearInterval(iv); r(); } }, 1); });
    const ev = new KeyboardEvent('keydown', { code, key: code.slice(3).toLowerCase(), bubbles: true });
    const pressOffsetMs = (ctx.currentTime - c.songStartAudioTime - n0.timeSec) * 1000;
    const t = performance.now(); while (performance.now() - t < delayMs) { /* main thread busy, as during a long frame */ }
    window.dispatchEvent(ev);
    const judgedOffsetMs = (ctx.currentTime - c.songStartAudioTime - n0.timeSec) * 1000;
    const out = { delayMs, pressOffsetMs: +pressOffsetMs.toFixed(1), handlerOffsetMs: +judgedOffsetMs.toFixed(1), eventAgeAtHandlerMs: +(performance.now() - ev.timeStamp).toFixed(1), feedback: c.highway.feedbackText, noteState: c.noteStates[0], hits: c.hitsCount, misses: c.missesCount };
    window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code.slice(3).toLowerCase(), bubbles: true }));
    c.stopSong();
    return out;
  }, delayMs);
  log('G6_dispatch_delay_0', await lateDispatch(0));
  log('G6_dispatch_delay_60', await lateDispatch(60));
  log('G6_dispatch_delay_120', await lateDispatch(120));
  log('G6_dispatch_delay_200', await lateDispatch(200));

  log('errors', errors);
  fs.writeFileSync(`${OUT}/runC.json`, JSON.stringify(res, null, 1));
  await browser.close();
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });
