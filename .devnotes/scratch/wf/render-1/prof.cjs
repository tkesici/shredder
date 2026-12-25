// usage: node prof.cjs <port> <quality|-> [cams=0,2] -> per-pass GPU time (gl.finish after every render call), hall
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/rl.cjs');
(async () => {
  const port = +process.argv[2]; const quality = process.argv[3] && process.argv[3] !== '-' ? process.argv[3] : null;
  const cams = (process.argv[4] || '0,2').split(',').map(Number);
  const { browser, page, errors } = await R.open(port, { quality });
  await R.enterStage(page, { char: 'alex', guitar: 'strat', venue: 'hall', cam: 0, settleMs: 2500 });
  await page.evaluate(() => {
    const s = window.__shredder.stageScene; const r = s.engine.renderer; const gl = r.getContext();
    const acc = window.__acc = {}; const add = (k, t) => { acc[k] = (acc[k] || 0) + t; };
    // A one-pixel read from a private framebuffer is the only call that waits for the software rasteriser to catch up
    const fb = gl.createFramebuffer(); const tex = gl.createTexture(); const px = new Uint8Array(4);
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const sync = () => {
      const read = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING); const draw = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      if (!window.__fbReady) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); window.__fbReady = true; }
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, draw);
    };
    r.resetState();
    const origRender = r.render.bind(r);
    const origShadow = r.shadowMap.render.bind(r.shadowMap);
    let shadowMs = 0;
    r.shadowMap.render = (lights, scene, camera) => { const t0 = performance.now(); origShadow(lights, scene, camera); sync(); shadowMs += performance.now() - t0; };
    r.render = (scene, camera) => {
      const target = r.getRenderTarget();
      sync(); const t0 = performance.now(); shadowMs = 0;
      origRender(scene, camera); sync();
      const t = performance.now() - t0;
      let key;
      if (scene === s.scene) key = 'scene';
      else if (scene.isScene) key = target ? `sceneOther@${target.width}x${target.height}` : 'sceneOther@canvas';
      else key = (scene.material && scene.material.fragmentShader ? scene.material.fragmentShader.match(/uniform sampler2D (\w+)/)[1] : 'pass') + '@' + (target ? `${target.width}x${target.height}` : 'canvas');
      add(key, t - shadowMs); if (shadowMs > 0) add('shadows', shadowMs);
    };
    window.__frames = 0;
    const tick = () => { window.__frames++; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  });
  const out = {};
  for (const cam of cams) {
    await R.setCam(page, cam, 1500);
    await page.evaluate(() => { for (const k of Object.keys(window.__acc)) delete window.__acc[k]; window.__frames = 0; window.__t0 = performance.now(); });
    await page.waitForTimeout(7000);
    out['cam' + cam] = await page.evaluate(() => { const n = window.__frames; const o = { frames: n, frameMs: +((performance.now() - window.__t0) / n).toFixed(0) }; for (const [k, v] of Object.entries(window.__acc)) o[k] = +(v / n).toFixed(1); return o; });
  }
  console.log(JSON.stringify({ label: `${port}:${quality || 'default'}`, ...out, errors: errors.filter((e) => !/ReadPixels/.test(e)).length }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
