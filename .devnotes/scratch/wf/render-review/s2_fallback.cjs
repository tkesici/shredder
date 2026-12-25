// s2_fallback.cjs <variant: nofloat|nomsaa|nofloat_nohalf> <outdir>
// Boots the trunk with the float-render-target extension (or its multisampling) stubbed out and looks at the picture.
const { R, det, freezeAll, save } = require('./s2_lib.cjs');
const fs = require('fs');
const [variant, out] = [process.argv[2], process.argv[3]];
const STUBS = {
  nofloat: `(() => { const P = WebGL2RenderingContext.prototype; const g = P.getExtension; P.getExtension = function (n) { return n === 'EXT_color_buffer_float' ? null : g.call(this, n); };
    const s = P.getSupportedExtensions; P.getSupportedExtensions = function () { return (s.call(this) || []).filter((n) => n !== 'EXT_color_buffer_float'); }; })();`,
  nofloat_nohalf: `(() => { const P = WebGL2RenderingContext.prototype; const g = P.getExtension; const off = ['EXT_color_buffer_float', 'EXT_color_buffer_half_float'];
    P.getExtension = function (n) { return off.includes(n) ? null : g.call(this, n); };
    const s = P.getSupportedExtensions; P.getSupportedExtensions = function () { return (s.call(this) || []).filter((n) => !off.includes(n)); }; })();`,
  nomsaa: `(() => { const P = WebGL2RenderingContext.prototype; const g = P.getInternalformatParameter; P.getInternalformatParameter = function (t, f, p) { if (f === 0x8C3A) return new Int32Array([2, 1]); return g.call(this, t, f, p); }; })();`,
};
(async () => {
  const init = `window.__fbLog = []; (() => { const P = WebGL2RenderingContext.prototype; const c = P.checkFramebufferStatus; P.checkFramebufferStatus = function (t) { const r = c.call(this, t); if (r !== 0x8CD5) window.__fbLog.push(r); return r; }; })();` + STUBS[variant];
  const { browser, page, errors, bootMs } = await R.open(5192, { spy: false, init });
  const log = { variant, bootMs, stats: {} };
  await page.screenshot({ path: `${out}/${variant}_launch.jpg`, type: 'jpeg', quality: 90 });
  log.targets = await page.evaluate(() => {
    const { stageScene: s, THREE } = window.__shredder; const e = s.engine; const r = e.renderer; const gl = r.getContext();
    const d = (t) => ({ type: t.texture.type, format: t.texture.format, internal: t.texture.internalFormat, colorSpace: t.texture.colorSpace, samples: t.samples, w: t.width, h: t.height });
    // Is each buffer complete? Bind through three and ask GL.
    const complete = (t) => { r.setRenderTarget(t); const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER); r.setRenderTarget(null); return st === gl.FRAMEBUFFER_COMPLETE ? 'complete' : '0x' + st.toString(16); };
    return {
      ext: (gl.getSupportedExtensions() || []).filter((n) => /color_buffer|float/.test(n)),
      scene: d(e.sceneTarget), haze: d(e.hazeTarget), inset: d(e.insetTarget), bloom0: d(e.post.bloomDown[0]),
      status: { scene: complete(e.sceneTarget), haze: complete(e.hazeTarget), inset: complete(e.insetTarget), bloom0: complete(e.post.bloomDown[0]), ao: complete(e.post.occlusionRaw) },
      env: s.scene.environment ? { type: s.scene.environment.type, w: s.scene.environment.image.width } : null,
      half: THREE.HalfFloatType, ubyte: THREE.UnsignedByteType, tier: e.qualityTier, glError: gl.getError(),
    };
  });
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await freezeAll(page);
  const base = { elapsed: 40, beat: 0, hype: 0.3, palette: 0 };
  for (const [cam, name] of [[0, 'tps'], [1, 'pov'], [2, 'front'], [3, 'arena']]) {
    await R.clickCam(page, cam);
    const r = await det(page, `${out}/${variant}_hall_${name}.jpg`, { ...base, steps: 90 });
    log.stats[`hall_${name}`] = { ...r.stats, err: r.info.glError };
  }
  // Stress: downbeat at full hype in the front view (highlights are what the fallback clips)
  const h = await det(page, `${out}/${variant}_hall_arena_hype.jpg`, { ...base, steps: 2, beat: 1, hype: 1 });
  log.stats.hall_arena_hype = h.stats;
  await R.setVenue(page, 'festival');
  await R.clickCam(page, 0);
  const f = await det(page, `${out}/${variant}_festival_tps.jpg`, { ...base, steps: 90 });
  log.stats.festival_tps = f.stats;
  log.fbIncomplete = await page.evaluate(() => window.__fbLog.slice(0, 20));
  log.errors = errors;
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(`${out}/${variant}_log.json`, JSON.stringify(log, null, 1));
  console.log(JSON.stringify(log, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
