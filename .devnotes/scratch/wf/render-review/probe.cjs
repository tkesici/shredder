// probe.cjs <outdir> — trunk: AO buffers, stage shadow map dump, follow-spot fixtures, beam behind lead, texture generation cost, allocation + CPU profiles.
const R = require('./rv.cjs');
const fs = require('fs');
const { PNG } = (() => { try { return require('pngjs'); } catch (e) { return {}; } })();
const out = process.argv[2];
const save = (file, data) => { fs.mkdirSync(require('path').dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64')); };
(async () => {
  const { browser, page, errors, bootMs } = await R.open(5192);
  const log = { bootMs };
  // (e) texture generation cost, measured on a fresh copy of the module while the launch screen idles
  log.textures = await page.evaluate(async () => {
    const m = await import('/src/game/StageTextures.ts?probe=' + Date.now());
    const names = ['getCymbalTextures', 'getCoatedDrumheadTextures', 'getKickFrontHeadTexture', 'getLeatherStrapTextures', 'getSpeakerGrilleTextures', 'getStageCurtainTextures', 'getBrickWallTextures', 'getNightSkyTexture', 'getTourBannerTexture', 'getSoftGlowTexture', 'getHazeNoiseTexture', 'getStageWearTexture', 'getContactShadowTexture', 'getRiserFasciaTexture', 'getDrumRugTexture'];
    const res = {};
    for (const n of names) { if (typeof m[n] !== 'function') { res[n] = null; continue; } const a = performance.now(); m[n](); res[n] = +(performance.now() - a).toFixed(1); }
    // whole prewarm on another fresh copy, with a pause that never yields: total main-thread time and the longest single map
    const m2 = await import('/src/game/StageTextures.ts?probe2=' + Date.now());
    let longest = 0; let last = performance.now(); const t0 = last;
    await m2.prewarmStageTextures(async () => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; });
    res.prewarmTotal = +(performance.now() - t0).toFixed(1); res.longestMap = +longest.toFixed(1);
    return res;
  });
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 2, settleMs: 300 });
  await R.freeze(page);
  await page.evaluate(() => { const s = window.__shredder.stageScene; s.elapsed = 40; });
  await R.stepRender(page, null, { steps: 100 });
  // (a) AO buffers of the front view
  const ao = await page.evaluate(() => {
    const { stageScene: s, THREE } = window.__shredder; const r = s.engine.renderer; const post = s.engine.post; const rig = s.lightRig;
    s.hype = 0.3; s.beatPulse = 0; s.update(0); rig.key.shadow.needsUpdate = true; rig.followSpot.shadow.needsUpdate = true;
    s.cullCrowd(); s.engine.render(s.camera, performance.now());
    const grab = (rt) => { const w = rt.width, h = rt.height; const buf = new Uint8Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, buf); return { w, h, buf }; };
    const raw = grab(post.occlusionRaw); const blur = grab(post.occlusionBlurred);
    const toPng = ({ w, h, buf }, ch) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d'); const img = ctx.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((h - 1 - y) * w + x) * 4, o = (y * w + x) * 4; const v = buf[i + ch]; img.data[o] = img.data[o + 1] = img.data[o + 2] = v; img.data[o + 3] = 255; } ctx.putImageData(img, 0, 0); return c.toDataURL('image/png'); };
    const cam = s.camera; const far = cam.far, near = cam.near;
    const cols = {};
    for (const x of [60, 240, 420]) { const rows = []; for (let y = 0; y < raw.h; y++) { const i = (y * raw.w + x) * 4; const d = (raw.buf[i + 1] / 255 + raw.buf[i + 2] / 255 / 255) * far; rows.push([y, raw.buf[i], blur.buf[(y * blur.w + x) * 4], +d.toFixed(3)]); } cols[x] = rows; }
    return { size: [raw.w, raw.h], near, far, fov: cam.fov, camPos: cam.position.toArray(), rawPng: toPng(raw, 0), blurPng: toPng(blur, 0), cols, proj: [cam.projectionMatrix.elements[5], cam.projectionMatrix.elements[10], cam.projectionMatrix.elements[14]] };
  });
  save(`${out}/ao_raw.png`, ao.rawPng); save(`${out}/ao_blur.png`, ao.blurPng);
  log.ao = { size: ao.size, near: ao.near, far: ao.far, fov: ao.fov, camPos: ao.camPos, proj: ao.proj };
  fs.writeFileSync(`${out}/ao_cols.json`, JSON.stringify(ao.cols));
  // (b) stage shadow map around the mic stand + shadow camera numbers
  const sh = await page.evaluate(() => {
    const { stageScene: s, THREE } = window.__shredder; const r = s.engine.renderer; const rig = s.lightRig;
    const key = rig.key.shadow; const hero = rig.followSpot.shadow; const kc = key.camera; const hc = hero.camera;
    const info = { keyMap: [key.map.width, key.map.height], keyExtent: [kc.right - kc.left, kc.top - kc.bottom, kc.near, kc.far], keyBias: [key.bias, key.normalBias, key.radius], heroMap: [hero.map.width, hero.map.height], heroFov: hc.fov, heroNearFar: [hc.near, hc.far], heroBias: [hero.bias, hero.normalBias, hero.radius], followDist: rig.followSpot.position.distanceTo(rig.followSpot.target.position) };
    const p = new THREE.Vector4(-1.35, 1.25 + 0.8, 3.45, 1).applyMatrix4(key.matrix); const u = p.x / p.w, v = p.y / p.w;
    const W = 160; const x0 = Math.max(0, Math.round(u * key.map.width - W / 2)), y0 = Math.max(0, Math.round(v * key.map.height - W / 2));
    const buf = new Uint8Array(W * W * 4); r.readRenderTargetPixels(key.map, x0, y0, W, W, buf);
    const c = document.createElement('canvas'); c.width = W; c.height = W; const ctx = c.getContext('2d'); const img = ctx.createImageData(W, W);
    const d = new Float32Array(W * W); let mn = 1, mx = 0;
    for (let i = 0; i < W * W; i++) { const v4 = [buf[i * 4] / 255, buf[i * 4 + 1] / 255, buf[i * 4 + 2] / 255, buf[i * 4 + 3] / 255]; const depth = v4[0] * (255 / 256) + v4[1] * (255 / 256 / 256) + v4[2] * (255 / 256 / 65536) + v4[3] / 16777216; d[i] = depth; if (depth < mn) mn = depth; if (depth > mx) mx = depth; }
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const val = Math.round(255 * (d[(W - 1 - y) * W + x] - mn) / Math.max(1e-6, mx - mn)); const o = (y * W + x) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = val; img.data[o + 3] = 255; }
    ctx.putImageData(img, 0, 0);
    info.window = [x0, y0, W, mn, mx, u, v];
    return { info, png: c.toDataURL('image/png') };
  });
  save(`${out}/stage_shadow_mic.png`, sh.png); log.shadow = sh.info;
  // (c) follow-spot fixture per venue, (d) beams behind the lead
  for (const venue of ['festival', 'club', 'hall']) {
    await R.setVenue(page, venue);
    await R.stepRender(page, null, { steps: 30 });
    const f = await page.evaluate(() => window.__shredder.stageScene.lightRig.followSpot.position.toArray());
    await R.freeShot(page, `${out}/follow_${venue}.jpg`, { pos: [f[0] + 5.5, f[1] + 1.2, f[2] - 7.5], target: [f[0], f[1] - 0.6, f[2]], fov: 40 });
    if (venue === 'festival') await R.freeShot(page, `${out}/follow_${venue}_wide.jpg`, { pos: [9, 6, -2], target: [f[0], f[1] - 2, f[2] + 2], fov: 55 });
  }
  for (const [i, e] of [40, 43.1, 46.3, 49.9].entries()) {
    await page.evaluate((e) => { window.__shredder.stageScene.elapsed = e; }, e);
    await R.stepRender(page, null, { steps: 2, dt: 1 / 60 });
    await R.freeShot(page, `${out}/beam_behind_${i}.png`, { rel: true, pos: [0.25, 0.55, 2.3], target: [0, 1.55, 0], fov: 40 });
  }
  // (f) allocations in update paths (sampling heap profiler), (g) CPU profile of update in POV
  const cdp = await page.context().newCDPSession(page);
  const topAlloc = (profile) => { const acc = new Map(); const walk = (n) => { const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').slice(-1)[0].split('?')[0]}:${n.callFrame.lineNumber + 1}`; acc.set(k, (acc.get(k) || 0) + n.selfSize); for (const c of n.children || []) walk(c); }; walk(profile.head); return [...acc.entries()].filter((e) => e[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 28); };
  await R.clickCam(page, 0); await R.stepRender(page, null, { steps: 60 });
  await cdp.send('HeapProfiler.enable');
  await cdp.send('HeapProfiler.collectGarbage');
  await cdp.send('HeapProfiler.startSampling', { samplingInterval: 512 });
  await page.evaluate(() => { const s = window.__shredder.stageScene; for (let i = 0; i < 1500; i++) { s.hype = 0.3; s.update(1 / 60); s.cullCrowd(); } });
  log.allocUpdateTps = topAlloc((await cdp.send('HeapProfiler.stopSampling')).profile);
  await cdp.send('HeapProfiler.startSampling', { samplingInterval: 512 });
  await page.evaluate(() => { const s = window.__shredder.stageScene; for (let i = 0; i < 24; i++) { s.engine.render(s.camera, performance.now()); } });
  log.allocRender = topAlloc((await cdp.send('HeapProfiler.stopSampling')).profile);
  await R.clickCam(page, 1); await R.stepRender(page, null, { steps: 60 });
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
  log.povUpdateMs = await page.evaluate(() => { const s = window.__shredder.stageScene; const a = performance.now(); for (let i = 0; i < 150; i++) { s.hype = 0.3; s.update(1 / 60); } return (performance.now() - a) / 150; });
  const prof = (await cdp.send('Profiler.stop')).profile;
  { const self = new Map(); const dt = prof.timeDeltas; const byId = new Map(prof.nodes.map((n) => [n.id, n])); prof.samples.forEach((id, i) => { const n = byId.get(id); const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').slice(-1)[0].split('?')[0]}:${n.callFrame.lineNumber + 1}`; self.set(k, (self.get(k) || 0) + dt[i] / 1000); }); log.povCpuTop = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, v]) => [k, +v.toFixed(1)]); }
  log.errors = errors;
  fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log(JSON.stringify({ textures: log.textures, shadow: log.shadow, ao: log.ao, povUpdateMs: log.povUpdateMs, errors }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
