// Run A2: HUD / dialogs / highway DOM checks against the baseline (port 5173).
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
  const pauseStage = () => page.evaluate(() => { const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false; });
  await pauseStage();
  await page.waitForTimeout(300);
  const active = () => page.evaluate(() => { const a = document.activeElement; return a ? (a.id || (a.dataset && (a.dataset.lane !== undefined ? 'lane' + a.dataset.lane : a.dataset.stageGuitar || a.dataset.cam)) || a.tagName) : null; });
  const inDialog = (id) => page.evaluate((id) => document.getElementById(id).contains(document.activeElement), id);
  const hidden = (id) => page.evaluate((id) => document.getElementById(id).classList.contains('hidden'), id);
  const st = (expr) => page.evaluate(new Function('const s = window.__shredder; const c = s.controller; return ' + expr));
  const key = async (k, wait = 150) => { await page.keyboard.press(k); await page.waitForTimeout(wait); };

  // ---- G4a drawer focus trap (freeplay)
  await key('Escape', 250);
  const a1 = { drawerOpen: !(await hidden('rigDrawer')), active: await active() };
  await key('Shift+Tab'); a1.afterShiftTab = await active(); a1.afterShiftTabInDialog = await inDialog('rigDrawer');
  await key('Escape', 250); a1.closed = await hidden('rigDrawer');
  log('G4a_drawer_focus_trap', a1);

  // ---- G4c focus restore
  await page.focus('#btnHudMenu'); await key('Enter', 250);
  const a3 = { drawerOpen: !(await hidden('rigDrawer')), activeOpen: await active() };
  await key('Escape', 250); a3.activeAfterClose = await active(); a3.closed = await hidden('rigDrawer');
  log('G4c_focus_restore', a3);

  // ---- rhythm mode
  await page.click('#btnHudMode'); await page.waitForTimeout(400);
  log('mode', await st('c.mode'));

  // ---- G17 right mouse button on a lane button
  const g17 = await page.evaluate(() => { const c = window.__shredder.controller; const a = c.audio; let n = 0; const o = a.strum; a.strum = function (...x) { n++; return o.apply(a, x); }; window.__g17 = () => { a.strum = o; return n; }; const r = document.querySelector('[data-lane="2"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, before: c.lastReadout }; });
  await page.mouse.click(g17.x, g17.y, { button: 'right' }); await page.waitForTimeout(150);
  g17.strumsAfterRightClick = await page.evaluate(() => window.__g17()); g17.after = await st('c.lastReadout');
  log('G17_right_click_lane', g17);

  // ---- G4b start a song from behind the open drawer with the keyboard
  await key('Escape', 250);
  const a2 = { drawerOpen: !(await hidden('rigDrawer')), path: [] };
  for (let i = 0; i < 12; i++) { await key('Shift+Tab', 60); const id = await active(); a2.path.push(id); if (id === 'btnStartSong') break; }
  a2.focusInsideDialog = await inDialog('rigDrawer');
  await key('Enter', 500);
  Object.assign(a2, await page.evaluate(() => { const s = window.__shredder, c = s.controller; return { playing: c.rhythmPlaying, inputEnabled: c.playInputEnabled, ctxState: s.audioEngine.getContext().state, drawerStillOpen: !document.getElementById('rigDrawer').classList.contains('hidden'), startLabel: document.getElementById('btnStartSong').textContent.trim() }; }));
  await page.evaluate(() => { window.__shredder.controller.songStartAudioTime -= 3.4; });
  await page.waitForTimeout(900);
  Object.assign(a2, await st('({ elapsed: +c.songElapsed.toFixed(2), misses: c.missesCount, hits: c.hitsCount })'));
  await page.keyboard.press('KeyJ'); await page.waitForTimeout(100); a2.hitsAfterLaneKey = await st('c.hitsCount');
  await key('Escape', 250); a2.closedByEsc = await hidden('rigDrawer');
  await page.evaluate(() => { window.__shredder.controller.stopSong(); document.activeElement && document.activeElement.blur(); });
  log('G4b_song_started_behind_drawer', a2);

  // ---- G4d recap focus
  await page.evaluate(() => { const c = window.__shredder.controller; c.startOrRestartSong(); c.songStartAudioTime -= c.song.durationSec - 0.3; });
  await page.waitForFunction(() => !document.getElementById('recapModal').classList.contains('hidden'), null, { timeout: 20000 });
  const a4 = { active: await active(), focusInsideRecap: await inDialog('recapModal'), autofocusEls: await page.evaluate(() => document.querySelectorAll('#recapModal [data-autofocus]').length) };
  await key('Tab'); a4.afterTab = await active(); a4.afterTabInsideRecap = await inDialog('recapModal');
  let tabs = 1; while (!(await inDialog('recapModal')) && tabs < 30) { await key('Tab', 40); tabs++; } a4.tabsToReachRecap = tabs; a4.reached = await active();
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await key('Escape', 250); a4.closedByEsc = await hidden('recapModal');
  log('G4d_recap_focus', a4);

  // ---- G3 minimal HUD (H)
  await page.evaluate(() => { document.getElementById('toastContainer').innerHTML = ''; });
  await key('KeyH', 400);
  const g3 = await page.evaluate(() => {
    const root = document.getElementById('hudRoot');
    const out = { inlineOpacity: root.style.opacity, inlinePointerEvents: root.style.pointerEvents, toastAfterH: document.getElementById('toastContainer').textContent, pts: {} };
    for (const sel of ['#btnHudMode', '#btnHudMenu', '#btnStartSong', '#rhythmCanvas', '[data-lane="0"]', '#songSelect']) {
      const el = document.querySelector(sel); const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; const hit = document.elementFromPoint(x, y);
      out.pts[sel] = { x: Math.round(x), y: Math.round(y), computedPE: getComputedStyle(el).pointerEvents, hit: hit ? (hit.id || hit.className.toString().slice(0, 30) || hit.tagName) : null, hitIsSelfOrChild: !!hit && el.contains(hit) };
    }
    return out;
  });
  const modeBefore = await st('c.mode');
  await page.mouse.click(g3.pts['#btnHudMenu'].x, g3.pts['#btnHudMenu'].y); await page.waitForTimeout(250);
  g3.clickInvisibleSettingsOpensDrawer = !(await hidden('rigDrawer'));
  if (g3.clickInvisibleSettingsOpensDrawer) await key('Escape', 250);
  await page.mouse.click(g3.pts['#btnHudMode'].x, g3.pts['#btnHudMode'].y); await page.waitForTimeout(250);
  g3.modeBeforeAfterInvisibleClick = [modeBefore, await st('c.mode')];
  await key('KeyH', 300); g3.restoredOpacity = await page.evaluate(() => document.getElementById('hudRoot').style.opacity);
  log('G3_minimal_hud', g3);
  if ((await st('c.mode')) !== 'rhythm') { await page.click('#btnHudMode'); await page.waitForTimeout(300); }

  // ---- G12 toast under the drawer
  await key('Escape', 250);
  const pr = await page.evaluate(() => { const r = document.querySelector('[data-preset="lead"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(pr.x, pr.y); await page.waitForTimeout(350);
  const g12 = await page.evaluate(() => { const t = document.getElementById('toastContainer'); const r = t.getBoundingClientRect(); const z = (el) => getComputedStyle(el).zIndex; return { toast: t.textContent, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], toastZ: z(t), hudRootZ: z(document.getElementById('hudRoot')), drawerZ: z(document.getElementById('rigDrawer')), toastParent: t.parentElement.id, drawerBackdrop: getComputedStyle(document.getElementById('rigDrawer')).backdropFilter, drawerBg: getComputedStyle(document.getElementById('rigDrawer')).backgroundColor }; });
  await page.screenshot({ path: `${OUT}/toast_under_drawer.png`, clip: { x: 400, y: 0, width: 300, height: 60 } });
  await key('Escape', 250);
  await page.mouse.click(5, 300); await key('KeyM', 350);
  g12.toastNoDrawer = await page.evaluate(() => document.getElementById('toastContainer').textContent);
  await page.screenshot({ path: `${OUT}/toast_normal.png`, clip: { x: 400, y: 0, width: 300, height: 60 } });
  await key('KeyM', 100);
  log('G12_toast_under_drawer', g12);

  // ---- G10 device pixel ratio change / resize of the highway
  const cdp = await page.context().newCDPSession(page);
  const cv = () => page.evaluate(() => { const c = document.getElementById('rhythmCanvas'); return { dpr: devicePixelRatio, backing: [c.width, c.height], css: [c.clientWidth, c.clientHeight], inner: [innerWidth, innerHeight] }; });
  const g10 = { before: await cv() };
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 720, deviceScaleFactor: 2, mobile: false }); await page.waitForTimeout(700);
  g10.afterDpr2 = await cv();
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 700, deviceScaleFactor: 2, mobile: false }); await page.waitForTimeout(700);
  g10.afterWindowResizeAtDpr2 = await cv();
  await page.evaluate(() => { const c = window.__shredder.controller; c.setMode('freeplay'); }); await page.waitForTimeout(300);
  await page.evaluate(() => { const c = window.__shredder.controller; c.setMode('rhythm'); }); await page.waitForTimeout(500);
  g10.afterModeRoundTrip = await cv();
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 600, height: 720, deviceScaleFactor: 1, mobile: false }); await page.waitForTimeout(700);
  g10.narrow600 = await cv();
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 720, deviceScaleFactor: 1, mobile: false }); await page.waitForTimeout(700);
  g10.restored = await cv();
  log('G10_highway_dpr', g10);

  // ---- G6 input-to-handler delay with the 3D loop running
  await page.evaluate(() => { const c = window.__shredder.controller; c.setMode('freeplay'); window.__lags = []; window.addEventListener('keydown', (e) => { if (e.isTrusted && e.code === 'KeyX') window.__lags.push(+(performance.now() - e.timeStamp).toFixed(1)); }, true); window.__shredder.stageScene.start(); });
  await page.waitForTimeout(1500);
  for (let i = 0; i < 8; i++) { await page.keyboard.press('KeyX'); await page.waitForTimeout(330); }
  const g6 = await page.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t < 3000) requestAnimationFrame(f); else r({ lagsMs: window.__lags, rafPerSec: +(n / 3).toFixed(1) }); }; requestAnimationFrame(f); }));
  log('G6_input_delay', g6);

  log('errors', errors);
  fs.writeFileSync(`${OUT}/runA2.json`, JSON.stringify(res, null, 1));
  await browser.close();
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });
