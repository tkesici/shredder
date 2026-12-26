const { chromium } = require('playwright');
const fs = require('fs');
const PORT = process.argv[2] || 5192;
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/audit2-audio/run1.json';
const R = {}; const T0 = Date.now(); const log = (...a) => console.log(`[${((Date.now() - T0) / 1000).toFixed(0)}s]`, ...a);
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'] });
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 }, deviceScaleFactor: 1 });
  const errs = []; page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  const cdp = await page.context().newCDPSession(page);
  const live = new Map(); let created = 0, destroyed = 0; const types = {};
  cdp.on('WebAudio.audioNodeCreated', (e) => { created++; live.set(e.node.nodeId, e.node.nodeType); });
  cdp.on('WebAudio.audioNodeWillBeDestroyed', (e) => { destroyed++; live.delete(e.nodeId); });
  await cdp.send('WebAudio.enable');
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder && window.__shredder.controller, null, { timeout: 300000 });
  log('booted');
  await page.waitForFunction(() => [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled), null, { timeout: 120000 });
  const ev = (f, a) => page.evaluate(f, a);
  // Pick the acoustic guitar and enter at once, as a player in a hurry does.
  R.atClick = await ev(() => { document.querySelector('[data-guitar="acoustic"]').click(); const ae = window.__shredder.audioEngine; const before = ae.ampParams.isAcoustic; document.getElementById('btnEnterStage').click(); return { isAcousticAtClick: before, pitch: ae.pitchOffset }; });
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden') && !document.querySelector('.is-loading'), null, { timeout: 240000 });
  await page.waitForTimeout(2500);
  R.afterEnter = await ev(() => { const ae = window.__shredder.audioEngine; const keys = [...ae.bufferCache.keys()]; return { state: ae.ctx.state, isAcoustic: ae.ampParams.isAcoustic, preset: window.__shredder.controller.preset, cached: keys.length, cachedAcoustic: keys.filter((k) => k & 1).length, sampleRate: ae.ctx.sampleRate, baseLatency: ae.ctx.baseLatency, outputLatency: ae.ctx.outputLatency }; });
  log('afterEnter', JSON.stringify(R.afterEnter));
  await ev(() => { const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false; });
  // Cold vs warm strum cost in the input path (synthesis inside the handler)
  R.strumCost = await ev(() => {
    const ae = window.__shredder.audioEngine; const out = [];
    const time = (label, fn) => { const n0 = ae.bufferCache.size; const t = performance.now(); fn(); out.push({ label, ms: +(performance.now() - t).toFixed(2), newBuffers: ae.bufferCache.size - n0 }); };
    time('Em cold (current preset)', () => ae.strum([0, 0, 0, 2, 2, 0], 'down'));
    time('Em warm', () => ae.strum([0, 0, 0, 2, 2, 0], 'down'));
    ae.setPalmMute(true); time('Em palm cold', () => ae.strum([0, 0, 0, 2, 2, 0], 'down')); time('Em palm warm', () => ae.strum([0, 0, 0, 2, 2, 0], 'down')); ae.setPalmMute(false);
    ae.setPitchOffset(-12); time('Em bass cold', () => ae.strum([0, 0, 0, 2, 2, 0], 'down')); ae.setPitchOffset(0);
    return out;
  });
  log('strumCost', JSON.stringify(R.strumCost));
  // Node growth over long play: groove + a strum/pluck every 120 ms
  const gc = async () => { await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(400); await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(400); };
  await ev(() => { const keys = ['Space', 'KeyU', 'KeyY', 'Digit1', 'Digit6', 'KeyR', 'Space', 'Digit3']; let i = 0; window.__spam = setInterval(() => { const code = keys[i++ % keys.length]; window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code === 'Space' ? ' ' : code.slice(-1).toLowerCase(), bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code, key: ' ', bubbles: true })); }, 120); });
  R.growth = [];
  for (let k = 0; k < 4; k++) {
    if (k > 0) await page.waitForTimeout(10000);
    await gc();
    const at = await ev(() => window.__shredder.audioEngine.ctx.currentTime);
    const byType = {}; for (const t of live.values()) byType[t] = (byType[t] || 0) + 1;
    R.growth.push({ audioTime: +at.toFixed(1), created, destroyed, live: live.size, byType });
    log('growth', JSON.stringify(R.growth[R.growth.length - 1]));
  }
  await ev(() => clearInterval(window.__spam));
  await page.waitForTimeout(3000); await gc();
  R.growthAfterIdle = { created, destroyed, live: live.size };
  // B pressed twice within one frame: does the groove double up?
  R.doubleB = await ev(() => new Promise((res) => {
    const sh = window.__shredder; const ba = sh.controller.bandAudio; const ctx = sh.audioEngine.ctx; const hats = []; const kicks = [];
    const oh = ba.playHiHat.bind(ba), ok = ba.playKick.bind(ba);
    ba.playHiHat = (open, when) => { hats.push(+(when - ctx.currentTime).toFixed(3)); oh(open, when); };
    ba.playKick = (when) => { kicks.push(when); ok(when); };
    setTimeout(() => {
      const t0 = ctx.currentTime; hats.length = 0; kicks.length = 0; const abs = [];
      ba.playHiHat = (open, when) => { abs.push(when - t0); oh(open, when); };
      const press = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: 'b', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code, key: 'b', bubbles: true })); };
      press('KeyB'); setTimeout(() => press('KeyB'), 40);
      setTimeout(() => { const s = abs.slice().sort((a, b) => a - b); const gaps = []; for (let i = 1; i < s.length; i++) gaps.push(+(s[i] - s[i - 1]).toFixed(3)); res({ hatTimesRel: s.map((x) => +x.toFixed(3)), gaps, eighth: 60 / 110 / 2 }); }, 1200);
    }, 1500);
  }));
  log('doubleB', JSON.stringify(R.doubleB));
  // Hidden tab: suspend -> resume back to back, and with small gaps
  await ev(() => { window.__hid = false; Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__hid }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (window.__hid ? 'hidden' : 'visible') }); });
  R.vis = [];
  for (const gap of [0, 1, 5, 20]) {
    const r = await ev((gap) => new Promise((res) => {
      const ae = window.__shredder.audioEngine; const vc = () => document.dispatchEvent(new Event('visibilitychange'));
      window.__hid = true; vc(); const s1 = ae.ctx.state;
      const back = () => { window.__hid = false; vc(); const s2 = ae.ctx.state; setTimeout(() => res({ gap, stateAfterHide: s1, stateAtShow: s2, stateLater: ae.ctx.state, held: ae.heldSuspended }), 600); };
      gap === 0 ? back() : setTimeout(back, gap);
    }), gap);
    R.vis.push(r); log('vis', JSON.stringify(r));
    await ev(() => window.__shredder.audioEngine.init());
    await page.waitForTimeout(300);
  }
  // show -> hide quickly (resume pending, then suspend)
  R.visRev = [];
  for (const gap of [0, 1, 5]) {
    const r = await ev((gap) => new Promise((res) => {
      const ae = window.__shredder.audioEngine; const vc = () => document.dispatchEvent(new Event('visibilitychange'));
      window.__hid = true; vc();
      setTimeout(() => { window.__hid = false; vc(); const go = () => { window.__hid = true; vc(); setTimeout(() => { const t1 = ae.ctx.currentTime; setTimeout(() => res({ gap, stateLater: ae.ctx.state, held: ae.heldSuspended, clockAdvancedWhileHiddenSec: +(ae.ctx.currentTime - t1).toFixed(3) }), 500); }, 300); }; gap === 0 ? go() : setTimeout(go, gap); }, 300);
    }), gap);
    R.visRev.push(r); log('visRev', JSON.stringify(r));
    await ev(() => { window.__hid = false; document.dispatchEvent(new Event('visibilitychange')); window.__shredder.audioEngine.init(); });
    await page.waitForTimeout(400);
  }
  R.errors = errs;
  fs.writeFileSync(OUT, JSON.stringify(R, null, 1));
  await browser.close();
  log('done');
})().catch((e) => { console.error(e); R.fatal = String(e); fs.writeFileSync(OUT, JSON.stringify(R, null, 1)); process.exit(1); });
