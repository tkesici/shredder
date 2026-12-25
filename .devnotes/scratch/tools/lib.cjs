// Shared Playwright helpers for Shredder visual/numeric checks (software GL).
// const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const { chromium } = require('playwright');
const fs = require('fs');
const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];

/** Opens the game on a dev-server port and waits for the launch screen. Returns { browser, page, errors, bootMs }. */
async function open(port, opts = {}) {
  const browser = await chromium.launch({ args: GL_ARGS });
  const page = await browser.newPage({ viewport: { width: opts.width || 960, height: opts.height || 600 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error ' + m.text().slice(0, 300)); });
  if (opts.init) await page.addInitScript(opts.init);
  const t0 = Date.now();
  await page.goto(opts.url || `http://localhost:${port}/`);
  await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 300000 });
  return { browser, page, errors, bootMs: Date.now() - t0 };
}

/** Picks character / venue on the launch screen, enters the stage, then picks guitar and camera (0 TPS, 1 POV, 2 Front, 3 Arena). */
async function enterStage(page, { char = 'alex', guitar = 'strat', venue = null, cam = 0, settleMs = 1200 } = {}) {
  await page.waitForFunction(() => [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled), null, { timeout: 120000 });
  if (venue) await page.click(`[data-venue="${venue}"]`);
  await page.click(`[data-char="${char}"]`);
  await page.waitForTimeout(300);
  await page.click('#btnEnterStage');
  await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), guitar);
  await page.evaluate((c) => document.querySelector(`[data-cam="${c}"]`).click(), cam);
  await page.waitForTimeout(settleMs);
}

async function setCam(page, cam, settleMs = 800) {
  await page.evaluate((c) => document.querySelector(`[data-cam="${c}"]`).click(), cam);
  await page.waitForTimeout(settleMs);
}
async function setGuitar(page, guitar, settleMs = 800) {
  await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), guitar);
  await page.waitForTimeout(settleMs);
}

/** Screenshot of the page as the player sees it (HUD included). */
async function shot(page, file) {
  fs.mkdirSync(require('path').dirname(file), { recursive: true });
  await page.screenshot({ path: file, type: 'jpeg', quality: 88, timeout: 120000 });
}

/**
 * Renders the stage scene from a free camera straight to a JPEG (no HUD). `pos`/`target` are world
 * coordinates, or pass `relativeTo: 'guitarist'` to give them in the lead guitarist's local space
 * (metres; +X player's left, +Y up, +Z the way the player faces), or `bone: 'LeftHand'` to orbit a bone:
 * then `pos` is an offset from the bone in guitarist space and the target is the bone.
 */
async function renderFrom(page, file, { pos, target = [0, 1, 0], fov = 32, relativeTo = 'guitarist', bone = null } = {}) {
  const data = await page.evaluate(({ pos, target, fov, relativeTo, bone }) => {
    const { stageScene: s, THREE } = window.__shredder;
    const r = s.engine.renderer;
    const root = s.guitarist.root;
    const cam = new THREE.PerspectiveCamera(fov, r.domElement.width / r.domElement.height, 0.02, 80);
    const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
    let p, t;
    if (bone) {
      let b = null; s.guitarist.model.traverse((o) => { if (o.name === bone) b = o; });
      t = b.getWorldPosition(new THREE.Vector3());
      const off = root.localToWorld(V(pos)).sub(root.localToWorld(new THREE.Vector3()));
      p = t.clone().add(off);
    } else if (relativeTo === 'guitarist') { p = root.localToWorld(V(pos)); t = root.localToWorld(V(target)); }
    else { p = V(pos); t = V(target); }
    cam.position.copy(p); cam.lookAt(t); cam.updateMatrixWorld(true);
    // The HDR pipeline (trunk) draws nothing lit straight to the canvas: go through the engine so haze, bloom and
    // tone mapping are in the picture and no canvas-only shader variants get compiled. The baseline has no such pass.
    if (typeof s.engine.setQualityTier === 'function') s.engine.render(cam, performance.now());
    else r.render(s.scene, cam);
    return r.domElement.toDataURL('image/jpeg', 0.9);
  }, { pos, target, fov, relativeTo, bone });
  fs.mkdirSync(require('path').dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
}

module.exports = { open, enterStage, setCam, setGuitar, shot, renderFrom, GL_ARGS };
