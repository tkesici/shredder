// gate-8a: player-level repro of the audit defects, same script on trunk and candidate. node cmp.cjs PORT TAG
process.env.LIB5_GUITARS = 'strat,bass'; process.env.LIB5_CHARS = 'alex';
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs');
const port = +process.argv[2], tag = process.argv[3], OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/gate-8a/out/';
const R = {}; const log = (k, v) => { R[k] = v; console.log(tag, k, JSON.stringify(v)); };
const init = () => { window.__starts = 0; const o = AudioScheduledSourceNode.prototype.start; AudioScheduledSourceNode.prototype.start = function (...a) { window.__starts++; return o.apply(this, a); }; };
(async () => {
  const { browser, page, errors, bootMs } = await L.open(port, { init });
  log('bootMs', bootMs);
  try {
    // G18 aria-pressed at start
    log('ariaStart', await page.evaluate(() => [...document.querySelectorAll('[data-guitar],[data-venue],[data-char],[data-headwear],#btnToggleShades,#btnPreviewLook,#btnPreviewGuitar')].map((b) => (b.dataset.guitar || b.dataset.venue || b.dataset.char || b.dataset.headwear || b.id) + ':' + (b.classList.contains('active') ? 'A' : '-') + (b.getAttribute('aria-pressed') || 'none')).join(' ')));
    await page.waitForFunction(() => /Ready/.test(document.body.innerText), null, { timeout: 200000 }).catch(() => {});
    // G11 launch wheel: count switches of the active guitar
    const wheel = (plan) => page.evaluate(async (plan) => {
      let n = 0; const obs = new MutationObserver((ms) => { for (const m of ms) if (m.target.classList.contains('active') && !(m.oldValue || '').split(' ').includes('active')) n++; });
      document.querySelectorAll('[data-guitar]').forEach((b) => obs.observe(b, { attributes: true, attributeFilter: ['class'], attributeOldValue: true }));
      const t0 = performance.now();
      for (const [t, dy, mode] of plan) { while (performance.now() - t0 < t) await new Promise((r) => setTimeout(r, 4)); document.body.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, deltaMode: mode || 0, bubbles: true })); }
      await new Promise((r) => setTimeout(r, 600)); obs.disconnect(); return n;
    }, plan);
    const flick = []; for (let i = 0, d = 60; i < 85; i++, d *= 0.955) flick.push([i * 16, Math.max(1, d)]);
    log('wheelFlick85', await wheel(flick));
    log('wheelOneNotch', await wheel([[0, 100]]));
    log('wheel5notches120ms', await wheel([0, 120, 240, 360, 480].map((t) => [t, 100])));
    log('wheel5notches350ms', await wheel([0, 350, 700, 1050, 1400].map((t) => [t, 100])));
    log('wheelFirefox3line', await wheel([[0, 3, 1]]));
    // GN1 pill right after picking a character that is not loaded
    const pill = await page.evaluate(async () => { const t = () => (document.body.innerText.match(/Stage Ready[^\n]*|Setting the stage[^\n]*|Stage not loaded/) || [''])[0]; const a = t(); document.querySelector('[data-char="maya"]').click(); await new Promise((r) => setTimeout(r, 50)); const b = t(); return { before: a, afterPickMaya: b }; });
    await page.waitForFunction(() => window.__shredder.assets.allCharacters.has('maya') && !document.querySelector('.is-loading'), null, { timeout: 200000 }).catch(() => {});
    pill.afterLoaded = await page.evaluate(() => (document.body.innerText.match(/Stage Ready[^\n]*|Setting the stage[^\n]*/) || [''])[0]);
    log('pill', pill);
    log('ariaAfter', await page.evaluate(() => [...document.querySelectorAll('[data-guitar],[data-char]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.guitar || b.dataset.char)));
    await page.click('[data-guitar="strat"]').catch(() => {});
    await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0 });
    const C = 'window.__shredder.controller';
    // freeplay sound
    await page.keyboard.press('KeyU'); await page.waitForTimeout(150);
    const s0 = await page.evaluate(() => window.__starts);
    await page.keyboard.press('Space'); await page.keyboard.press('Digit3'); await page.waitForTimeout(300);
    log('freeplay', await page.evaluate((s0) => ({ ctx: window.__shredder.audioEngine.getContext()?.state, startsFromStrumPluck: window.__starts - s0, readout: window.__shredder.controller.lastReadout }), s0));
    // G16 bank toggle readout
    await page.keyboard.press('KeyZ'); await page.waitForTimeout(200);
    log('G16afterBank', await page.evaluate(() => ({ readout: window.__shredder.controller.lastReadout, chord: window.__shredder.controller.activeChord.name, hud: document.getElementById('hudRoot').innerText.replace(/\s+/g, ' ').slice(0, 200) })));
    await page.keyboard.press('KeyZ'); await page.waitForTimeout(150);
    // G8 bass readout
    await L.setGuitar(page, 'bass', 1500);
    await page.keyboard.press('KeyU'); await page.keyboard.press('Digit6'); await page.waitForTimeout(150);
    const r6 = await page.evaluate(() => window.__shredder.controller.lastReadout);
    await page.keyboard.press('Digit1'); await page.waitForTimeout(150);
    log('G8bass', { d6: r6, d1: await page.evaluate(() => window.__shredder.controller.lastReadout) });
    await L.setGuitar(page, 'strat', 1500);
    // G3: H then click where Settings is
    const box = await page.evaluate(() => { const r = document.getElementById('btnHudMenu').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await page.keyboard.press('KeyH'); await page.waitForTimeout(400);
    const hit = await page.evaluate((b) => { const e = document.elementFromPoint(b.x, b.y); return e ? (e.id || e.tagName) : null; }, box);
    await page.mouse.click(box.x, box.y); await page.waitForTimeout(300); const lockedAfterClick = await page.evaluate(() => !!document.pointerLockElement); await page.evaluate(() => document.exitPointerLock()); await page.waitForTimeout(300);
    const drawerAfterClick = await page.evaluate(() => !document.getElementById('rigDrawer').classList.contains('hidden'));
    if (drawerAfterClick) await page.keyboard.press('Escape');
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    const escUnderH = await page.evaluate(() => { const d = document.getElementById('rigDrawer'); const r = document.getElementById('btnCloseDrawer').getBoundingClientRect(); const e = document.elementFromPoint(r.x + 5, r.y + 5); return { open: !d.classList.contains('hidden'), closeHit: e && e.id, focus: document.activeElement && document.activeElement.id }; });
    if (escUnderH.open) { await page.click('#btnCloseDrawer'); await page.waitForTimeout(300); }
    const closedByClick = await page.evaluate(() => document.getElementById('rigDrawer').classList.contains('hidden'));
    await page.keyboard.press('KeyH'); await page.waitForTimeout(300);
    log('G3', { lockedAfterClick, hitUnderH: hit, drawerOpenedByClickUnderH: drawerAfterClick, escUnderH, closedByClick, hudBack: await page.evaluate(() => ({ op: document.getElementById('hudRoot').style.opacity, inert: document.getElementById('hudRoot').inert })) });
    // G4: tab trap in drawer
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    const seen = new Set(); let out = 0; const outs = [];
    for (let i = 0; i < 30; i++) { await page.keyboard.press(i % 7 === 6 ? 'Shift+Tab' : 'Tab'); const a = await page.evaluate(() => { const a = document.activeElement; return { id: a.id || a.tagName + (a.dataset && Object.values(a.dataset).join('')), inside: document.getElementById('rigDrawer').contains(a) }; }); seen.add(a.id); if (!a.inside) { out++; outs.push(a.id); } }
    log('G4drawerTab', { visited: seen.size, outside: out, outs: outs.slice(0, 6) });
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    log('afterDrawerClose', await page.evaluate(() => ({ open: !document.getElementById('rigDrawer').classList.contains('hidden'), focus: document.activeElement.id || document.activeElement.tagName })));
    // rhythm: G17 right-button lane, G1 two close notes, G2 band off, G7 blur, hidden tab
    await page.evaluate(() => window.__shredder.controller.setMode('rhythm')); await page.waitForTimeout(400);
    log('G17', await page.evaluate(() => { const b = document.querySelector('[data-lane="0"]'); const h = window.__shredder.controller.highway; const f = () => JSON.stringify(h.laneFlashes); const a = f(); b.dispatchEvent(new PointerEvent('pointerdown', { button: 2, bubbles: true, cancelable: true })); const r2 = f(); b.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true, cancelable: true })); return { before: a, afterRight: r2, afterLeft: f() }; }));
    await page.evaluate(() => { const sel = document.getElementById('songSelect'); for (const o of sel.options) if (/Voltage/.test(o.text)) sel.value = o.value; sel.dispatchEvent(new Event('change')); }); await page.click('#btnStartSong'); await page.waitForTimeout(1500);
    log('songStart', await page.evaluate(() => { const c = window.__shredder.controller; return { playing: c.rhythmPlaying, song: c.song.title, dur: c.song.durationSec, ctx: window.__shredder.audioEngine.getContext().state }; }));
    const band = await page.evaluate(async () => { const c = window.__shredder.controller; const w = (ms) => new Promise((r) => setTimeout(r, ms)); let a = window.__starts; await w(1500); const on = window.__starts - a; c.toggleBackingBand(); await w(300); a = window.__starts; await w(1500); const off = window.__starts - a; c.toggleBackingBand(); return { startsOn: on, startsOff: off }; });
    log('G2band', band);
    log('G1', await page.evaluate(() => { const c = window.__shredder.controller; const n = c.song.notes; let i = -1; for (let k = 0; k < n.length - 1; k++) if (n[k + 1].lane === n[k].lane && n[k + 1].timeSec - n[k].timeSec < 0.34) { i = k; break; } if (i < 0) return 'no pair'; const res = []; for (const late of [0.13, 0.17]) { c.noteStates.fill(0); const st = c.noteStates.slice(); c.songStartAudioTime = c.audio.getCurrentTime() - (n[i].timeSec + late); const h0 = c.hitsCount; c.hitRhythmLane(n[i].lane); res.push({ late, dt: +(n[i + 1].timeSec - n[i].timeSec).toFixed(3), first: c.noteStates[i], second: c.noteStates[i + 1], fb: c.highway.feedbackText }); } c.startOrRestartSong(); return res; }));
    await page.waitForTimeout(1200);
    const blur = await page.evaluate(async () => { const a = window.__shredder.audioEngine; const t0 = a.getCurrentTime(); window.dispatchEvent(new Event('blur')); await new Promise((r) => setTimeout(r, 800)); return { drawerOpen: !document.getElementById('rigDrawer').classList.contains('hidden'), ctx: a.getContext().state, clockAdv: +(a.getCurrentTime() - t0).toFixed(3) }; });
    if (blur.drawerOpen) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
    blur.afterClose = await page.evaluate(async () => { const a = window.__shredder.audioEngine; const t0 = a.getCurrentTime(); await new Promise((r) => setTimeout(r, 600)); return { ctx: a.getContext().state, clockAdv: +(a.getCurrentTime() - t0).toFixed(3), playing: window.__shredder.controller.rhythmPlaying }; });
    log('G7blur', blur);
    const hid = await page.evaluate(async () => { const a = window.__shredder.audioEngine; const w = (ms) => new Promise((r) => setTimeout(r, ms)); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); window.dispatchEvent(new Event('blur')); document.dispatchEvent(new Event('visibilitychange')); await w(300); const t0 = a.getCurrentTime(); await w(700); const r = { hiddenCtx: a.getContext().state, hiddenAdv: +(a.getCurrentTime() - t0).toFixed(3) }; delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); await w(400); r.backCtx = a.getContext().state; r.drawerOpen = !document.getElementById('rigDrawer').classList.contains('hidden'); return r; });
    if (hid.drawerOpen) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
    hid.afterResume = await page.evaluate(async () => { const a = window.__shredder.audioEngine; const t0 = a.getCurrentTime(); await new Promise((r) => setTimeout(r, 600)); return { ctx: a.getContext().state, adv: +(a.getCurrentTime() - t0).toFixed(3) }; });
    log('hiddenTabInSong', hid);
    // freeplay hidden tab and back
    await page.click('#btnStopSong').catch(() => {}); await page.evaluate(() => window.__shredder.controller.setMode('freeplay')); await page.waitForTimeout(300);
    log('hiddenTabFreeplay', await page.evaluate(async () => { const a = window.__shredder.audioEngine; const w = (ms) => new Promise((r) => setTimeout(r, ms)); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); await w(400); const h = a.getContext().state; delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); await w(400); return { hidden: h, back: a.getContext().state, drawer: !document.getElementById('rigDrawer').classList.contains('hidden') }; }));
    await L.shot(page, OUT + tag + '_stage.jpg');
  } catch (e) { log('EXC', String(e).slice(0, 400)); }
  log('errors', errors.slice(0, 10));
  require('fs').writeFileSync(OUT + tag + '_cmp.json', JSON.stringify(R, null, 1));
  await browser.close();
})();
