// probe45.cjs <port> <outdir> — F4: AO buffers of the front view by row + which depth texel the nearest filter returns under
// each AO pixel centre. F5: what the dotted line next to the mic stand is (shadows off / wear map flat).
const { R, L, det, save } = require('./rl.cjs');
const fs = require('fs');
const [port, out] = [+process.argv[2], process.argv[3]];
const Y = 1.25;
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port);
  const log = { port, bootMs };
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 2, settleMs: 300 });
  await R.freeze(page);
  await det(page, `${out}/front.png`, { steps: 100, elapsed: 40, stats: false });
  const f4 = await page.evaluate(() => {
    const { stageScene: s, THREE } = window.__shredder; const r = s.engine.renderer; const post = s.engine.post;
    const grab = (rt) => { const w = rt.width, h = rt.height; const buf = new Uint8Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, buf); return { w, h, buf }; };
    const toPng = ({ w, h, buf }, ch) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d'); const img = ctx.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((h - 1 - y) * w + x) * 4, o = (y * w + x) * 4; const v = buf[i + ch]; img.data[o] = img.data[o + 1] = img.data[o + 2] = v; img.data[o + 3] = 255; } ctx.putImageData(img, 0, 0); return c.toDataURL('image/png'); };
    const raw = grab(post.occlusionRaw); const blur = grab(post.occlusionBlurred);
    // rows from the top of the picture: share of texels with raw occlusion (< 240), mean raw, mean blurred
    const rows = [];
    for (let y = raw.h - 1; y >= 0; y--) { let n = 0, sum = 0, sumB = 0; for (let x = 0; x < raw.w; x++) { const v = raw.buf[(y * raw.w + x) * 4]; if (v < 240) n++; sum += v; sumB += blur.buf[(y * raw.w + x) * 4]; } rows.push([raw.h - 1 - y, +(n / raw.w).toFixed(3), +(sum / raw.w).toFixed(1), +(sumB / raw.w).toFixed(1)]); }
    const depth = s.engine.sceneTarget.depthTexture;
    const mat = new THREE.ShaderMaterial({
      uniforms: { tDepth: { value: depth } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tDepth; varying vec2 vUv; void main(){ float d = texture2D(tDepth, vUv).r; ivec2 b = ivec2(gl_FragCoord.xy) * 2;
        float d00 = texelFetch(tDepth, b, 0).r; float d10 = texelFetch(tDepth, b + ivec2(1, 0), 0).r; float d01 = texelFetch(tDepth, b + ivec2(0, 1), 0).r; float d11 = texelFetch(tDepth, b + ivec2(1, 1), 0).r;
        float lower = (d == d00 || d == d10) ? 1.0 : 0.0; float upper = (d == d01 || d == d11) ? 1.0 : 0.0; float left = (d == d00 || d == d01) ? 1.0 : 0.0;
        gl_FragColor = vec4(lower, upper, left, 1.0); }`,
      depthTest: false, depthWrite: false, toneMapped: false });
    const rt = new THREE.WebGLRenderTarget(raw.w, raw.h, { depthBuffer: false });
    const mesh = new THREE.Mesh(post.triangle, mat); mesh.frustumCulled = false;
    r.setRenderTarget(rt); r.render(mesh, post.camera); r.setRenderTarget(null);
    const pick = grab(rt); rt.dispose(); mat.dispose();
    // rows from the top: texels where only the lower / only the upper depth row matches what the filter returned, or both / neither
    const pickRows = [];
    for (let y = pick.h - 1; y >= 0; y--) { let lo = 0, up = 0, both = 0, none = 0; for (let x = 0; x < pick.w; x++) { const i = (y * pick.w + x) * 4; const l = pick.buf[i] > 127, u = pick.buf[i + 1] > 127; if (l && u) both++; else if (l) lo++; else if (u) up++; else none++; } pickRows.push([pick.h - 1 - y, lo, up, both, none]); }
    return { size: [raw.w, raw.h], depthSize: [depth.image.width, depth.image.height], rows, pickRows, rawPng: toPng(raw, 0), blurPng: toPng(blur, 0) };
  });
  save(`${out}/ao_raw.png`, f4.rawPng); save(`${out}/ao_blur.png`, f4.blurPng);
  delete f4.rawPng; delete f4.blurPng;
  fs.writeFileSync(`${out}/f4.json`, JSON.stringify(f4));
  log.f4 = { size: f4.size, depthSize: f4.depthSize };

  const MIC = { pos: [-0.3, Y + 0.55, 2.2], target: [-1.35, Y + 0.1, 3.45], fov: 34 };
  await det(page, `${out}/mic_a.png`, { cam: MIC, stats: false });
  await det(page, `${out}/mic_noshadow.png`, { cam: MIC, stats: false, pre: 's.lightRig.key.shadow.intensity = 0; s.lightRig.followSpot.shadow.intensity = 0;' });
  log.wearFound = await page.evaluate(() => { const s = window.__shredder.stageScene; let n = 0; s.lightRig.key.shadow.intensity = 1; s.lightRig.followSpot.shadow.intensity = 1; s.scene.traverse((o) => { const m = o.material; if (m && m.roughnessMap && m.roughnessMap.isDataTexture && !m.__flat) { m.__flat = true; n++; s.__wear = m.roughnessMap; s.__wearData = m.roughnessMap.image.data.slice(); m.roughnessMap.image.data.fill(143); m.roughnessMap.needsUpdate = true; } }); return n; });
  await det(page, `${out}/mic_nowear.png`, { cam: MIC, stats: false });
  await page.evaluate(() => { const s = window.__shredder.stageScene; if (s.__wear) { s.__wear.image.data.set(s.__wearData); s.__wear.needsUpdate = true; } });
  await det(page, `${out}/mic_noao.png`, { cam: MIC, stats: false, pre: `s.engine.setQualityTier('reduced')` });
  log.micCast = await page.evaluate(() => { const s = window.__shredder.stageScene; const out = []; s.scene.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.type === 'CylinderGeometry' && o.parent && o.parent.children.length >= 9 && Math.abs(o.parent.position.x + 1.35) < 0.01) out.push([o.geometry.parameters.height, o.castShadow, o.receiveShadow]); }); return out; });
  log.errors = errors;
  fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log(JSON.stringify(log));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
