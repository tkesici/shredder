const { chromium } = require('playwright');
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/load-review/out/logic';
const START = Date.now(); const results = []; let failed = 0;
const check = (name, ok, info = '') => { console.log(`[${((Date.now() - START) / 1000).toFixed(0)}s] ${ok ? 'PASS' : 'FAIL'} ${name} ${info}`); results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${info !== '' ? ' :: ' + info : ''}`); if (!ok) failed++; };
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 }, deviceScaleFactor: 1 });
  const logs = [];
  page.on('pageerror', e => logs.push('PAGEERROR ' + e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ' ' + m.text().slice(0, 240) + ' @' + (m.location().url || '').split('/').pop() + ':' + m.location().lineNumber); });
  // Test-only shim while another engineer's StageScene/ConcertRenderer edit is half-landed (does not touch the working tree)
  await page.route('**/src/game/StageScene.ts*', async (route) => { const r = await route.fetch(); const body = (await r.text()).replace('this.engine.precompileEnvironments(', 'this.engine.precompileEnvironments?.('); await route.fulfill({ response: r, body }); });
  const t0 = Date.now();
  await page.goto(`http://localhost:${process.argv[2] || 5196}/`);
  await page.waitForFunction(() => (!document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder && window.__shredder.controller) || !document.getElementById('fatalError').classList.contains('hidden'), null, { timeout: 300000 });
  if (await page.evaluate(() => !document.getElementById('fatalError').classList.contains('hidden'))) { console.log('BOOT FAILED (fatal overlay shown)\n' + logs.join('\n')); await browser.close(); process.exit(2); }
  console.log('boot ms', Date.now() - t0);
  const txt = (id) => page.evaluate((id) => document.getElementById(id).textContent.trim(), id);
  const hidden = (id) => page.evaluate((id) => document.getElementById(id).classList.contains('hidden'), id);
  const pressed = (sel) => page.evaluate((sel) => document.querySelector(sel).getAttribute('aria-pressed'), sel);
  const key = async (k, wait = 120) => { await page.keyboard.press(k); await page.waitForTimeout(wait); };
  const st = (expr) => page.evaluate(new Function('const s = window.__shredder; const c = s.controller; return ' + expr));
  await page.screenshot({ path: `${OUT}/01_launch.jpg`, type: 'jpeg', quality: 80 });
  // Software GL renders the 3D stage at ~1 fps, which starves timers. Pausing the stage's own render loop lets the game-logic loop run at full rate.
  const pauseStage = () => page.evaluate(() => { const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false; });
  const resumeStage = () => page.evaluate(() => window.__shredder.stageScene.start());

  const clickMs = await page.evaluate(() => { const t = performance.now(); document.getElementById('btnEnterStage').click(); return performance.now() - t; });
  console.log('enterStage click handler ms', clickMs.toFixed(1));
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 120000 });   // load-1: Enter waits for the audience
  await page.waitForTimeout(800);
  check('hud visible after Enter Stage', !(await hidden('hudRoot')) && await hidden('launchScreen'));
  check('audio context running', (await st('s.audioEngine.getContext().state')) === 'running', await st('s.audioEngine.getContext().state'));
  check('initial chord readout', (await txt('hudChord')) === 'Em', await txt('hudChord'));
  check('rig line', (await txt('hudRigSub')) === 'Stratocaster Red · Clean · Arena Hall', await txt('hudRigSub'));

  // idle HUD churn
  const idleMuts = await page.evaluate(() => new Promise(res => { let n = []; const mo = new MutationObserver(l => { for (const m of l) n.push(m.type + ':' + (m.target.id || m.target.parentElement?.id || m.target.nodeName) + ':' + (m.attributeName || '')); }); for (const id of ['hudRoot', 'rigDrawer']) mo.observe(document.getElementById(id), { subtree: true, childList: true, attributes: true, characterData: true }); setTimeout(() => { mo.disconnect(); res(n); }, 3000); }));
  check('no HUD DOM mutations while idle (3 s)', idleMuts.length === 0, idleMuts.join(' '));

  // Freeplay WASD-scheme chords (alt keys)
  const wasdChords = { KeyY: 'E', KeyU: 'Em', KeyI: 'A', KeyP: 'Am', KeyR: 'D', KeyT: 'Dm', KeyJ: 'G', KeyK: 'C', KeyL: 'F', KeyN: 'B7' };
  for (const [k, name] of Object.entries(wasdChords)) { await key(k); const got = await txt('hudChord'); check(`chord ${k} -> ${name}`, got === name, got); }
  const scoreBefore = await st('c.score'); await key('Space'); check('Space strums (freeplay score increases)', (await st('c.score')) > scoreBefore);
  await page.keyboard.down('Shift'); await key('Space'); await page.keyboard.up('Shift');
  const strings = ['E4', 'B3', 'G3', 'D3', 'A2', 'E2']; await key('KeyU');
  const emFrets = [0, 0, 0, 2, 2, 0]; const names = ['E4', 'B3', 'G3', 'E3', 'B2', 'E2'];
  for (let i = 0; i < 6; i++) { await key('Digit' + (i + 1)); const got = await txt('hudChord'); check(`string ${i + 1} pluck readout`, got === `${names[i]} · Em`, got); }
  // layout independence: Turkish-Q style event (key = dotless i, code KeyI) must still play chord A
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ı', code: 'KeyI', bubbles: true }))); await page.waitForTimeout(120);
  check('layout-independent chord key (key="ı", code=KeyI) -> A', (await txt('hudChord')) === 'A', await txt('hudChord'));
  // Ctrl+R must not strum
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'u', code: 'KeyU', ctrlKey: true, bubbles: true }))); await page.waitForTimeout(100);
  check('Ctrl+key ignored', (await txt('hudChord')) === 'A', await txt('hudChord'));

  // camera
  const views = []; for (let i = 0; i < 4; i++) { await key('KeyV', 200); views.push(await txt('btnHudView')); }
  check('V cycles camera', views.join(',') === 'POV,Front,Arena,TPS', views.join(','));
  check('camera aria-pressed synced', (await pressed('[data-cam="0"]')) === 'true' && (await pressed('[data-cam="1"]')) === 'false');

  // drawer
  await key('Escape', 200); check('Esc opens drawer', !(await hidden('rigDrawer')));
  await page.screenshot({ path: `${OUT}/03_drawer.jpg`, type: 'jpeg', quality: 80 });
  await key('KeyY'); check('play keys gated while drawer open', (await txt('hudChord')) === 'A', await txt('hudChord'));
  await key('KeyM'); check('M toggles palm mute (drawer open)', (await pressed('#btnPalmMute')) === 'true');
  await key('KeyM'); check('M toggles palm mute off', (await pressed('#btnPalmMute')) === 'false');
  await key('Escape', 200); check('Esc closes drawer', await hidden('rigDrawer'));
  await key('KeyO', 200); check('O opens drawer', !(await hidden('rigDrawer')));
  await key('KeyO', 200); check('O closes drawer', await hidden('rigDrawer'));
  await key('KeyY'); check('play keys work again after drawer closes', (await txt('hudChord')) === 'E', await txt('hudChord'));

  // toggles
  await key('KeyB'); check('B turns backing band off', (await pressed('#btnBackingBand')) === 'false');
  await key('KeyB'); check('B turns backing band on', (await pressed('#btnBackingBand')) === 'true');
  await key('KeyZ'); check('Z -> power chords', (await txt('btnChordBank')) === 'Power Chords [Z]', await txt('btnChordBank'));
  await key('KeyY'); check('power chord E5', (await txt('hudChord')) === 'E5', await txt('hudChord'));
  await key('KeyZ'); check('Z -> open chords', (await txt('btnChordBank')) === 'Open Chords [Z]');
  await key('PageDown', 400); await page.waitForFunction(() => !document.querySelector('.is-loading'), null, { timeout: 120000 }); await page.waitForTimeout(300); /* load-1: first pick of a guitar on the stage is prepared behind a busy state */ check('PageDown cycles guitar', (await txt('hudRigSub')).startsWith('Les Paul Standard · Crunch'), await txt('hudRigSub'));
  await key('PageUp', 400); check('PageUp cycles guitar back', (await txt('hudRigSub')).startsWith('Stratocaster Red · Clean'), await txt('hudRigSub'));
  await key('KeyH', 300); check('H hides HUD', (await page.evaluate(() => document.getElementById('hudRoot').style.opacity)) === '0');
  await key('KeyH', 300); check('H shows HUD', (await page.evaluate(() => document.getElementById('hudRoot').style.opacity)) === '');
  await key('Enter', 300);
  await page.screenshot({ path: `${OUT}/02_freeplay.jpg`, type: 'jpeg', quality: 80 });

  // movement (WASD) and stuck-key regression
  const pos = () => st('[s.stageScene.guitarist.root.position.x, s.stageScene.guitarist.root.position.z]');
  const p0 = await pos(); await page.keyboard.down('KeyD'); await page.waitForTimeout(700); await page.keyboard.up('KeyD'); const p1 = await pos();
  check('WASD: D moves the guitarist', Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 0.05, JSON.stringify([p0, p1]));
  await page.evaluate(() => { const ev = (t, key, code) => window.dispatchEvent(new KeyboardEvent(t, { key, code, bubbles: true })); ev('keydown', 'a', 'KeyA'); ev('keyup', 'A', 'KeyA'); });
  await page.waitForTimeout(150);
  check('no stuck movement when key case changes between down/up', (await st('s.stageScene.inputVec.lengthSq()')) === 0);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(100); await page.evaluate(() => window.dispatchEvent(new Event('blur'))); await page.waitForTimeout(100);
  check('window blur releases movement', (await st('s.stageScene.inputVec.lengthSq()')) === 0); await page.keyboard.up('KeyW');

  // move scheme -> arrows
  await key('Escape', 200); await page.click('#btnMoveScheme'); await page.waitForTimeout(150);
  check('scheme toggled to Arrow Keys', (await txt('moveSchemeText')) === 'Arrow Keys' && (await txt('freeplayHint')).startsWith('Arrow Keys Move'), await txt('freeplayHint'));
  await key('Escape', 200);
  await key('KeyQ'); check('arrows scheme chord Q -> E', (await txt('hudChord')) === 'E', await txt('hudChord'));
  await key('KeyS'); check('arrows scheme chord S -> G', (await txt('hudChord')) === 'G', await txt('hudChord'));
  const p2 = await pos(); await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(700); await page.keyboard.up('ArrowLeft'); const p3 = await pos();
  check('arrows: ArrowLeft moves the guitarist', Math.hypot(p3[0] - p2[0], p3[1] - p2[1]) > 0.05, JSON.stringify([p2, p3]));
  await page.keyboard.down('KeyA'); await page.waitForTimeout(300); const aVec = await st('s.stageScene.inputVec.lengthSq()'); await page.keyboard.up('KeyA');
  check('arrows: A is a chord key, not movement', aVec === 0 && (await txt('hudChord')) === 'Dm', `${aVec} ${await txt('hudChord')}`);
  check('lane labels follow scheme', (await page.evaluate(() => [...document.querySelectorAll('.lane-key')].map(e => e.textContent).join(''))) === 'ASDF');
  await key('Escape', 200); await page.click('#btnMoveScheme'); await key('Escape', 200);
  check('scheme back to WASD', (await txt('moveSchemeText')) === 'WASD' && (await page.evaluate(() => [...document.querySelectorAll('.lane-key')].map(e => e.textContent).join(''))) === 'JKLU');

  await pauseStage();
  // freeplay groove scheduling: count scheduled kicks over 3 s (110 BPM -> 3 kicks per bar of 2.18 s)
  const grooveSteps = await page.evaluate(() => new Promise(res => { const b = window.__shredder.controller.bandAudio; const orig = b.playHiHat.bind(b); const times = []; b.playHiHat = (o, w) => { times.push(w); orig(o, w); }; setTimeout(() => { b.playHiHat = orig; res(times); }, 3000); }));
  const gaps = grooveSteps.slice(1).map((t, i) => t - grooveSteps[i]); const eighth = 60 / 110 / 2;
  check('freeplay groove is scheduled on an exact audio-clock grid', grooveSteps.length >= 9 && gaps.every(g => Math.abs(g - eighth) < 1e-6), `${grooveSteps.length} steps, max gap err ${Math.max(...gaps.map(g => Math.abs(g - eighth))).toExponential(1)}`);

  // rhythm mode
  await page.click('#btnHudMode'); await page.waitForTimeout(400);
  check('mode button -> Rhythm', (await txt('btnHudMode')) === 'Rhythm' && !(await hidden('rhythmPanel')) && await hidden('freeplayHint'));
  const cv = await page.evaluate(() => { const c = document.getElementById('rhythmCanvas'); return [c.width, c.height, c.clientWidth, c.clientHeight, devicePixelRatio]; });
  check('highway backing store matches CSS size x DPR', cv[0] === Math.round(cv[2] * cv[4]) && cv[1] === Math.round(cv[3] * cv[4]), cv.join(','));
  check('songs listed', (await page.evaluate(() => document.getElementById('songSelect').options.length)) === 3, await page.evaluate(() => [...document.getElementById('songSelect').options].map(o => o.textContent).join(' | ')));
  await key('KeyJ'); check('lane key before song start strums bank chord', (await txt('hudChord')) === 'E', await txt('hudChord'));
  await resumeStage(); await page.waitForTimeout(1500); await page.screenshot({ path: `${OUT}/04_rhythm_idle.jpg`, type: 'jpeg', quality: 80 }); await pauseStage();
  // idle rhythm: highway must not redraw when nothing changes
  await page.waitForTimeout(1200);
  const idleDraws = await page.evaluate(() => new Promise(res => { const ctx = document.getElementById('rhythmCanvas').getContext('2d'); const orig = ctx.clearRect.bind(ctx); let n = 0; ctx.clearRect = (...a) => { n++; orig(...a); }; setTimeout(() => { ctx.clearRect = orig; res(n); }, 1500); }));
  check('idle highway skips redraws', idleDraws === 0, idleDraws);

  await page.click('#btnStartSong'); await page.waitForTimeout(300);
  check('Play -> Restart label, song playing', (await txt('btnStartSong')) === 'Restart' && await st('c.rhythmPlaying'));
  // bot: hit the first 12 notes from the chart using the audio clock
  const bot = await page.evaluate(() => new Promise(res => {
    const c = window.__shredder.controller; const ctx = window.__shredder.audioEngine.getContext(); const codes = ['KeyJ', 'KeyK', 'KeyL', 'KeyU'];
    const notes = c.song.notes; let i = 0; const N = 12;
    const iv = setInterval(() => { const el = ctx.currentTime - c.songStartAudioTime;
      while (i < N && el >= notes[i].timeSec - 0.01) { const code = codes[notes[i].lane]; window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code.slice(3).toLowerCase(), bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code.slice(3).toLowerCase(), bubbles: true })); i++; }
      if (i >= N) { clearInterval(iv); setTimeout(() => res({ score: c.score, combo: c.combo, hits: c.hitsCount, misses: c.missesCount, elapsed: c.songElapsed }), 150); } }, 4);
  }));
  check('bot hits 12/12 notes on the audio clock', bot.hits === 12 && bot.misses === 0 && bot.combo === 12, JSON.stringify(bot));
  check('HUD score/combo reflect hits', (await txt('hudRhythmCombo')) === '12x' && Number((await txt('hudRhythmScore')).replace(/,/g, '')) === bot.score, `${await txt('hudRhythmScore')} ${await txt('hudRhythmCombo')}`);
  const fps = await page.evaluate(() => new Promise(res => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t < 1000) requestAnimationFrame(f); else res(n); }; requestAnimationFrame(f); }));
  console.log('logic-loop frames/s with 3D rendering paused:', fps);
  // wrong note
  const afterWrong = await page.evaluate(() => new Promise(res => { const c = window.__shredder.controller; const ctx = window.__shredder.audioEngine.getContext();
    const iv = setInterval(() => { const el = ctx.currentTime - c.songStartAudioTime; const n = c.song.notes[c.noteCursor]; if (!n || n.timeSec - el < 0.22) return; clearInterval(iv); const before = c.missesCount;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit1', key: '1', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Digit1', key: '1', bubbles: true })); res([c.missesCount - before, c.combo, c.missesCount]); }, 4); }));
  check('pressing an empty lane is a WRONG NOTE (combo reset)', afterWrong[0] === 1 && afterWrong[1] === 0, JSON.stringify(afterWrong));
  await page.waitForTimeout(2500);
  check('unplayed notes are counted as missed', (await st('c.missesCount')) > afterWrong[2], await st('c.missesCount'));
  const prog = await page.evaluate(() => document.getElementById('songProgressBar').style.transform); check('progress bar advances', /scaleX\(0\.\d+\)/.test(prog), prog);
  // song-time HUD churn
  const playMuts = await page.evaluate(() => new Promise(res => { let n = 0; const mo = new MutationObserver(l => { n += l.length; }); mo.observe(document.getElementById('hudRoot'), { subtree: true, childList: true, attributes: true, characterData: true }); setTimeout(() => { mo.disconnect(); res(n); }, 2000); }));
  console.log('HUD mutations during 2 s of song playback:', playMuts);
  // restart while playing
  await page.click('#btnStartSong'); await page.waitForTimeout(300);
  const rs = await st('[c.score, c.combo, c.hitsCount, c.missesCount, c.noteCursor, c.songElapsed < 1]');
  check('restart while playing resets the run', rs[0] === 0 && rs[1] === 0 && rs[2] === 0 && rs[3] === 0 && rs[4] === 0 && rs[5] === true, JSON.stringify(rs));
  // simulated hidden tab pauses the song clock
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(600); const e1 = await st('[s.audioEngine.getContext().state, s.audioEngine.getContext().currentTime]'); await page.waitForTimeout(800); const e2 = await st('s.audioEngine.getContext().currentTime');
  check('hidden tab suspends audio clock (song pauses)', e1[0] === 'suspended' && e2 === e1[1], JSON.stringify([e1, e2]));
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(600); check('visible again resumes audio', (await st('s.audioEngine.getContext().state')) === 'running' && (await st('s.audioEngine.getContext().currentTime')) > e2);
  // stop
  await page.click('#btnStopSong'); await page.waitForTimeout(300);
  check('Stop resets song', (await txt('btnStartSong')) === 'Play' && !(await st('c.rhythmPlaying')) && (await page.evaluate(() => document.getElementById('songProgressBar').style.transform)) === 'scaleX(0)');
  // song select
  await page.selectOption('#songSelect', 'voltage-overload').catch(async () => { const v = await page.evaluate(() => document.getElementById('songSelect').options[2].value); await page.selectOption('#songSelect', v); });
  await page.waitForTimeout(300); check('song select switches preset', (await txt('hudRigSub')).includes('Metal'), await txt('hudRigSub'));
  // play to the end by jumping the clock (also exercises the long-stall path)
  await page.click('#btnStartSong'); await page.waitForTimeout(500);
  await page.evaluate(() => { const c = window.__shredder.controller; c.songStartAudioTime -= c.song.durationSec - 1.2; });
  await page.waitForFunction(() => !document.getElementById('recapModal').classList.contains('hidden'), null, { timeout: 15000 }).catch(() => {});
  check('recap opens at end of song', !(await hidden('recapModal')));
  const recap = await page.evaluate(() => ['recapSongTitle', 'recapStars', 'recapScore', 'recapCombo', 'recapAccuracy', 'recapHype'].map(id => document.getElementById(id).textContent.trim()));
  check('recap percentages are English style (NN%)', /^\d+%$/.test(recap[4]) && /^\d+%$/.test(recap[5]), JSON.stringify(recap));
  await page.screenshot({ path: `${OUT}/06_recap.jpg`, type: 'jpeg', quality: 80 });
  const before = await txt('hudChord'); await key('KeyJ'); check('play keys gated while recap open', (await st('c.rhythmPlaying')) === false && (await txt('hudChord')) === before);
  await page.click('#btnRecapRetry'); await page.waitForTimeout(300); check('Replay restarts song', (await hidden('recapModal')) && await st('c.rhythmPlaying'));
  await page.evaluate(() => { const c = window.__shredder.controller; c.songStartAudioTime -= c.song.durationSec - 0.5; });
  await page.waitForFunction(() => !document.getElementById('recapModal').classList.contains('hidden'), null, { timeout: 15000 }).catch(() => {});
  await key('Escape', 200); check('Esc closes recap', (await hidden('recapModal')) && (await hidden('rigDrawer')));
  await page.click('#btnStartSong'); await page.waitForTimeout(200);
  await page.evaluate(() => { const c = window.__shredder.controller; c.songStartAudioTime -= c.song.durationSec - 0.5; });
  await page.waitForFunction(() => !document.getElementById('recapModal').classList.contains('hidden'), null, { timeout: 15000 }).catch(() => {});
  await page.click('#btnRecapFreeplay'); await page.waitForTimeout(300);
  check('recap Freeplay button returns to freeplay', (await txt('btnHudMode')) === 'Freeplay' && (await hidden('rhythmPanel')) && !(await hidden('freeplayHint')));
  // lane buttons (pointer)
  await page.click('#btnHudMode'); await page.waitForTimeout(300); await page.click('[data-lane="2"]'); await page.waitForTimeout(150);
  check('lane button plays chord', (await txt('hudChord')) === 'A', await txt('hudChord'));
  await resumeStage();
  // drawer option buttons
  await key('Escape', 200); await page.click('[data-preset="metal"]'); await page.click('[data-stage-venue="club"]'); await page.waitForFunction(() => !document.querySelector('.is-loading'), null, { timeout: 120000 }); await page.waitForTimeout(600); await page.click('[data-stage-guitar="bass"]'); await page.waitForFunction(() => !document.querySelector('.is-loading'), null, { timeout: 120000 }); await page.waitForTimeout(600);
  check('drawer options update rig line', (await txt('hudRigSub')) === 'Jazz Bass · Clean · Underground Club', await txt('hudRigSub'));
  check('drawer aria-pressed synced', (await pressed('[data-stage-guitar="bass"]')) === 'true' && (await pressed('[data-stage-venue="club"]')) === 'true' && (await pressed('[data-preset="clean"]')) === 'true');
  await page.click('#btnModeFreeplay'); await page.click('#btnCloseDrawer'); await page.waitForTimeout(200);
  check('drawer mode buttons work', (await txt('btnHudMode')) === 'Freeplay');
  // keyboard a11y: Tab focus + Space on a focused button activates it instead of strumming
  await page.focus('#btnHudView'); const v0 = await txt('btnHudView'); await key('Space', 200);
  check('Space on a keyboard-focused button activates the button', (await txt('btnHudView')) !== v0, `${v0} -> ${await txt('btnHudView')}`);
  await page.evaluate(() => document.activeElement.blur());
  // audio graph hygiene: strum a lot, voices bounded
  for (let i = 0; i < 25; i++) await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  check('guitar voices bounded to one per string', (await st('c.audio.stringVoices.filter(Boolean).length')) <= 6, await st('c.audio.stringVoices.filter(Boolean).length'));
  check('pluck buffer cache bounded', (await st('c.audio.bufferCache.size')) <= 96, await st('c.audio.bufferCache.size'));
  // double start guard
  await page.evaluate(() => { window.__shredder.controller.start(); window.__shredder.controller.start(); });
  console.log(results.join('\n')); console.log('--- console/page messages ---'); console.log(logs.join('\n') || '(none)');
  const errs = logs.filter(l => l.startsWith('PAGEERROR') || l.startsWith('error'));
  console.log(`\n${results.length - failed}/${results.length} checks passed, ${errs.length} console/page errors`);
  await browser.close();
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
