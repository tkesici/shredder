// Local helpers for the render-1 stage (build on the shared lib).
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs');
const path = require('path');

/** Opens the game; `quality` adds ?quality= (ignored by the baseline). */
async function open(port, { quality = null, width = 960, height = 600, init = null } = {}) {
  const url = `http://localhost:${port}/` + (quality ? `?quality=${quality}` : '');
  return L.open(port, { url, width, height, init });
}

/** Median frame interval (ms), draw calls and triangles per frame over `n` frames of the running game loop. */
async function measure(page, n = 12) {
  return page.evaluate(async (n) => {
    const r = window.__shredder.stageScene.engine.renderer;
    const prevAuto = r.info.autoReset;
    r.info.autoReset = false;
    const dts = [], calls = [], tris = [];
    let last = await new Promise(requestAnimationFrame);
    r.info.reset();
    for (let i = 0; i < n; i++) {
      const t = await new Promise(requestAnimationFrame);
      dts.push(t - last); last = t;
      calls.push(r.info.render.calls); tris.push(r.info.render.triangles);
      r.info.reset();
    }
    r.info.autoReset = prevAuto;
    const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    const mean = dts.reduce((a, b) => a + b, 0) / dts.length;
    return { ms: +med(dts).toFixed(1), mean: +mean.toFixed(1), min: +Math.min(...dts).toFixed(1), calls: med(calls), tris: med(tris) };
  }, n);
}

/** GPU-side inventory after the current scene has been shown. */
async function inventory(page) {
  return page.evaluate(() => {
    const r = window.__shredder.stageScene.engine.renderer;
    return { programs: r.info.programs.length, geometries: r.info.memory.geometries, textures: r.info.memory.textures };
  });
}

/**
 * Free-camera render through whatever pipeline the build has: the engine's own frame function when
 * it accepts a camera (new pipeline), else a plain renderer.render (baseline). World coordinates
 * unless `rel` (guitarist-local) or `bone`.
 */
async function view(page, file, { pos, target = [0, 1, 0], fov = 32, rel = false, bone = null, near = 0.02, far = 120 } = {}) {
  const data = await page.evaluate(({ pos, target, fov, rel, bone, near, far }) => {
    const { stageScene: s, THREE } = window.__shredder;
    const r = s.engine.renderer;
    const root = s.guitarist.root;
    const cam = new THREE.PerspectiveCamera(fov, r.domElement.width / r.domElement.height, near, far);
    const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
    let p, t;
    if (bone) {
      let b = null; s.guitarist.model.traverse((o) => { if (o.name === bone) b = o; });
      t = b.getWorldPosition(new THREE.Vector3());
      p = t.clone().add(root.localToWorld(V(pos)).sub(root.localToWorld(new THREE.Vector3())));
    } else if (rel) { p = root.localToWorld(V(pos)); t = root.localToWorld(V(target)); }
    else { p = V(pos); t = V(target); }
    cam.position.copy(p); cam.lookAt(t); cam.updateMatrixWorld(true);
    if (s.engine.qualityTier !== undefined) s.engine.render(cam, performance.now());
    else r.render(s.scene, cam);
    return r.domElement.toDataURL('image/jpeg', 0.92);
  }, { pos, target, fov, rel, bone, near, far });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
}

async function setVenue(page, venue, settleMs = 1500) {
  await page.evaluate((v) => document.querySelector(`[data-stage-venue="${v}"]`).click(), venue);
  await page.waitForTimeout(settleMs);
}

module.exports = { ...L, open, measure, inventory, view, setVenue };
