// s2_ctx.cjs <port> <outdir> — WebGL context lost and restored while playing; (trunk) first person looking down at the lead's contact patch.
const { R, det, freezeAll, save } = require('./s2_lib.cjs');
const fs = require('fs');
const [port, out] = [+process.argv[2], process.argv[3]];
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port, { spy: false });
  const log = { port, bootMs };
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 1500 });
  const isTrunk = await page.evaluate(() => typeof window.__shredder.stageScene.engine.setQualityTier === 'function');
  const base = { elapsed: 40, beat: 0, hype: 0.3, palette: 0 };
  if (isTrunk) {
    await freezeAll(page);
    await R.clickCam(page, 1);
    const a = await det(page, `${out}/pov_down_${port}.jpg`, { ...base, steps: 90, pre: 's.lookPitch = -0.55;' });
    const b = await det(page, `${out}/pov_down_nopatch_${port}.jpg`, { ...base, steps: 0, pre: 's.lookPitch = -0.55; s.lightRig.leadContact.visible = false;' });
    await page.evaluate(() => { const s = window.__shredder.stageScene; s.lightRig.leadContact.visible = true; s.lookPitch = 0; });
    log.povDown = { with: a.stats, without: b.stats };
    await R.clickCam(page, 0);
    await page.evaluate(() => { const s = window.__shredder.stageScene; s.lastTimeMs = performance.now(); s.animFrameId = requestAnimationFrame(s.renderFrame); });
    await page.waitForTimeout(1500);
  }
  // Frame counter on the live loop
  await page.evaluate(() => { const e = window.__shredder.stageScene.engine; window.__n = 0; const o = e.render.bind(e); e.render = (c, t) => { window.__n++; return o(c, t); }; });
  const grab = (name) => page.evaluate(() => new Promise((resolve) => {
    const s = window.__shredder.stageScene; const e = s.engine; const o = e.render;
    // Read the canvas in the same task as the next real frame of the loop
    e.render = (c, t) => { o(c, t); e.render = o; const src = e.renderer.domElement; const cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height; const ctx = cv.getContext('2d'); ctx.drawImage(src, 0, 0); const d = ctx.getImageData(0, 0, cv.width, cv.height).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; resolve({ mean: +(sum / (d.length / 4) / 255).toFixed(4), url: cv.toDataURL('image/jpeg', 0.9), programs: e.renderer.info.programs.length, lost: e.renderer.getContext().isContextLost() }); };
  })).then((r) => { save(`${out}/${name}_${port}.jpg`, r.url); delete r.url; return r; });
  log.before = await grab('ctx_before');
  const t0 = Date.now();
  log.lose = await page.evaluate(() => { const gl = window.__shredder.stageScene.engine.renderer.getContext(); const ext = gl.getExtension('WEBGL_lose_context'); if (!ext) return 'no extension'; window.__ext = ext; window.__events = []; const c = gl.canvas; c.addEventListener('webglcontextlost', () => window.__events.push('lost')); c.addEventListener('webglcontextrestored', () => window.__events.push('restored')); ext.loseContext(); return 'lost'; });
  await page.waitForTimeout(1500);
  log.whileLost = await page.evaluate(() => ({ events: window.__events.slice(), frames: window.__n, lost: window.__shredder.stageScene.engine.renderer.getContext().isContextLost() }));
  await page.evaluate(() => window.__ext.restoreContext());
  // Shaders are recompiled on first use after a restore: give it time
  let after = null;
  try { after = await Promise.race([grab('ctx_after'), new Promise((_, rej) => setTimeout(() => rej(new Error('no frame within 150 s of the restore')), 150000))]); } catch (e) { after = { error: e.message }; }
  log.after = after; log.restoreMs = Date.now() - t0;
  await page.waitForTimeout(4000);
  try { log.later = await Promise.race([grab('ctx_later'), new Promise((_, rej) => setTimeout(() => rej(new Error('no later frame')), 60000))]); } catch (e) { log.later = { error: e.message }; }
  log.state = await page.evaluate(() => ({ events: window.__events.slice(), frames: window.__n, glError: window.__shredder.stageScene.engine.renderer.getContext().getError() }));
  log.errors = errors.slice(0, 12);
  fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(`${out}/ctx_${port}.json`, JSON.stringify(log, null, 1));
  console.log(JSON.stringify(log));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
