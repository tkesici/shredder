const { chromium } = require('playwright');
const fs = require('fs');
const PORT = process.argv[2] || 5192;
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/audit2-audio/run2.json';
const R = {}; const T0 = Date.now(); const log = (...a) => console.log(`[${((Date.now() - T0) / 1000).toFixed(0)}s]`, ...a);
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
async function boot(browser, init) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 }, deviceScaleFactor: 1 });
  const errs = []; page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
  if (init) await page.addInitScript(init);
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder && window.__shredder.controller, null, { timeout: 300000 });
  await page.waitForFunction(() => [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled), null, { timeout: 120000 });
  await page.evaluate(() => document.getElementById('btnEnterStage').click());
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden') && !document.querySelector('.is-loading'), null, { timeout: 240000 });
  await page.waitForTimeout(1000);
  await page.evaluate(() => { const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false; });
  return { page, errs };
}
(async () => {
  const browser = await chromium.launch({ args: ARGS });
  // 1) normal audio: B pressed twice quickly, with every backing call logged in absolute audio time
  {
    const { page, errs } = await boot(browser);
    log('booted A');
    R.doubleB = await page.evaluate(() => new Promise((res) => {
      const sh = window.__shredder; const ba = sh.controller.bandAudio; const ctx = sh.audioEngine.ctx; const calls = [];
      for (const name of ['playHiHat', 'playKick', 'playSnare', 'playBassNote']) { const orig = ba[name].bind(ba); ba[name] = (...a) => { const when = a.find((x, i) => typeof x === 'number' && (name === 'playBassNote' ? i === 2 : true) && x > 1); calls.push({ name, when, at: ctx.currentTime }); return orig(...a); }; }
      setTimeout(() => {
        const t0 = ctx.currentTime;
        const press = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: 'b', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code, key: 'b', bubbles: true })); };
        press('KeyB'); setTimeout(() => press('KeyB'), 30);
        setTimeout(() => {
          const sounding = calls.filter((c) => c.when >= t0).map((c) => ({ name: c.name, rel: +(c.when - t0).toFixed(3), scheduledBeforeToggle: c.at < t0 }));
          sounding.sort((a, b) => a.rel - b.rel);
          res({ t0, sounding: sounding.filter((s) => s.rel < 0.8) });
        }, 1200);
      }, 1500);
    }));
    log('doubleB', JSON.stringify(R.doubleB));
    // 2) DelayNode delayTime glide as EffectsRack.updateParams does it (lead 360 ms -> metal 240 ms, tau 0.03 s)
    R.delayGlide = await page.evaluate(async () => {
      const sr = 44100; const oc = new OfflineAudioContext(1, sr * 1.2, sr);
      const osc = oc.createOscillator(); osc.frequency.value = 440; const g = oc.createGain();
      const d = oc.createDelay(1.5); d.delayTime.value = 0.36; osc.connect(d); d.connect(g); g.connect(oc.destination);
      osc.start(0); osc.stop(0.5);
      d.delayTime.setTargetAtTime(0.24, 0.6, 0.03);
      const buf = await oc.startRendering(); const x = buf.getChannelData(0);
      const freqIn = (a, b) => { let zc = 0; for (let i = Math.floor(a * sr) + 1; i < b * sr; i++) if (x[i - 1] < 0 && x[i] >= 0) zc++; return +(zc / (b - a)).toFixed(0); };
      return { before_0p40_0p55: freqIn(0.4, 0.55), during_0p60_0p63: freqIn(0.6, 0.63), during_0p63_0p70: freqIn(0.63, 0.7), sourceHz: 440 };
    });
    log('delayGlide', JSON.stringify(R.delayGlide));
    R.errsA = errs; await page.close();
  }
  // 3) Web Audio unavailable (constructor throws, as in a locked-down browser or a context limit)
  {
    const { page, errs } = await boot(browser, () => { const thrower = function () { throw new Error('AudioContext blocked for test'); }; window.AudioContext = thrower; window.webkitAudioContext = thrower; });
    log('booted B');
    const e0 = errs.length;
    for (const code of ['Space', 'KeyU', 'Digit1', 'Space', 'KeyY']) { await page.evaluate((code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code === 'Space' ? ' ' : code.slice(-1).toLowerCase(), bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code, key: 'x', bubbles: true })); }, code); await page.waitForTimeout(150); }
    R.unavailable = await page.evaluate(() => ({ ready: window.__shredder.audioEngine.isReady, score: window.__shredder.controller.score, notices: document.getElementById('toastContainer').textContent.trim(), chord: document.getElementById('hudChord').textContent }));
    R.unavailable.consoleErrorsFrom5Keys = errs.length - e0; R.unavailable.sample = errs.slice(e0, e0 + 2);
    await page.evaluate(() => window.__shredder.controller.setMode('rhythm')); await page.waitForTimeout(200);
    await page.evaluate(() => document.getElementById('btnStartSong').click()); await page.waitForTimeout(300);
    R.unavailable.noticeAfterStartSong = await page.evaluate(() => document.getElementById('toastContainer').textContent.trim());
    R.unavailable.laneHit = await page.evaluate(() => { const c = window.__shredder.controller; c.hitRhythmLane(0); return { score: c.score, readout: c.lastReadout }; });
    log('unavailable', JSON.stringify(R.unavailable));
    R.errsB = errs.slice(0, 5); await page.close();
  }
  fs.writeFileSync(OUT, JSON.stringify(R, null, 1));
  await browser.close(); log('done');
})().catch((e) => { console.error(e); R.fatal = String(e); fs.writeFileSync(OUT, JSON.stringify(R, null, 1)); process.exit(1); });
