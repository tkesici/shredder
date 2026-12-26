const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const res = {}; const log = (k, v) => { res[k] = v; console.log(k, JSON.stringify(v)); };
(async () => {
  const { browser, page, errors } = await L.open(5194, { width: 1100, height: 720 });
  await page.click('#btnEnterStage');
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 180000 });
  await page.waitForTimeout(600);
  await page.evaluate(() => { const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false; });
  // G1: earliest vs closest
  log('G1', await page.evaluate(async () => {
    const s = window.__shredder, c = s.controller, a = s.audioEngine;
    const fr = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    c.selectSong('voltage-overload'); c.startOrRestartSong();
    const n = c.song.notes; let k = -1;
    for (let i = 0; i + 1 < n.length; i++) if (n[i].lane === n[i + 1].lane && n[i + 1].timeSec - n[i].timeSec < 0.25) { k = i; break; }
    const real = a.getCurrentTime; const start = c.songStartAudioTime; let fake = start; a.getCurrentTime = () => fake;
    const out = { k, gap: +(n[k + 1].timeSec - n[k].timeSec).toFixed(4) };
    // walk the song up to just before note k, hitting everything on time
    for (let i = 0; i < k; i++) { fake = start + n[i].timeSec; await fr(); c.hitRhythmLane(n[i].lane); }
    const h0 = c.hitsCount, m0 = c.missesCount;
    fake = start + n[k].timeSec + 0.13; await fr(); c.hitRhythmLane(n[k].lane); out.p1 = { st: [c.noteStates[k], c.noteStates[k + 1]], fb: c.highway.feedbackText };
    fake = start + n[k + 1].timeSec + 0.13; await fr(); c.hitRhythmLane(n[k].lane); out.p2 = { st: [c.noteStates[k], c.noteStates[k + 1]], fb: c.highway.feedbackText, dHits: c.hitsCount - h0, dMiss: c.missesCount - m0, combo: c.combo };
    a.getCurrentTime = real; c.stopSong(); return out;
  }));
  // G4b: song started from behind the open drawer
  await page.evaluate(() => window.__shredder.controller.setMode('rhythm'));
  await page.waitForTimeout(200);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  const g4 = { active0: await page.evaluate(() => document.activeElement.id) };
  await page.keyboard.press('Shift+Tab'); g4.afterShiftTab = await page.evaluate(() => ({ id: document.activeElement.id, inside: document.getElementById('rigDrawer').contains(document.activeElement) }));
  let n = null; for (let i = 0; i < 30; i++) { if (await page.evaluate(() => document.activeElement.id) === 'btnStartSong') { n = i + 1; break; } await page.keyboard.press('Shift+Tab'); }
  g4.reachedPlay = n;
  if (n) { await page.keyboard.press('Enter'); await page.waitForTimeout(1500); }
  g4.state = await page.evaluate(() => { const s = window.__shredder, c = s.controller; return { drawerOpen: !document.getElementById('rigDrawer').classList.contains('hidden'), playing: c.rhythmPlaying, input: c.playInputEnabled, ctx: s.audioEngine.getContext().state, held: s.audioEngine.heldSuspended, elapsed: +(s.audioEngine.getCurrentTime() - c.songStartAudioTime).toFixed(2) }; });
  await page.evaluate(() => window.__shredder.controller.stopSong());
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  g4.recap = await page.evaluate(async () => { const c = window.__shredder.controller; c.startOrRestartSong(); c.finishSong(); await new Promise((r) => setTimeout(r, 100)); return { open: !document.getElementById('recapModal').classList.contains('hidden'), active: document.activeElement.id, autofocus: !!document.querySelector('#recapModal [data-autofocus]') }; });
  await page.keyboard.press('Tab'); g4.recapTab = await page.evaluate(() => ({ id: document.activeElement.id, inside: document.getElementById('recapModal').contains(document.activeElement) }));
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  log('G4', g4);
  await page.evaluate(() => window.__shredder.controller.setMode('freeplay')); await page.waitForTimeout(150);
  // G3
  await page.keyboard.press('KeyH'); await page.waitForTimeout(200);
  const b = await page.evaluate(() => { const r = document.getElementById('btnHudMenu').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, op: getComputedStyle(document.getElementById('hudRoot')).opacity }; });
  await page.mouse.click(b.x, b.y); await page.waitForTimeout(250);
  b.drawerOpened = await page.evaluate(() => !document.getElementById('rigDrawer').classList.contains('hidden'));
  log('G3', b);
  await page.keyboard.press('Escape'); await page.keyboard.press('KeyH');
  // G16 / G17 / G8 readout / E5
  log('misc', await page.evaluate(async () => {
    const s = window.__shredder, c = s.controller, a = s.audioEngine; const out = {};
    const tap = (code, key) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code, key, bubbles: true })); };
    tap('KeyU', 'u'); c.toggleChordBank(); await new Promise((r) => setTimeout(r, 100));
    out.G16 = { hud: document.getElementById('hudChord').textContent, active: c.activeChord.name }; c.toggleChordBank();
    c.setMode('rhythm'); c.highway.laneFlashes[1] = 0; document.querySelector('[data-lane="1"]').dispatchEvent(new PointerEvent('pointerdown', { button: 2, buttons: 2, bubbles: true, cancelable: true })); out.G17flash = c.highway.laneFlashes[1]; c.setMode('freeplay');
    const ctx = a.getContext(); const sl = (ms) => new Promise((r) => setTimeout(r, ms));
    a.suspend(); await sl(300); const st0 = ctx.state; a.resume(); a.suspend(); await sl(400); out.E5 = { st0, state: ctx.state, held: a.heldSuspended }; a.resume(); await sl(200);
    return out;
  }));
  log('errors', errors.slice(0, 10));
  require('fs').writeFileSync('/tmp/claude-0/s/767637191183/scratchpad/wf/audit2-gameplay-verify/out/v1.json', JSON.stringify(res, null, 1));
  await browser.close();
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });
