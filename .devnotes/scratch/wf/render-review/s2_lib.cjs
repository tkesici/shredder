// Successor reviewer's helpers (own code). Builds on rv.cjs (predecessor reviewer's own helpers).
const R = require('./rv.cjs');
const fs = require('fs');
const path = require('path');

const save = (file, dataUrl) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64')); };

/**
 * One deterministic frame: `steps` settle updates with beat/hype/palette pinned, then the exact state
 * (elapsed, beat, hype) and one render through the engine, all in ONE task so the controller's own rAF
 * loop cannot interfere. Works on the baseline (5173) and on the trunk. Returns lossless stats.
 * opts: { steps, dt, elapsed, beat, hype, palette, pre (js source run with s), cam: {pos,target,fov,rel}, fmt, quality, fresh }
 */
async function det(page, file, opts = {}) {
  const res = await page.evaluate((o) => {
    const { stageScene: s, THREE } = window.__shredder;
    const rig = s.lightRig;
    const e = s.engine;
    const r = e.renderer;
    if (o.pre) new Function('s', 'THREE', o.pre)(s, THREE);
    const steps = o.steps ?? 0;
    const dt = o.dt ?? 1 / 30;
    if (o.elapsed != null) s.elapsed = o.elapsed - steps * dt;
    for (let i = 0; i < steps; i++) {
      s.hype = o.hype ?? 0.3; s.beatPulse = 0;
      if (o.palette != null) { rig.paletteStep = o.palette; rig.lastBeatPulse = 0; }
      s.update(dt);
    }
    s.hype = o.hype ?? 0.3; s.beatPulse = o.beat ?? 0;
    if (o.palette != null) { rig.paletteStep = o.palette; rig.lastBeatPulse = 1; }
    s.update(0);
    if (o.fresh !== false && rig.followSpot && rig.followSpot.shadow) { rig.key.shadow.needsUpdate = true; rig.followSpot.shadow.needsUpdate = true; }
    let cam = s.camera;
    if (o.cam) {
      cam = new THREE.PerspectiveCamera(o.cam.fov ?? 35, r.domElement.width / r.domElement.height, o.cam.near ?? 0.05, o.cam.far ?? 120);
      const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
      const root = s.guitarist.root;
      cam.position.copy(o.cam.rel ? root.localToWorld(V(o.cam.pos)) : V(o.cam.pos));
      cam.lookAt(o.cam.rel ? root.localToWorld(V(o.cam.target)) : V(o.cam.target));
      cam.updateMatrixWorld(true);
      if (rig.update && o.cam.eye !== false && rig.update.length >= 7) rig.update(0, s.elapsed, s.beatPulse, s.hype, s.playerX, s.playerZ, cam);
    } else {
      s.cullCrowd();
    }
    if (typeof e.setFilmLook === 'function') e.render(cam, performance.now());
    else if (o.cam) r.render(s.scene, cam);
    else e.render(cam, performance.now());
    const src = r.domElement;
    let stats = null;
    if (o.stats !== false) {
      const c = window.__statCanvas || (window.__statCanvas = document.createElement('canvas'));
      c.width = src.width; c.height = src.height;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(src, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      const n = c.width * c.height;
      const hist = new Uint32Array(256);
      let sum = 0, le2 = 0, dark = 0, clip = 0;
      const lin = new Float32Array(256);
      for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = v; }
      for (let i = 0; i < n; i++) {
        const R8 = d[i * 4], G8 = d[i * 4 + 1], B8 = d[i * 4 + 2];
        const luma = 0.2126 * R8 + 0.7152 * G8 + 0.0722 * B8;   // display-referred (encoded) luma, like stats.py
        sum += luma; hist[Math.min(255, Math.round(luma))]++;
        if (Math.max(R8, G8, B8) <= 2) le2++;
        if (luma < 0.04 * 255) dark++;
        if (Math.max(R8, G8, B8) >= 253) clip++;
      }
      let acc = 0, median = 0;
      for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n / 2) { median = i; break; } }
      stats = { mean: +(sum / n / 255).toFixed(4), median: +(median / 255).toFixed(4), le2: +(100 * le2 / n).toFixed(2), dark: +(100 * dark / n).toFixed(2), clip: +(100 * clip / n).toFixed(2), w: c.width, h: c.height };
    }
    const info = { calls: r.info.render.calls, tris: r.info.render.triangles, glError: r.getContext().getError() };
    return { data: o.noImage ? null : src.toDataURL(o.fmt || 'image/jpeg', o.quality ?? 0.92), stats, info };
  }, opts);
  if (file && res.data) save(file, res.data);
  return { stats: res.stats, info: res.info };
}

/** Stops the controller's rAF loop too (beats, hype) so nothing but our evaluate calls drives the stage. */
async function freezeAll(page) {
  await page.evaluate(() => {
    const { stageScene: s, controller: c } = window.__shredder;
    cancelAnimationFrame(s.animFrameId); s.__frozen = true;
  });
}

module.exports = { R, save, det, freezeAll };
