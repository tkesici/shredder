// Capture helpers for the chars track: deterministic stepping and free-camera renders.
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs');
const path = require('path');

/** Stops the game's own render loop so that frames only advance through step(). */
async function freeze(page) {
  await page.evaluate(() => {
    const s = window.__shredder.stageScene;
    s.running = false;
    cancelAnimationFrame(s.animFrameId);
  });
}

/** Advances the simulation by n fixed steps. */
async function step(page, n = 30, dt = 1 / 30) {
  await page.evaluate(({ n, dt }) => {
    const s = window.__shredder.stageScene;
    for (let i = 0; i < n; i++) s.update(dt);
  }, { n, dt });
}

/**
 * Renders one frame to a JPEG.
 * spec: { pos, target, fov, space: 'world'|'guitarist'|'bassist'|'riser', bone, boneOf: 'guitarist'|'bassist'|'drummer',
 *         targetOffset, real: true (use the game camera), size }
 * With `bone`, pos is an offset from the bone in the owner's root space and the target is the bone plus targetOffset.
 */
async function render(page, file, spec) {
  const data = await page.evaluate((spec) => {
    const { stageScene: s, THREE } = window.__shredder;
    const r = s.engine.renderer;
    s.crowd.root.visible = true;
    let cam;
    if (spec.real) {
      cam = s.camera;
    } else {
      cam = new THREE.PerspectiveCamera(spec.fov || 32, r.domElement.width / r.domElement.height, spec.near || 0.02, 120);
      const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
      const roots = { guitarist: s.guitarist.root, bassist: s.bassistModel, riser: s.bandRiserGroup };
      const models = { guitarist: s.guitarist.model, bassist: s.bassistModel, drummer: s.drummerModel };
      let p, t;
      if (spec.bone) {
        const owner = spec.boneOf || 'guitarist';
        const model = models[owner];
        const root = owner === 'drummer' ? s.bandRiserGroup : roots[owner];
        root.updateMatrixWorld(true);
        let b = null;
        model.traverse((o) => { if (o.name === spec.bone) b = o; });
        const origin = root.localToWorld(new THREE.Vector3());
        const off = (a) => root.localToWorld(V(a)).sub(origin);
        t = b.getWorldPosition(new THREE.Vector3()).add(off(spec.targetOffset || [0, 0, 0]));
        p = b.getWorldPosition(new THREE.Vector3()).add(off(spec.pos));
      } else if (spec.space && spec.space !== 'world') {
        const root = roots[spec.space];
        root.updateMatrixWorld(true);
        p = root.localToWorld(V(spec.pos));
        t = root.localToWorld(V(spec.target));
      } else {
        p = V(spec.pos);
        t = V(spec.target);
      }
      cam.position.copy(p);
      cam.lookAt(t);
      cam.updateMatrixWorld(true);
    }
    r.render(s.scene, cam);
    return r.domElement.toDataURL('image/jpeg', 0.92);
  }, spec);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
}

/** Clicks a (possibly hidden) element. */
async function click(page, selector) {
  await page.evaluate((sel) => document.querySelector(sel).click(), selector);
}

async function waitAssets(page) {
  await page.waitForFunction(() => [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled), null, { timeout: 240000 });
}

async function info(page) {
  return page.evaluate(() => {
    const r = window.__shredder.stageScene.engine.renderer;
    return { programs: r.info.programs.length, geometries: r.info.memory.geometries, textures: r.info.memory.textures, calls: r.info.render.calls, tris: r.info.render.triangles };
  });
}

module.exports = { ...L, freeze, step, render, click, waitAssets, info };
