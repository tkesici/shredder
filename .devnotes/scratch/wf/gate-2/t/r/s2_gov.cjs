// s2_gov.cjs <outdir> — the governor on the REAL loop (StageScene.renderFrame -> update -> engine.render -> governor -> setPixelRatio / tier ->
// buffers, shadow maps), driven by a virtual clock: requestAnimationFrame and performance.now are replaced in the page, every frame is really drawn.
const { R, save } = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/s2_lib.cjs');
const fs = require('fs');
const out = process.argv[2];
(async () => {
  const { browser, page, errors, bootMs } = await R.open(5176, { spy: false, width: 480, height: 300 });
  const log = { bootMs };
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  // Take the clock over
  await page.evaluate(() => {
    const s = window.__shredder.stageScene; const e = s.engine; const r = e.renderer; const gl = r.getContext();
    const V = (window.__v = { t: performance.now(), queue: [], id: 0, changes: [], frames: 0, errors: [], hidden: false });
    cancelAnimationFrame(s.animFrameId);
    window.requestAnimationFrame = (cb) => { V.queue.push([++V.id, cb]); return V.id; };
    window.cancelAnimationFrame = (id) => { V.queue = V.queue.filter((q) => q[0] !== id); };
    performance.now = () => V.t;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => V.hidden });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (V.hidden ? 'hidden' : 'visible') });
    const state = () => `${e.qualityScale.toFixed(2)}/${e.qualityTier}`;
    V.state = state;
    /** Runs `frames` display refreshes `intervalMs` apart: every callback queued for the frame is called with the virtual time. */
    V.run = (frames, intervalMs) => {
      for (let i = 0; i < frames; i++) {
        V.t += intervalMs;
        const before = state(); const q = V.queue; V.queue = [];
        for (const [, cb] of q) { try { cb(V.t); } catch (err) { V.errors.push(String(err && err.stack || err).slice(0, 300)); } }
        if (q.length) V.frames++;
        const err = gl.getError(); if (err) V.errors.push('glError ' + err + ' at ' + V.t);
        if (state() !== before) V.changes.push({ t: +((V.t - V.t0) / 1000).toFixed(2), state: state(), canvas: r.domElement.width + 'x' + r.domElement.height, scene: e.sceneTarget.width + 'x' + e.sceneTarget.height, hero: s.lightRig.followSpot.shadow.mapSize.x, heroMap: s.lightRig.followSpot.shadow.map ? s.lightRig.followSpot.shadow.map.width : null });
      }
      return { state: state(), t: +((V.t - V.t0) / 1000).toFixed(2), queue: V.queue.length };
    };
    /** As a real player gets it: adaptive, tier not pinned, a fresh governor. */
    V.fresh = () => { e.adaptiveQuality = true; e.setQualityTier('full'); e.setQualityTier(null); r.setPixelRatio(1); e.governor.scaleValue = 1; e.resetFrameTiming(); V.t0 = V.t; V.changes = []; };
    V.pic = () => r.domElement.toDataURL('image/jpeg', 0.92);
    s.lastTimeMs = V.t; s.animFrameId = requestAnimationFrame(s.renderFrame);
  });
  const run = (frames, ms) => page.evaluate(([f, m]) => window.__v.run(f, m), [frames, ms]);
  const changes = () => page.evaluate(() => window.__v.changes.slice());
  const t0 = Date.now();

  // A. Frame-capped at 30 Hz, nothing else happens: the trial must end back at full quality.
  await page.evaluate(() => window.__v.fresh());
  const a1 = await run(175, 33.333);
  log.A = { end: a1, changes: await changes(), realMs: Date.now() - t0 };
  save(`${out}/gov_A_end.jpg`, await page.evaluate(() => window.__v.pic()));
  console.log('A capped 30 Hz:', JSON.stringify(log.A));

  // B. Tab hidden for a minute and shown again, long after the trial, through the game's own visibilitychange handler.
  const b = await page.evaluate(() => {
    const V = window.__v; const s = window.__shredder.stageScene; const before = V.state(); const queued = V.queue.length;
    V.hidden = true; document.dispatchEvent(new Event('visibilitychange')); const queuedHidden = V.queue.length;
    V.t += 60000;
    V.hidden = false; document.dispatchEvent(new Event('visibilitychange'));
    return { before, queued, queuedHidden, queuedShown: V.queue.length };
  });
  const b2 = await run(90, 33.333);
  log.B = { ...b, end: b2, changes: (await changes()).slice(log.A.changes.length) };
  console.log('B hidden 60 s then shown:', JSON.stringify(log.B));

  // C. Same capped device, but the window is resized 4.3 s after the start (during the trial's floor test).
  await page.evaluate(() => window.__v.fresh());
  await run(129, 33.333);
  const cMid = await page.evaluate(() => { const V = window.__v; const st = V.state(); window.dispatchEvent(new Event('resize')); return st; });
  const c2 = await run(300, 33.333);
  log.C = { atResize: cMid, end: c2, changes: await changes() };
  save(`${out}/gov_C_end.jpg`, await page.evaluate(() => window.__v.pic()));
  console.log('C resize at 4.3 s of the trial:', JSON.stringify(log.C));

  // D. Same, but the tab is hidden and shown again 2.5 s into the trial.
  await page.evaluate(() => window.__v.fresh());
  await run(75, 33.333);
  const dMid = await page.evaluate(() => { const V = window.__v; const st = V.state(); V.hidden = true; document.dispatchEvent(new Event('visibilitychange')); V.t += 5000; V.hidden = false; document.dispatchEvent(new Event('visibilitychange')); return st; });
  const d2 = await run(300, 33.333);
  log.D = { atHide: dMid, end: d2, changes: await changes() };
  console.log('D hidden/shown at 2.5 s of the trial:', JSON.stringify(log.D));

  // E. A fast 60 Hz machine for comparison: nothing may change, hidden/shown included.
  await page.evaluate(() => window.__v.fresh());
  await run(120, 16.667);
  await page.evaluate(() => { const V = window.__v; V.hidden = true; document.dispatchEvent(new Event('visibilitychange')); V.t += 30000; V.hidden = false; document.dispatchEvent(new Event('visibilitychange')); });
  const e2 = await run(180, 16.667);
  log.E = { end: e2, changes: await changes() };
  console.log('E 60 Hz + hidden/shown:', JSON.stringify(log.E));

  log.frames = await page.evaluate(() => ({ frames: window.__v.frames, errors: window.__v.errors.slice(0, 10) }));
  log.realMs = Date.now() - t0;
  log.errors = errors;
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(`${out}/gov_log.json`, JSON.stringify(log, null, 1));
  console.log('frames', JSON.stringify(log.frames), 'real s', (log.realMs / 1000).toFixed(0), 'page errors', JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
