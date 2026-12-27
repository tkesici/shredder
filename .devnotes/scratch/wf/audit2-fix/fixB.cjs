// audit2-fix B: launch screen checks (G18, G11, G15, GN1), G9 and AU2 on port 5201 (or PORT env)
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const PORT = +(process.env.PORT || 5201);
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/audit2-fix/out';
const res = {}; const T0 = Date.now(); const log = (k, v) => { res[k] = v; console.log(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${k} ${JSON.stringify(v)}`); };
(async () => {
  {
    const { browser, page, errors, bootMs } = await L.open(PORT, { width: 1100, height: 720 });
    log('bootMs', bootMs);
    log('G18_launch_aria', await page.evaluate(() => ['[data-guitar].active', '[data-guitar]:not(.active)', '[data-venue].active', '[data-char].active', '[data-char]:not(.active)', '[data-headwear].active', '#btnPreviewLook', '#btnPreviewGuitar', '#btnToggleShades', '.swatch-dot.active', '.swatch-dot:not(.active)'].map((sel) => sel + '=' + document.querySelector(sel)?.getAttribute('aria-pressed'))));
    await page.waitForFunction(() => document.getElementById('stageReadyText').textContent.startsWith('Stage Ready'), null, { timeout: 180000 });
    log('G11_launch_flick', await page.evaluate(async () => {
      const picks = []; let last = document.querySelector('[data-guitar].active').dataset.guitar;
      const mo = new MutationObserver(() => { const now = document.querySelector('[data-guitar].active')?.dataset.guitar; if (now && now !== last) { picks.push(now); last = now; } });
      mo.observe(document.getElementById('guitarChoiceRow'), { subtree: true, attributes: true, attributeFilter: ['class'] });
      let d = 48; const t0 = performance.now();
      for (let i = 0; i < 85; i++) { window.dispatchEvent(new WheelEvent('wheel', { deltaY: d, bubbles: true })); d *= 0.955; await new Promise((r) => setTimeout(r, 16)); }
      await new Promise((r) => setTimeout(r, 300)); mo.disconnect();
      return { ms: Math.round(performance.now() - t0), switches: picks.length, picks, ariaOfActive: document.querySelector('[data-guitar].active').getAttribute('aria-pressed') };
    }));
    await page.click('[data-guitar="strat"]'); await page.waitForTimeout(500);
    // GN1: the pill while a pick is still being readied
    const pill = () => page.evaluate(() => ({ pill: document.getElementById('stageReadyText').textContent, mayaLoading: document.querySelector('[data-char="maya"]').classList.contains('is-loading') }));
    const gn = { atReady: await pill() };
    await page.click('[data-char="maya"]'); await page.waitForTimeout(150);
    gn.afterPickMaya = await pill();
    await page.waitForFunction(() => !document.querySelector('[data-char="maya"]').classList.contains('is-loading'), null, { timeout: 120000 });
    gn.afterMayaReady = await pill();
    log('GN1_pill', gn);
    // G15: short viewports on the launch screen
    const rect = () => page.evaluate(() => { const r = document.getElementById('btnEnterStage').getBoundingClientRect(); const col = document.querySelector('#launchScreen > div.relative'); return { btn: [Math.round(r.top), Math.round(r.bottom)], vh: innerHeight, scroll: [col.scrollHeight, col.clientHeight] }; });
    const g15 = {};
    for (const [w, h] of [[1100, 720], [568, 320], [667, 375], [740, 360], [844, 390]]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(900); g15[`${w}x${h}`] = await rect();
      if (w === 568) {
        await L.shot(page, `${OUT}/B_launch_568x320_top.jpg`);
        // a touch drag upward on the character row scrolls the column (separate touch-enabled page)
        const tctx = await browser.newContext({ viewport: { width: 568, height: 320 }, hasTouch: true, isMobile: false });
        const tp = await tctx.newPage();
        await tp.goto(`http://localhost:${PORT}/`);
        await tp.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 300000 });
        await tp.waitForTimeout(800);
        const cdp = await tctx.newCDPSession(tp);
        const at = await tp.evaluate(() => { const r = document.querySelector('[data-char="alex"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
        await cdp.send('Input.synthesizeScrollGesture', { x: Math.round(at.x), y: Math.round(at.y), yDistance: -150, gestureSourceType: 'touch', speed: 800 });
        await tp.waitForTimeout(600);
        g15['568x320_afterTouchScroll'] = await tp.evaluate(() => { const r = document.getElementById('btnEnterStage').getBoundingClientRect(); const col = document.querySelector('#launchScreen > div.relative'); return { btn: [Math.round(r.top), Math.round(r.bottom)], vh: innerHeight, scrollTop: col.scrollTop, char: document.querySelector('[data-char].active').dataset.char }; });
        await L.shot(tp, `${OUT}/B_launch_568x320_scrolled.jpg`);
        await tctx.close();
        await page.evaluate(() => { document.querySelector('#launchScreen > div.relative').scrollTop = 0; });
      }
    }
    log('G15_launch', g15);
    log('errors', errors.slice(0, 20));
    await browser.close();
  }
  if (!process.env.ONLY_LAUNCH) {
    // G9: WebGL2 missing, WebGL1 present
    const b2 = await require('playwright').chromium.launch({ args: L.GL_ARGS });
    const p2 = await b2.newPage({ viewport: { width: 900, height: 600 } });
    await p2.addInitScript(() => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { if (t === 'webgl2') return null; return o.call(this, t, ...a); }; });
    await p2.goto(`http://localhost:${PORT}/`);
    await p2.waitForFunction(() => !document.getElementById('fatalError').classList.contains('hidden'), null, { timeout: 120000 }).catch(() => {});
    log('G9_no_webgl2', await p2.evaluate(() => ({ shown: !document.getElementById('fatalError').classList.contains('hidden'), text: document.getElementById('fatalErrorDetail').textContent })));
    await b2.close();
  }
  if (!process.env.ONLY_LAUNCH) {
    // AU2: AudioContext cannot be created
    const init = () => { const T = function () { throw new Error('blocked'); }; window.AudioContext = T; window.webkitAudioContext = T; };
    const { browser, page, errors } = await L.open(PORT, { width: 1100, height: 720, init });
    await page.click('#btnEnterStage');
    await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 180000 });
    await page.waitForTimeout(500);
    const e0 = errors.filter((e) => e.includes('Web Audio')).length;
    const notices = [];
    for (const k of ['KeyY', 'KeyU', 'Space', 'KeyI', 'Digit1']) { await page.keyboard.press(k); await page.waitForTimeout(60); notices.push(await page.evaluate(() => document.getElementById('toastContainer').textContent)); }
    log('AU2', { webAudioErrorsAtEnter: e0, webAudioErrorsAfter5Keys: errors.filter((e) => e.includes('Web Audio')).length, notices, score: await page.evaluate(() => window.__shredder.controller.score) });
    await browser.close();
  }
  require('fs').writeFileSync(`${OUT}/fixB${process.env.ONLY_LAUNCH ? '_launch' : ''}.json`, JSON.stringify(res, null, 1));
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });
