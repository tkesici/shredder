// acc.cjs <url> <mode> <out.json> — late-compile and robustness checks. Modes:
//   patient   wait until nothing is prepared in the background, enter, then every tier x venue x camera, 7 guitars, 4 characters:
//             no program may be created / linked and no shader compiled on the stage (dev server: needs window.__shredder)
//   eager     click Enter at the reveal, then pick guitars and venues on the stage at once: compiles only while a busy state shows
//   switching change guitar, character and venue twice each right at the reveal, then Enter: the last picks must be on stage
//   abort     the first request of two deferred files is aborted; ends on a playable stage after picking them
//   hidden    the tab is hidden from the start of the boot (no animation frames, timers held to 1 s) until the reveal
const { chromium } = require('playwright');
const fs = require('fs');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const [url, mode, outFile] = process.argv.slice(2);
const SPY = `(() => {
  const log = window.__glLog = [];
  const onStage = () => { const l = document.getElementById('launchScreen'); return !!l && l.classList.contains('hidden') && performance.getEntriesByName('shredder:stage-entered').length > 0; };
  const P = WebGL2RenderingContext.prototype;
  for (const fn of ['createProgram', 'linkProgram', 'compileShader', 'createTexture']) { const o = P[fn]; P[fn] = function (...a) { log.push({ fn, t: Math.round(performance.now()), stage: onStage(), busy: !!document.querySelector('.is-loading'), phase: window.__phase || '' }); return o.apply(this, a); }; }
  window.__long = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
})();`;
const HIDE = `(() => {
  let hidden = true; const queued = [];
  Object.defineProperty(document, 'hidden', { get: () => hidden });
  Object.defineProperty(document, 'visibilityState', { get: () => (hidden ? 'hidden' : 'visible') });
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => { if (!hidden) return raf(cb); queued.push(cb); return 0; };
  const st = window.setTimeout.bind(window);
  window.setTimeout = (cb, ms, ...a) => st(cb, hidden ? Math.max(1000, ms || 0) : ms, ...a);
  window.__show = () => { hidden = false; document.dispatchEvent(new Event('visibilitychange')); for (const cb of queued.splice(0)) raf(cb); };
})();`;
(async () => {
  const res = { url, mode, checks: [], requestsOnStage: [] };
  const check = (name, ok, info = '') => { res.checks.push({ name, ok, info: String(info) }); console.log(ok ? 'PASS' : 'FAIL', name, info); };
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error ' + m.text().slice(0, 200)); });
  let entered = false; page.on('request', (r) => { if (entered && !/^data:|^blob:/.test(r.url())) res.requestsOnStage.push(r.url().split('/').pop()); });
  await page.addInitScript(SPY);
  if (mode === 'hidden') await page.addInitScript(HIDE);
  const aborted = new Set();
  if (mode === 'abort') await page.route(/guitar_ibanez\.glb|crowd_woman\.glb|club_1k\.hdr/, (route) => { const f = route.request().url().split('/').pop(); if (aborted.has(f)) return route.continue(); aborted.add(f); return route.abort('failed'); });
  const t0 = Date.now();
  await page.goto(url);
  const mark = (name) => page.evaluate((n) => { const m = performance.getEntriesByName('shredder:' + n)[0]; return m ? Math.round(m.startTime) : null; }, name);
  const waitMark = (name, timeout = 400000) => page.waitForFunction((n) => performance.getEntriesByName('shredder:' + n).length > 0, name, { timeout, polling: 100 });
  const frames = (n) => page.evaluate((k) => new Promise((r) => { const f = () => (k-- <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const phase = (p) => page.evaluate((x) => { window.__phase = x; }, p);
  const notBusy = () => page.waitForFunction(() => !document.querySelector('.is-loading'), null, { timeout: 180000, polling: 100 });
  const hud = async (sel) => { await page.evaluate((s) => document.querySelector(s).click(), sel); await page.waitForTimeout(50); await notBusy(); };
  const enter = async () => { await page.evaluate(() => document.getElementById('btnEnterStage').click()); await waitMark('stage-entered', 180000); entered = true; };
  const state = () => page.evaluate(() => { const S = window.__shredder; if (!S) return null; const s = S.stageScene; return { venue: s.activeVenueId, crowdReady: s.crowdReady, crowdShown: s.crowdShown, guitar: S.controller && S.controller.guitarId, programs: s.engine.renderer.info.programs.length, mem: { ...s.engine.renderer.info.memory } }; });

  await waitMark('reveal');
  res.revealMs = await mark('reveal'); res.wallToReveal = Date.now() - t0;
  if (mode === 'hidden') { check('boot finished while the tab was hidden', true, `reveal at ${res.revealMs} ms`); await page.evaluate(() => window.__show()); await page.waitForTimeout(500); }

  if (mode === 'patient') {
    await waitMark('background-idle');
    res.idleMs = await mark('background-idle'); res.enterReadyMs = await mark('enter-ready');
    await enter(); await frames(3);
    const dev = await page.evaluate(() => !!window.__shredder);
    for (const tier of ['full', 'reduced', 'minimal']) {
      if (dev) await page.evaluate((t) => window.__shredder.stageScene.engine.setQualityTier(t), tier);
      for (const venue of ['club', 'festival', 'hall']) {
        await phase(`${tier}/${venue}`); await hud(`[data-stage-venue="${venue}"]`);
        for (const cam of [1, 2, 3, 0]) { await hud(`[data-cam="${cam}"]`); await frames(2); }
      }
      if (!dev) break;
    }
    for (const guitar of ['sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass', 'strat']) {
      await phase('guitar/' + guitar); await hud(`[data-stage-guitar="${guitar}"]`); await frames(2); await hud('[data-cam="1"]'); await frames(2); await hud('[data-cam="0"]');
    }
    if (dev) for (const char of ['devon', 'chloe', 'maya', 'alex']) {
      await phase('char/' + char);
      await page.evaluate((c) => { const S = window.__shredder; S.stageScene.setCharacter(S.assets.getCharacterSync(c), { charId: c, hairColor: 'default', outfitColor: 'default', headwear: 'none', eyewear: 'none' }); }, char);
      await frames(2); await hud('[data-cam="1"]'); await frames(2); await hud('[data-cam="0"]');
    }
    const log = await page.evaluate(() => window.__glLog);
    const onStage = log.filter((e) => e.stage);
    const compiles = onStage.filter((e) => e.fn !== 'createTexture');
    check('no program created or linked, no shader compiled on the stage', compiles.length === 0, `${compiles.length} calls: ${JSON.stringify(compiles.slice(0, 8))}`);
    const tex = {}; for (const e of onStage) if (e.fn === 'createTexture') tex[e.phase] = (tex[e.phase] || 0) + 1;
    res.texturesCreatedOnStage = tex;
    check('no request on the stage', res.requestsOnStage.length === 0, res.requestsOnStage.join(','));
  }

  if (mode === 'eager' || mode === 'hidden' || mode === 'abort') {
    const clickedAt = Date.now();
    await enter();
    res.enterWaitMs = Date.now() - clickedAt; res.stageEnteredMs = await mark('stage-entered');
    check('stage entered after an Enter click at the reveal', true, `waited ${res.enterWaitMs} ms, on stage at ${res.stageEnteredMs} ms`);
    await frames(3);
    const picks = mode === 'abort' ? [['[data-stage-guitar="ibanez"]'], ['[data-stage-venue="club"]']] : [['[data-stage-guitar="sunburst"]'], ['[data-stage-venue="festival"]'], ['[data-stage-guitar="acoustic"]']];
    for (const [sel] of picks) { await phase(sel); await hud(sel); await frames(2); }
    if (mode === 'abort') {
      // The pick whose download failed is reported and has to be picked again
      await page.waitForTimeout(500);
      for (const [sel] of picks) { await hud(sel); await frames(2); }
      check('aborted downloads were asked for again', aborted.size >= 2, [...aborted].join(','));
    }
    const log = await page.evaluate(() => window.__glLog);
    const bad = log.filter((e) => e.stage && e.fn !== 'createTexture' && !e.busy);
    const inBusy = log.filter((e) => e.stage && e.fn !== 'createTexture' && e.busy).length;
    check('compiles on the stage happen only behind a busy state', bad.length === 0, `${bad.length} outside, ${inBusy} inside a busy state: ${JSON.stringify(bad.slice(0, 6))}`);
  }

  if (mode === 'switching') {
    for (const sel of ['[data-guitar="sunburst"]', '[data-char="devon"]', '[data-venue="club"]', '[data-guitar="ibanez"]', '[data-char="maya"]', '[data-venue="festival"]']) await page.evaluate((s) => document.querySelector(s).click(), sel);
    await enter(); await frames(3);
    const picked = await page.evaluate(() => { const S = window.__shredder; if (!S) return null; const s = S.stageScene; return { venue: s.activeVenueId, guitar: S.controller.guitarId, char: s.guitarist.charAsset ? s.guitarist.charAsset.id : (s.guitarist.characterId || null) }; });
    res.picked = picked;
    check('last picks are on stage', !picked || (picked.venue === 'festival' && picked.guitar === 'ibanez'), JSON.stringify(picked) + ' rig: ' + await page.evaluate(() => document.getElementById('hudRigSub').textContent));
    const log = await page.evaluate(() => window.__glLog);
    const bad = log.filter((e) => e.stage && e.fn !== 'createTexture' && !e.busy);
    check('no compile on the stage outside a busy state', bad.length === 0, JSON.stringify(bad.slice(0, 6)));
  }

  await frames(2);
  res.state = await state();
  res.rig = await page.evaluate(() => document.getElementById('hudRigSub').textContent);
  const playable = await page.evaluate(() => !document.getElementById('hudRoot').classList.contains('hidden') && document.getElementById('launchScreen').classList.contains('hidden'));
  await page.keyboard.press('KeyI'); await page.waitForTimeout(300);
  const chord = await page.evaluate(() => document.getElementById('hudChord').textContent.trim());
  check('ends on a playable stage', playable && chord === 'A', `chord readout ${chord}, rig ${res.rig}`);
  res.long = await page.evaluate(() => window.__long);
  res.marks = await page.evaluate(() => performance.getEntriesByType('mark').map((m) => [m.name.replace('shredder:', ''), Math.round(m.startTime)]));
  res.errors = errors; check('no page errors', errors.filter((e) => !/Failed to load resource|ERR_FAILED|net::/.test(e) || mode !== 'abort').length === 0, errors.slice(0, 4).join(' | '));
  if (process.argv[5]) await L.shot(page, process.argv[5]);
  fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
  console.log('marks', JSON.stringify(res.marks)); console.log('state', JSON.stringify(res.state));
  await browser.close();
  process.exit(res.checks.some((c) => !c.ok) ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
