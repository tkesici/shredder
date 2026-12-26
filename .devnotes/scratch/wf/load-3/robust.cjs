// node robust.cjs <port> <scenario> [n]  — robustness scenarios on the dev server (needs window.__shredder).
const { chromium } = require('playwright'); const fs = require('fs');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const OUT = __dirname + '/out';
(async () => {
  const [port, scenario, nArg] = process.argv.slice(2); const n = Number(nArg || 0);
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = []; const reqs = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error ' + m.text().slice(0, 200)); });
  page.on('request', (r) => { const u = r.url().replace(/^https?:\/\/[^/]+/, ''); if (/\.(glb|hdr)/.test(u)) reqs.push(u); });
  const aborted = {};
  const abortFirst = async (file, count) => { aborted[file] = 0; await page.route('**/' + file, (route) => { if (aborted[file] < count) { aborted[file]++; return route.abort('failed'); } return route.continue(); }); };
  if (scenario === 'crowd') await abortFirst('crowd_woman.glb', n);
  if (scenario === 'crowdlate') { let k = 0; aborted.late = 0; await page.route('**/crowd_woman.glb', async (route) => { k++; if (k === 1) return route.abort('failed'); if (k === 2) { await new Promise((r) => setTimeout(r, 5000)); aborted.late++; return route.abort('failed'); } return route.continue(); }); }
  if (scenario === 'pickfail') { await abortFirst('guitar_ibanez.glb', n); await abortFirst('club_512.hdr', n); }
  if (scenario === 'venuedup2') await page.route('**/guitar_sunburst.glb', async (route) => { await new Promise((r) => setTimeout(r, 12000)); return route.continue(); });
  if (scenario === 'hiddenmid') await page.addInitScript(() => {
    let hidden = false; const queued = [];
    Object.defineProperty(document, 'hidden', { get: () => hidden });
    Object.defineProperty(document, 'visibilityState', { get: () => (hidden ? 'hidden' : 'visible') });
    const raf = window.requestAnimationFrame.bind(window); const st = window.setTimeout.bind(window);
    window.requestAnimationFrame = (cb) => { if (!hidden) return raf(cb); queued.push(cb); return 0; };
    window.setTimeout = (cb, ms, ...a) => st(cb, hidden ? Math.max(1000, ms || 0) : ms, ...a);
    window.__hide = (h) => { hidden = h; document.dispatchEvent(new Event('visibilitychange')); if (!h) for (const cb of queued.splice(0)) raf(cb); };
  });
  await page.addInitScript(`window.__probeOpts = ${JSON.stringify({ autoEnter: ['crowd', 'crowdlate', 'eagerstage', 'hiddenmid'].includes(scenario) })};`);
  await page.addInitScript({ path: __dirname + '/probe.js' });
  if (scenario === 'venuedup') { const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 10e6 / 8, uploadThroughput: 10e6 / 8 }); }
  // sampler + wrappers, installed as soon as the dev handle exists
  await page.addInitScript(() => {
    window.__T = []; window.__calls = [];
    const iv = setInterval(() => {
      const b = document.getElementById('btnEnterStage'); const l = document.getElementById('launchScreen'); if (!b || !l) return;
      const row = [Math.round(performance.now()), b.textContent.trim(), b.classList.contains('is-loading'), [...document.querySelectorAll('.is-loading')].map((e) => e.dataset.guitar || e.dataset.venue || e.dataset.char || e.dataset.stageGuitar || e.dataset.stageVenue || e.id).join(','), (document.getElementById('toastContainer') || {}).textContent || '', (document.getElementById('stageReadyText') || {}).textContent || '', l.classList.contains('hidden')];
      const last = window.__T[window.__T.length - 1];
      if (!last || JSON.stringify(last.slice(1)) !== JSON.stringify(row.slice(1))) window.__T.push(row);
      const s = window.__shredder && window.__shredder.stageScene;
      if (s && !s.__wrapped) { s.__wrapped = true; for (const m of ['setGuitar', 'setVenue', 'setCharacter']) { const o = s[m].bind(s); s[m] = (a, b2) => { window.__calls.push([Math.round(performance.now()), m, m === 'setGuitar' ? a.id : m === 'setVenue' ? a : b2.charId]); return o(a, b2); }; } }
    }, 50);
  });
  const t0 = Date.now();
  await page.goto(`http://localhost:${port}/`, { waitUntil: 'commit' });
  if (scenario === 'hiddenmid') { await page.waitForTimeout(4000); await page.evaluate(() => window.__hide(true)); }
  await page.waitForFunction(() => window.__P && window.__P.reveal !== null, null, { timeout: 400000, polling: 50 });
  const click = (sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) throw new Error('no ' + s); el.click(); }, sel);
  const state = () => page.evaluate(() => { const s = window.__shredder; const act = (sel, key) => [...document.querySelectorAll(sel)].filter((e) => e.classList.contains('active')).map((e) => e.dataset[key]).join(','); return { t: Math.round(performance.now()), onStage: document.getElementById('launchScreen').classList.contains('hidden'), hudShown: !document.getElementById('hudRoot').classList.contains('hidden'), sceneVenue: s.stageScene.activeVenueId, ctrlGuitar: s.controller.guitarId, ctrlVenue: s.controller.venueId, launchGuitar: act('[data-guitar]', 'guitar'), launchVenue: act('[data-venue]', 'venue'), launchChar: act('[data-char]', 'char'), hudGuitar: act('[data-stage-guitar]', 'stageGuitar'), hudVenue: act('[data-stage-venue]', 'stageVenue'), loading: document.querySelectorAll('.is-loading').length, crowdVisible: s.stageScene.crowd.root.visible, crowdReady: s.stageScene.crowdReady, toastShown: document.getElementById('toastContainer').offsetParent !== null || getComputedStyle(document.getElementById('hudRoot')).display !== 'none', calls: window.__calls, enterText: document.getElementById('btnEnterStage').textContent.trim(), marks: performance.getEntriesByType('mark').map((m) => [m.name.replace('shredder:', ''), Math.round(m.startTime)]) }; });
  const waitStage = (ms = 120000) => page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: ms, polling: 100 }).then(() => true, () => false);
  const idle = (ms = 180000) => page.waitForFunction(() => !document.querySelector('.is-loading'), null, { timeout: ms, polling: 100 }).then(() => true, () => false);
  const res = { scenario, n };
  if (scenario === 'crowd' || scenario === 'crowdlate') {
    // Enter was clicked at the reveal by the probe. Does it reach the stage by itself?
    res.reachedAlone = await waitStage(40000);
    res.mid = await state();
    await page.screenshot({ path: `${OUT}/rb_${scenario}${n}_mid.jpg`, type: 'jpeg', quality: 80 });
    let tries = 0;
    while (!(await state()).onStage && tries < 4) { tries++; await click('#btnEnterStage'); await waitStage(30000); }
    res.extraClicks = tries;
  } else if (scenario === 'pickfail') {
    await click('[data-guitar="ibanez"]'); await click('[data-venue="club"]');
    await page.waitForTimeout(1500); await page.screenshot({ path: `${OUT}/rb_pickfail_busy.jpg`, type: 'jpeg', quality: 80 });
    res.idleAfterFail = await idle(60000);
    await page.screenshot({ path: `${OUT}/rb_pickfail_failed.jpg`, type: 'jpeg', quality: 80 });
    res.afterFail = await state();
    // network is back (aborts used up): the player now clicks Enter without picking again
    await click('#btnEnterStage'); res.reached = await waitStage(60000); await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/rb_pickfail_stage.jpg`, type: 'jpeg', quality: 80 });
  } else if (scenario === 'rapid') {
    for (const sel of ['[data-guitar="ibanez"]', '[data-char="devon"]', '[data-venue="club"]', '[data-guitar="sunburst"]', '[data-char="chloe"]', '[data-venue="festival"]', '[data-guitar="acoustic"]']) { await click(sel); await page.waitForTimeout(30); }
    await page.screenshot({ path: `${OUT}/rb_rapid_busy.jpg`, type: 'jpeg', quality: 80 });
    await click('#btnEnterStage'); await page.waitForTimeout(40); await click('#btnEnterStage');
    await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/rb_rapid_wait.jpg`, type: 'jpeg', quality: 80 });
    // change the mind once more while Enter waits
    await click('[data-guitar="12string"]'); await click('[data-char="maya"]');
    res.reached = await waitStage(180000); await page.waitForTimeout(2500);
    await page.screenshot({ path: `${OUT}/rb_rapid_stage.jpg`, type: 'jpeg', quality: 80 });
  } else if (scenario === 'eagerstage') {
    res.reached = await waitStage(60000);
    for (const sel of ['[data-stage-venue="club"]', '[data-stage-venue="festival"]', '[data-stage-venue="hall"]', '[data-stage-venue="festival"]']) { await click(sel); await page.waitForTimeout(40); }
    for (let i = 0; i < 4; i++) { await page.keyboard.press('PageDown'); await page.waitForTimeout(40); }
    await page.waitForTimeout(600); await page.screenshot({ path: `${OUT}/rb_eager_busy.jpg`, type: 'jpeg', quality: 80 });
    res.busyState = await state();
    res.idle = await idle(); await page.waitForTimeout(2500);
    await page.screenshot({ path: `${OUT}/rb_eager_done.jpg`, type: 'jpeg', quality: 80 });
  } else if (scenario === 'hiddenmid') {
    res.revealHidden = await page.evaluate(() => Math.round(window.__P.reveal));
    await page.waitForTimeout(3000); // Enter was clicked hidden; stay hidden a little, then come back
    res.hiddenState = await state();
    await page.evaluate(() => window.__hide(false));
    res.reached = await waitStage(60000); await page.waitForTimeout(2500);
    await page.screenshot({ path: `${OUT}/rb_hidden_stage.jpg`, type: 'jpeg', quality: 80 });
  } else if (scenario === 'venuedup' || scenario === 'venuedup2') {
    await click('[data-venue="festival"]');
    await page.waitForFunction(() => performance.getEntriesByName('shredder:background-idle').length > 0, null, { timeout: 300000, polling: 250 });
    await page.waitForTimeout(3000);
  }
  res.final = await state();
  res.timeline = await page.evaluate(() => window.__T);
  res.aborted = aborted; res.errors = errors.slice(0, 8);
  res.assetReqs = reqs.reduce((m, u) => { m[u] = (m[u] || 0) + 1; return m; }, {});
  res.glBad = await page.evaluate(() => window.__P.gl.filter((g) => g[4] && (g[2] || !g[3])).length);
  fs.writeFileSync(`${OUT}/rb_${scenario}${n || ''}.json`, JSON.stringify(res, null, 1));
  const f = res.final; delete res.timeline;
  console.log(JSON.stringify(res));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
