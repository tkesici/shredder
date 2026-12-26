// node perf.cjs <portA> <portB> <tier> — frame cost of two builds in ONE browser (two tabs), loops stopped, blocks of timed renders interleaved.
// Each timed frame redraws both shadow maps (as while walking), renders through the engine and waits for the GPU with a 1-pixel read-back.
const { chromium } = require('playwright'); const fs = require('fs');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const [portA, portB, tier] = process.argv.slice(2);
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const pages = {};
  for (const port of [portA, portB]) {
    const page = await ctx.newPage(); pages[port] = page;
    await page.goto(`http://localhost:${port}/?quality=${tier}`);
    await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 400000, polling: 200 });
    await page.waitForFunction(() => performance.getEntriesByName('shredder:background-idle').length > 0 || (performance.getEntriesByName('shredder:reveal').length === 0 && [...document.querySelectorAll('[data-char],[data-venue]')].every((b) => !b.disabled)), null, { timeout: 400000, polling: 500 });
    await page.evaluate(() => document.getElementById('btnEnterStage').click());
    await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 120000 });
    await page.waitForTimeout(3000);
    // stop the game loop: frames are drawn by the measurement only
    await page.evaluate(() => { const s = window.__shredder.stageScene; const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; window.__raf = raf; });
    await page.waitForTimeout(1500);
  }
  const block = (page, cam, n) => page.evaluate(({ cam, n }) => { const s = window.__shredder.stageScene; const r = s.engine.renderer; const gl = r.getContext(); const px = new Uint8Array(4);
    if (s.cameraMode !== cam) { document.querySelector(`[data-cam="${cam}"]`).click(); s.update(0.016); }
    const out = [];
    for (let i = 0; i < n; i++) { s.update(0.016); const rig = s.lightRig; rig.key.shadow.needsUpdate = true; rig.followSpot.shadow.needsUpdate = true; const t = performance.now(); s.engine.render(s.camera, t); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); out.push(performance.now() - t); }
    return { ms: out, calls: r.info.render.calls, tris: r.info.render.triangles }; }, { cam, n });
  const res = {};
  for (const cam of [0, 1]) {
    for (const port of [portA, portB]) await block(pages[port], cam, 3); // settle
    for (let round = 0; round < 4; round++) for (const port of round % 2 ? [portB, portA] : [portA, portB]) { const b = await block(pages[port], cam, 8); const k = `${port}_cam${cam}`; (res[k] = res[k] || { ms: [], calls: b.calls, tris: b.tris }).ms.push(...b.ms); }
  }
  const stat = (a) => { const s = a.slice().sort((x, y) => x - y); return { mean: +(a.reduce((p, c) => p + c, 0) / a.length).toFixed(1), median: +s[Math.floor(s.length / 2)].toFixed(1), q1: +s[Math.floor(s.length / 4)].toFixed(1), min: +s[0].toFixed(1) }; };
  const out = {}; for (const [k, v] of Object.entries(res)) out[k] = { ...stat(v.ms), calls: v.calls, tris: v.tris };
  fs.writeFileSync(`${__dirname}/out/perf_${tier}.json`, JSON.stringify({ res, out }));
  console.log(tier, JSON.stringify(out));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
