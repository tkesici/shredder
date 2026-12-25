// s2_mem.cjs <port> <out.json> — GL object counts AND estimated GPU bytes over 10 venue switches, resizes in each tier,
// a device-pixel-ratio change, and what is left after teardown. Same script for baseline and trunk.
const { R } = require('./s2_lib.cjs');
const fs = require('fs');
const [port, outFile] = [+process.argv[2], process.argv[3]];
const BYTES_SPY = `(() => {
  const P = WebGL2RenderingContext.prototype;
  const BPP = { 0x8058: 4, 0x8C43: 4, 0x8051: 4, 0x8C41: 4, 0x8229: 1, 0x822B: 2, 0x881A: 8, 0x881B: 8, 0x8C3A: 4, 0x81A6: 4, 0x81A5: 2, 0x88F0: 4, 0x8CAC: 4, 0x8CAD: 8, 0x8814: 16, 0x822D: 2, 0x822F: 4, 0x822E: 4, 0x8230: 8, 0x1908: 4, 0x1907: 4, 0x1903: 1, 0x1902: 4 };
  const mem = (window.__glmem = { tex: new Map(), rb: new Map(), bound: {}, boundRb: null, unknown: {} });
  const bpp = (f) => { if (BPP[f] === undefined) { mem.unknown[f] = (mem.unknown[f] || 0) + 1; return 1; } return BPP[f]; };
  const oBT = P.bindTexture; P.bindTexture = function (t, tex) { mem.bound[t] = tex; return oBT.call(this, t, tex); };
  const oTS = P.texStorage2D; P.texStorage2D = function (t, levels, f, w, h) { const tex = mem.bound[t]; if (tex) mem.tex.set(tex, { bytes: w * h * bpp(f) * (levels > 1 ? 4 / 3 : 1) * (t === 0x8513 ? 6 : 1), w, h, f, levels }); return oTS.call(this, t, levels, f, w, h); };
  const oTS3 = P.texStorage3D; P.texStorage3D = function (t, levels, f, w, h, d) { const tex = mem.bound[t]; if (tex) mem.tex.set(tex, { bytes: w * h * d * bpp(f), w, h, f, levels }); return oTS3.call(this, t, levels, f, w, h, d); };
  const oTI = P.texImage2D; P.texImage2D = function (...a) { const t = a[0]; const face = t >= 0x8515 && t <= 0x851A; const tex = mem.bound[face ? 0x8513 : t]; if (tex && a[1] === 0) { let w = 0, h = 0; if (a.length >= 9) { w = a[3]; h = a[4]; } else { const s = a[5]; w = (s && (s.width || s.videoWidth)) || 0; h = (s && (s.height || s.videoHeight)) || 0; } const prev = mem.tex.get(tex); const bytes = w * h * bpp(a[2]) * 4 / 3; mem.tex.set(tex, { bytes: face && prev ? prev.bytes + bytes : bytes, w, h, f: a[2], levels: 0 }); } return oTI.apply(this, a); };
  const oDT = P.deleteTexture; P.deleteTexture = function (tex) { mem.tex.delete(tex); return oDT.call(this, tex); };
  const oBR = P.bindRenderbuffer; P.bindRenderbuffer = function (t, rb) { mem.boundRb = rb; return oBR.call(this, t, rb); };
  const oRS = P.renderbufferStorage; P.renderbufferStorage = function (t, f, w, h) { if (mem.boundRb) mem.rb.set(mem.boundRb, { bytes: w * h * bpp(f), w, h, f, samples: 1 }); return oRS.call(this, t, f, w, h); };
  const oRM = P.renderbufferStorageMultisample; P.renderbufferStorageMultisample = function (t, s, f, w, h) { if (mem.boundRb) mem.rb.set(mem.boundRb, { bytes: w * h * bpp(f) * Math.max(1, s), w, h, f, samples: s }); return oRM.call(this, t, s, f, w, h); };
  const oDR = P.deleteRenderbuffer; P.deleteRenderbuffer = function (rb) { mem.rb.delete(rb); return oDR.call(this, rb); };
  window.__glbytes = () => { let tex = 0, rb = 0; const big = []; for (const v of mem.tex.values()) { tex += v.bytes; if (v.bytes > 3e6) big.push('T' + v.w + 'x' + v.h + ':0x' + v.f.toString(16)); } for (const v of mem.rb.values()) { rb += v.bytes; if (v.bytes > 3e6) big.push('R' + v.w + 'x' + v.h + 'x' + v.samples + ':0x' + v.f.toString(16)); } return { texMB: +(tex / 1048576).toFixed(1), rbMB: +(rb / 1048576).toFixed(1), nTex: mem.tex.size, nRb: mem.rb.size, big: big.sort().join(' '), unknown: Object.keys(mem.unknown).map((k) => '0x' + (+k).toString(16)).join(',') }; };
})();`;
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port, { init: BYTES_SPY });
  const cdp = await page.context().newCDPSession(page);
  const log = { port, bootMs, snaps: {}, resizes: [] };
  const snap = async (name) => {
    await cdp.send('HeapProfiler.collectGarbage');
    const heap = await cdp.send('Runtime.getHeapUsage');
    const g = await page.evaluate(() => { const r = window.__shredder.stageScene.engine.renderer; const gl = r.getContext(); return { live: { ...window.__gl.live }, bytes: window.__glbytes(), mem: { ...r.info.memory }, programs: r.info.programs.length, canvas: [r.domElement.width, r.domElement.height], ratio: r.getPixelRatio(), glError: gl.getError() }; });
    log.snaps[name] = { ...g, jsMB: +(heap.usedSize / 1048576).toFixed(1) };
    console.log(port, name.padEnd(16), JSON.stringify(log.snaps[name]));
  };
  const frame = (n = 1) => R.stepRender(page, null, { steps: 2, dt: 1 / 60, renders: n });
  await snap('launch');
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  await frame(3); await snap('stage');
  for (let i = 0; i < 3; i++) { await R.setVenue(page, ['club', 'festival', 'hall'][i % 3]); await frame(1); }
  await snap('venues_3');
  for (let i = 3; i < 13; i++) { await R.setVenue(page, ['club', 'festival', 'hall'][i % 3]); await frame(1); }
  await snap('venues_13');
  const isTrunk = await page.evaluate(() => typeof window.__shredder.stageScene.engine.setQualityTier === 'function');
  const sizes = [[800, 500], [480, 800], [1280, 720], [960, 600], [640, 360], [1100, 700], [480, 800], [1600, 900], [801, 501], [960, 600]];
  const check = () => page.evaluate(() => {
    const s = window.__shredder.stageScene; const e = s.engine; const r = e.renderer; const gl = r.getContext();
    const c = r.domElement; const o = { css: [c.clientWidth, c.clientHeight], canvas: [c.width, c.height], ratio: +r.getPixelRatio().toFixed(3), aspect: +s.camera.aspect.toFixed(4), err: gl.getError() };
    if (e.sceneTarget) { const t = (x) => x.width + 'x' + x.height; o.rt = { scene: t(e.sceneTarget), haze: t(e.hazeTarget), bloom0: t(e.post.bloomDown[0]), bloom4: t(e.post.bloomDown[4]), ao: t(e.post.occlusionRaw) }; o.hero = e && s.lightRig.followSpot.shadow.map ? s.lightRig.followSpot.shadow.map.width : null; o.stage = s.lightRig.key.shadow.map ? s.lightRig.key.shadow.map.width : null; }
    return o;
  });
  for (const tier of isTrunk ? ['full', 'reduced', 'minimal'] : ['baseline']) {
    if (isTrunk) await page.evaluate((t) => window.__shredder.stageScene.engine.setQualityTier(t), tier);
    await frame(2);
    for (const [w, h] of sizes) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(120); await frame(1);
      const c = await check();
      const ok = c.css[0] === w && c.css[1] === h && c.canvas[0] === Math.floor(w * c.ratio) && c.canvas[1] === Math.floor(h * c.ratio) && (!c.rt || c.rt.scene === `${c.canvas[0]}x${c.canvas[1]}`) && Math.abs(c.aspect - w / h) < 1e-3 && c.err === 0;
      log.resizes.push({ tier, w, h, ok, ...c });
      if (!ok) console.log('RESIZE MISMATCH', tier, w, h, JSON.stringify(c));
    }
    await snap(`resizes_${tier}`);
  }
  if (isTrunk) { await page.evaluate(() => window.__shredder.stageScene.engine.setQualityTier('full')); await frame(2); }
  // Device pixel ratio 1 -> 2 at an unchanged CSS size (window dragged to a HiDPI monitor), then with a size change (browser zoom)
  log.dpr = {};
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 960, height: 600, deviceScaleFactor: 2, mobile: false });
  await page.waitForTimeout(300); await frame(1);
  log.dpr.sameCss = { dpr: await page.evaluate(() => window.devicePixelRatio), ...(await check()) };
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 480, height: 300, deviceScaleFactor: 2, mobile: false });
  await page.waitForTimeout(300); await frame(1);
  log.dpr.zoom200 = { dpr: await page.evaluate(() => window.devicePixelRatio), ...(await check()) };
  await cdp.send('Emulation.clearDeviceMetricsOverride'); await page.setViewportSize({ width: 960, height: 600 }); await page.waitForTimeout(300); await frame(2);
  log.dpr.back = { dpr: await page.evaluate(() => window.devicePixelRatio), ...(await check()) };
  console.log(port, 'dpr', JSON.stringify(log.dpr));
  await snap('after_dpr');
  // Pipeline footprint at a full-HD canvas
  await page.setViewportSize({ width: 1920, height: 1080 }); await page.waitForTimeout(200); await frame(2); await snap('fullhd');
  await page.setViewportSize({ width: 960, height: 600 }); await page.waitForTimeout(200); await frame(2); await snap('end');
  // Teardown with the context kept alive, so what is left on the GPU can be counted
  log.dispose = await page.evaluate(() => {
    const s = window.__shredder.stageScene; const r = s.engine.renderer; let error = null;
    const rig = s.lightRig; const shadowMapsBefore = rig && rig.key ? [!!rig.key.shadow.map, rig.followSpot && rig.followSpot.shadow ? !!rig.followSpot.shadow.map : null] : null;
    r.forceContextLoss = () => {}; const realDispose = r.dispose.bind(r); r.dispose = () => {};
    try { s.dispose(); } catch (e) { error = String(e && e.stack || e).slice(0, 400); }
    const names = r.info.programs.map((p) => (p.name || '?') + ':' + p.usedTimes);
    const res = { error, mem: { ...r.info.memory }, programs: r.info.programs.length, programNames: names, live: { ...window.__gl.live }, bytes: window.__glbytes(), shadowMapsBefore, shadowMapsAfter: rig && rig.key ? [!!rig.key.shadow.map, rig.followSpot && rig.followSpot.shadow ? !!rig.followSpot.shadow.map : null] : null };
    realDispose();
    res.liveAfterRendererDispose = { ...window.__gl.live }; res.bytesAfterRendererDispose = window.__glbytes();
    return res;
  });
  console.log(port, 'dispose', JSON.stringify(log.dispose));
  log.errors = errors;
  fs.writeFileSync(outFile, JSON.stringify(log, null, 1));
  console.log('errors', JSON.stringify(errors), 'resize mismatches', log.resizes.filter((x) => !x.ok).length, 'of', log.resizes.length);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
