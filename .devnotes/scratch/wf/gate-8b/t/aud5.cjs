// aud5.cjs <port> <minutes> — live Web Audio node wrappers over N minutes of play (rhythm song with lane presses and freeplay chords, alternating per minute).
// Every node made by a factory method is registered in a FinalizationRegistry; live = made - collected, sampled after forced GC at the end of each minute.
const { chromium } = require('playwright');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const INIT = () => {
  const A = (window.__an = { made: 0, freed: 0, byType: {} });
  const reg = new FinalizationRegistry((t) => { A.freed++; A.byType[t]--; });
  for (const name of Object.getOwnPropertyNames(BaseAudioContext.prototype)) {
    if (!/^create(?!Buffer$|PeriodicWave$)/.test(name)) continue; const f = BaseAudioContext.prototype[name]; if (typeof f !== 'function') continue;
    BaseAudioContext.prototype[name] = function (...a) { const n = f.apply(this, a); if (n instanceof AudioNode) { A.made++; const t = name.slice(6); A.byType[t] = (A.byType[t] || 0) + 1; reg.register(n, t); } return n; };
  }
};
(async () => {
  const port = +process.argv[2], minutes = +(process.argv[3] || 5);
  const browser = await chromium.launch({ args: [...L.GL_ARGS, '--js-flags=--expose-gc'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
  const errors = []; page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error ' + m.text().slice(0, 200)); });
  await page.addInitScript(INIT); await page.goto(`http://localhost:${port}/`);
  await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 300000 });
  await L.enterStage(page, {});
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden') && !document.querySelector('.is-loading'), null, { timeout: 240000 });
  const sample = async (tag) => {
    const r = await page.evaluate(async () => { for (let i = 0; i < 4; i++) { gc(); await new Promise((r) => setTimeout(r, 250)); } const A = window.__an; const ctx = window.__shredder.audioEngine.getContext();
      return { live: A.made - A.freed, made: A.made, heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), state: ctx && ctx.state, t: ctx && +ctx.currentTime.toFixed(1), top: Object.entries(A.byType).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => k + ':' + v).join(' ') }; });
    console.log(tag, JSON.stringify(r)); return r;
  };
  await sample('entered');
  const chords = ['KeyY', 'KeyU', 'KeyI', 'KeyP', 'KeyR', 'KeyT', 'KeyJ', 'KeyK'];
  for (let m = 0; m < minutes; m++) {
    const rhythm = m % 2 === 0; const t0 = Date.now();
    if (rhythm) { await page.evaluate(() => window.__shredder.controller.setMode('rhythm')); await page.waitForTimeout(400); await page.click('#btnStartSong'); }
    let i = 0;
    while (Date.now() - t0 < 60000) {
      if (rhythm) {
        if (await page.evaluate(() => !document.getElementById('recapModal').classList.contains('hidden'))) await page.click('#btnRecapRetry');
        await page.evaluate((l) => window.__shredder.controller.hitRhythmLane(l), i % 4);
        await page.waitForTimeout(180);
      } else {
        await page.keyboard.press(chords[i % chords.length]); await page.waitForTimeout(120); await page.keyboard.press('Space'); await page.waitForTimeout(120); await page.keyboard.press('Digit' + (1 + (i % 6))); await page.waitForTimeout(150);
      }
      i++;
    }
    if (rhythm) { await page.evaluate(() => { const r = document.getElementById('recapModal'); if (!r.classList.contains('hidden')) document.getElementById('btnRecapFreeplay').click(); }); await page.waitForTimeout(200);
      await page.evaluate(() => { const b = document.getElementById('btnStopSong'); if (b && b.offsetParent) b.click(); }); await page.waitForTimeout(300);
      await page.evaluate(() => window.__shredder.controller.setMode('freeplay')); }
    await page.waitForTimeout(1500);
    await sample(`min${m + 1}_${rhythm ? 'rhythm' : 'free'} inputs=${i}`);
  }
  console.log('errors', JSON.stringify(errors.slice(0, 10)), errors.length);
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
