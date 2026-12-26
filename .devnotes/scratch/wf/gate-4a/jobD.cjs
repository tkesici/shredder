// Scope 4: rhythm mode in first person, guitar change by wheel, change during a chord change, hidden tab, resize, narrow window.
const L = require('./g.cjs');
(async () => {
  const { browser, page, errors, bootMs } = await L.open(5178);
  L.log('boot', bootMs);
  await L.enter(page);
  await page.keyboard.press('KeyV'); await L.settled(page);
  await page.click('#btnHudMode'); await L.step(page, 3);
  L.log('mode button', await page.evaluate(() => ({ btn: document.getElementById('btnHudMode').textContent, panelHidden: document.getElementById('rhythmPanel').classList.contains('hidden'), mode: window.__shredder.controller.mode })));
  await L.shot(page, 'D', 'rhythm_idle_hud');
  const a = await L.n(page);
  await page.click('#btnStartSong');
  const lanes = ['KeyJ', 'KeyK', 'KeyL', 'KeyU'];
  for (let k = 0; k < 10; k++) { await L.step(page, 4); await page.keyboard.press(lanes[k % 4]); if (k % 3 === 1) await L.shot(page, 'D', 'rhythm_play_' + k + '_hud'); }
  const f = await L.frames(page, a); const seq = []; for (const x of f) { const key = x.chord + ' -> ' + x.held; if (seq[seq.length - 1] !== key) seq.push(key); }
  L.log('rhythm chord -> held shape, in order', seq);
  L.log('rhythm state', await page.evaluate(() => { const c = window.__shredder.controller; return { playing: c.songPlaying ?? c.isSongPlaying ?? null, score: document.getElementById('hudRhythmScore').textContent, combo: document.getElementById('hudRhythmCombo').textContent }; }));
  await L.cap(page, 1, 'rhythm_canvas', 'D');
  await page.click('#btnStopSong'); await L.step(page, 2); await page.click('#btnHudMode'); await L.step(page, 3);
  L.log('back to', await page.evaluate(() => window.__shredder.controller.mode), await L.hands(page));
  // Guitar change by mouse wheel in first person.
  await page.mouse.move(480, 240);
  for (const tag of ['wheel1', 'wheel2']) { const n0 = await L.n(page); await L.arm(page, 3, tag + '_first'); await page.mouse.wheel(0, 120); await L.collect(page, 'D'); await L.step(page, 8); await L.cap(page, 1, tag + '_after', 'D'); const fr = await L.frames(page, n0); L.log(tag, await L.hands(page), 'cb ms', fr.slice(0, 4).map((x) => +x.cb.toFixed(0)), 'pitch', fr.map((x) => +(x.pitch * 57.3).toFixed(1)).join(' ')); }
  // A guitar change in the middle of a chord change.
  await page.keyboard.press('KeyY'); await L.step(page, 8);
  { const n0 = await L.n(page); await L.arm(page, 4, 'midchange_first'); await page.keyboard.press('KeyL'); await page.mouse.wheel(0, 120); await L.collect(page, 'D'); await L.step(page, 8); await L.cap(page, 1, 'midchange_after', 'D'); L.log('midchange', await L.hands(page)); }
  { await L.arm(page, 4, 'midchange2_first'); await page.keyboard.press('KeyK'); await L.step(page, 1); await page.mouse.wheel(0, -120); await page.waitForTimeout(200); await page.mouse.wheel(0, -120); await L.collect(page, 'D'); await L.step(page, 8); await L.cap(page, 1, 'midchange2_after', 'D'); L.log('midchange2', await L.hands(page)); }
  // Hidden tab and return: frames stop, the page is told it is hidden, then shown again.
  { const before = await L.st(page);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); window.__pause = true; });
    await page.waitForTimeout(4000);
    await page.evaluate(() => { delete document.hidden; delete document.visibilityState; window.__rec.tag = 'unhide'; window.__rec.cap = 3; window.__pause = false; document.dispatchEvent(new Event('visibilitychange')); });
    const n0 = before.n; await L.collect(page, 'D'); const fr = await L.frames(page, n0); L.log('unhide', await L.st(page), 'eye step', fr.slice(1).map((x, i) => +Math.hypot(x.p[0] - fr[i].p[0], x.p[1] - fr[i].p[1], x.p[2] - fr[i].p[2]).toFixed(3))); }
  // Resize: narrow, wide, back.
  await page.setViewportSize({ width: 480, height: 800 }); await L.step(page, 4); await page.keyboard.press('KeyJ'); await L.step(page, 5);
  await L.shot(page, 'D', 'narrow480_hud'); L.log('narrow', await L.hands(page), await page.evaluate(() => { const c = window.__shredder.stageScene; return { aspect: c.camera.aspect, canvas: [c.engine.renderer.domElement.width, c.engine.renderer.domElement.height] }; }));
  await page.click('#btnHudMode'); await L.step(page, 3); await L.shot(page, 'D', 'narrow480_rhythm_hud'); await page.click('#btnHudMode'); await L.step(page, 2);
  await page.setViewportSize({ width: 1400, height: 560 }); await L.step(page, 4); await L.shot(page, 'D', 'wide1400_hud'); L.log('wide', await L.hands(page));
  await page.setViewportSize({ width: 960, height: 600 }); await L.step(page, 4); await L.shot(page, 'D', 'back960_hud'); L.log('back', await L.hands(page));
  L.log('errors', errors.filter((e) => !/ReadPixels/.test(e)));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
