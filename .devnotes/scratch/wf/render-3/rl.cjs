// render-3 helpers. Builds on the reviewer's rv.cjs (GL spy, freeze, setVenue, clickCam).
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/rv.cjs');
const fs = require('fs');
const path = require('path');

const save = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64')); };

/**
 * One deterministic frame. Show time, palette step, beat and hype are pinned in the same task as
 * update + render (the game controller's own rAF loop fires beats between tasks), both shadow maps are fresh.
 *   steps/dt: fixed update steps before the frame; elapsed: show time set before the steps (null = keep)
 *   beat/hype: state of the rendered frame; plain: render with a neutral grade (trunk builds only)
 *   cam: { pos, target, fov, rel } free camera (through the engine); pre: JS run first with (s, THREE)
 *   file: .jpg or .png to write; stats: return luma statistics of the frame (lossless, from the canvas)
 */
async function det(page, file, opts = {}) {
  const o = { steps: 0, dt: 1 / 30, elapsed: null, beat: 0, hype: 0.3, plain: false, cam: null, pre: '', post: '', stats: true, quality: 0.92, ...opts };
  const res = await page.evaluate((o) => {
    const { stageScene: s, THREE } = window.__shredder;
    const rig = s.lightRig;
    const r = s.engine.renderer;
    if (o.pre) new Function('s', 'THREE', o.pre)(s, THREE);
    if (o.elapsed != null) s.elapsed = o.elapsed;
    rig.paletteStep = 0; rig.lastBeatPulse = 0;
    for (let i = 0; i < o.steps; i++) { s.hype = o.hype; s.beatPulse = 0; s.update(o.dt); }
    s.hype = o.hype; s.beatPulse = o.beat; s.update(0);
    if (o.post) new Function('s', 'THREE', o.post)(s, THREE);
    if (rig.key && rig.key.shadow) rig.key.shadow.needsUpdate = true;
    if (rig.followSpot && rig.followSpot.shadow) rig.followSpot.shadow.needsUpdate = true;
    s.cullCrowd();
    let camera = s.camera;
    if (o.cam) {
      camera = new THREE.PerspectiveCamera(o.cam.fov || 35, r.domElement.width / r.domElement.height, o.cam.near || 0.05, o.cam.far || 120);
      const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
      const root = s.guitarist.root;
      camera.position.copy(o.cam.rel ? root.localToWorld(V(o.cam.pos)) : V(o.cam.pos));
      camera.lookAt(o.cam.rel ? root.localToWorld(V(o.cam.target)) : V(o.cam.target));
      camera.updateMatrixWorld(true);
    }
    const hasPipeline = typeof s.engine.setFilmLook === 'function';
    let look = null;
    if (o.plain && hasPipeline) {
      look = s.engine.post.look;
      s.engine.setFilmLook({ ...look, vignette: 0, grain: 0, saturation: 1, contrast: 1, shadowTint: 0xffffff, highlightTint: 0xffffff });
    }
    if (hasPipeline) s.engine.render(camera, performance.now());
    else r.render(s.scene, camera);
    if (look) s.engine.setFilmLook(look);
    const out = { tier: s.engine.qualityTier || 'baseline', elapsed: s.elapsed };
    if (o.stats) {
      const c = document.createElement('canvas'); c.width = r.domElement.width; c.height = r.domElement.height;
      const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(r.domElement, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data; const n = d.length / 4;
      const hist = new Uint32Array(256); let sum = 0, dark = 0, le2 = 0, clip = 0;
      for (let i = 0; i < d.length; i += 4) {
        const l = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; const mx = Math.max(d[i], d[i + 1], d[i + 2]);
        sum += l; hist[Math.min(255, Math.round(l * 255))]++; if (l < 0.04) dark++; if (mx <= 2) le2++; if (mx > 0.98 * 255) clip++;
      }
      let acc = 0, med = 0; for (let k = 0; k < 256; k++) { acc += hist[k]; if (acc >= n / 2) { med = k / 255; break; } }
      out.stats = { mean: +(sum / n).toFixed(4), med: +med.toFixed(4), dark: +(100 * dark / n).toFixed(2), le2: +(100 * le2 / n).toFixed(2), clip: +(100 * clip / n).toFixed(3) };
    }
    if (o.file) out.data = o.file.endsWith('.png') ? r.domElement.toDataURL('image/png') : r.domElement.toDataURL('image/jpeg', o.quality);
    return out;
  }, { ...o, file: file || null });
  if (file) save(file, res.data);
  delete res.data;
  return res;
}

module.exports = { R, L: R.L, save, det };
