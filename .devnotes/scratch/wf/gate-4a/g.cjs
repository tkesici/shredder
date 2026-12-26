// Gate 4a helpers: real-input driving, per-frame recorder, in-frame canvas captures.
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/gate-4a/out';
const INIT = () => {
  const R = (window.__rec = { frames: [], caps: [], cap: 0, n: 0, lastFrame: -1, tag: '', on: true, gl: { link: 0, compile: 0 } });
  for (const P of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!P) continue;
    const l = P.prototype.linkProgram; P.prototype.linkProgram = function (...a) { R.gl.link++; return l.apply(this, a); };
    const c = P.prototype.compileShader; P.prototype.compileShader = function (...a) { R.gl.compile++; return c.apply(this, a); };
  }
  const orig = window.requestAnimationFrame.bind(window);
  let last = 0; let tip = null; let tmp = null;
  window.requestAnimationFrame = (cb) => orig(function tick(t) {
    if (window.__pause) { orig(tick); return; }
    const t0 = performance.now(); cb(t); const t1 = performance.now();
    const S = window.__shredder;
    if (!S || !S.stageScene || !R.on) return;
    const s = S.stageScene, g = s.guitarist, c = s.camera, r = s.engine.renderer;
    const fr = r.info.render.frame;
    if (fr === R.lastFrame) return;
    R.lastFrame = fr; R.n++;
    let pk = null;
    try {
      if (g.pickMesh && g.guitarMount) {
        if (!tip) { tip = new S.THREE.Vector3(); tmp = new S.THREE.Vector3(); }
        tip.set(0, -0.0135, 0); g.pickMesh.updateWorldMatrix(true, false); g.pickMesh.localToWorld(tip); g.guitarMount.updateWorldMatrix(true, false); g.guitarMount.worldToLocal(tip);
        pk = [tip.x, tip.y, tip.z];
      }
    } catch (e) {}
    const ctl = S.controller;
    R.frames.push({ n: R.n, t: t0, cb: t1 - t0, iv: t0 - last, mode: s.cameraMode, p: [c.position.x, c.position.y, c.position.z], q: [c.quaternion.x, c.quaternion.y, c.quaternion.z, c.quaternion.w], fov: c.fov, near: c.near,
      wear: g.wearShare, jump: g.jumpHeight, pitch: s.lookPitch, yaw: s.lookYaw, pyaw: s.playerYaw, px: s.playerX, pz: s.playerZ, across: g.pickStroke ? g.pickStroke.across : null, lift: g.pickStroke ? g.pickStroke.lift : null, pk,
      calls: r.info.render.calls, tris: r.info.render.triangles, progs: r.info.programs ? r.info.programs.length : -1, link: R.gl.link, compile: R.gl.compile, tag: R.tag,
      chord: ctl && ctl.activeChord ? ctl.activeChord.name : null, held: g.heldShape ? g.heldShape.join(',') : null, fing: g.holdState && g.holdState.fingering ? 1 : 0 });
    if (R.frames.length > 6000) R.frames.shift();
    last = t0;
    if (R.armMode && R.prevMode !== undefined && s.cameraMode !== R.prevMode) { R.cap = R.armMode; R.armMode = 0; }
    R.prevMode = s.cameraMode;
    if (R.cap > 0) { R.cap--; R.caps.push({ n: R.n, tag: R.tag, url: r.domElement.toDataURL('image/jpeg', 0.82) }); }
  });
};
async function open(port, opts = {}) {
  const browser = opts.browser || await chromium.launch({ args: GL_ARGS });
  const page = await browser.newPage({ viewport: { width: opts.width || 960, height: opts.height || 600 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push('console.' + m.type() + ' ' + m.text().slice(0, 300)); });
  await page.addInitScript(INIT);
  const t0 = Date.now();
  await page.goto(`http://localhost:${port}/${opts.query || ''}`);
  await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 300000 });
  await page.waitForFunction(() => [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled), null, { timeout: 120000 });
  return { browser, page, errors, bootMs: Date.now() - t0 };
}
const n = (page) => page.evaluate(() => window.__rec.n);
async function step(page, k) { const a = await n(page); await page.waitForFunction((x) => window.__rec.n >= x, a + k, { polling: 30, timeout: 180000 }); }
/** Waits for the stance blend and any jump to end (game time, not wall time). */
async function settled(page, extra = 2) {
  await page.waitForFunction(() => { const s = window.__shredder.stageScene, g = s.guitarist; const want = s.cameraMode === 1 && s.previewMode === 'off' ? 1 : 0; return (g.wearShare === undefined || g.wearShare === want) && !(g.jumpHeight > 0); }, null, { polling: 30, timeout: 180000 });
  await step(page, extra);
}
/** Captures the next k rendered frames straight from the canvas (same task as the render). Returns file paths. */
async function cap(page, k, tag, dir) {
  await page.evaluate(({ k, tag }) => { window.__rec.tag = tag; window.__rec.cap = k; }, { k, tag });
  return collect(page, dir);
}
async function arm(page, k, tag) { await page.evaluate(({ k, tag }) => { window.__rec.tag = tag; window.__rec.cap = k; }, { k, tag }); }
/** Captures the first k frames rendered after the camera mode next changes. */
async function armOnSwitch(page, k, tag) { await page.evaluate(({ k, tag }) => { window.__rec.tag = tag; window.__rec.armMode = k; }, { k, tag }); }
async function collect(page, dir) {
  await page.waitForFunction(() => window.__rec.cap === 0 && !window.__rec.armMode, null, { polling: 30, timeout: 180000 });
  const caps = await page.evaluate(() => { const c = window.__rec.caps; window.__rec.caps = []; return c; });
  const files = []; const seen = {};
  for (const c of caps) { seen[c.tag] = (seen[c.tag] || 0) + 1; const f = path.join(OUT, dir, `${c.tag}_${seen[c.tag]}.jpg`); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(c.url.split(',')[1], 'base64')); files.push(f); }
  return files;
}
async function shot(page, dir, name) { const f = path.join(OUT, dir, name + '.jpg'); fs.mkdirSync(path.dirname(f), { recursive: true }); await page.screenshot({ path: f, type: 'jpeg', quality: 85, timeout: 120000 }); return f; }
const frames = (page, from) => page.evaluate((from) => window.__rec.frames.filter((f) => f.n > from), from);
/** Mouse look by real mouse input: relative moves under pointer lock, otherwise drags on the canvas. */
async function look(page, dx, dy) {
  const locked = await page.evaluate(() => !!document.pointerLockElement);
  if (locked) {
    // Synthetic CDP moves carry no usable movementX under pointer lock in headless Chromium: hand the page the pointermove a locked mouse sends.
    let rx = dx, ry = dy;
    while (Math.abs(rx) > 0.5 || Math.abs(ry) > 0.5) { const sx = Math.max(-60, Math.min(60, rx)), sy = Math.max(-60, Math.min(60, ry)); await page.evaluate(({ sx, sy }) => window.dispatchEvent(new PointerEvent('pointermove', { movementX: sx, movementY: sy, bubbles: true })), { sx, sy }); rx -= sx; ry -= sy; }
    return;
  }
  let rx = dx, ry = dy;
  while (Math.abs(rx) > 0.5 || Math.abs(ry) > 0.5) {
    const sx = Math.max(-300, Math.min(300, rx)), sy = Math.max(-200, Math.min(200, ry));
    const vp = page.viewportSize(); const cx = vp.width / 2, cy = vp.height * 0.42;
    await page.mouse.move(cx - sx / 2, cy - sy / 2);
    await page.mouse.down();
    await page.mouse.move(cx + sx / 2, cy + sy / 2, { steps: 3 });
    await page.mouse.up();
    rx -= sx; ry -= sy;
  }
}
const st = (page) => page.evaluate(() => { const s = window.__shredder.stageScene, g = s.guitarist; return { mode: s.cameraMode, pitch: +(s.lookPitch * 57.2958).toFixed(1), yaw: +(s.lookYaw * 57.2958).toFixed(1), pyaw: +(s.playerYaw * 57.2958).toFixed(1), wear: g.wearShare, fov: s.camera.fov, near: s.camera.near, locked: !!document.pointerLockElement, n: window.__rec.n, gl: { ...window.__rec.gl }, progs: s.engine.renderer.info.programs.length, tier: s.engine.qualityTier ?? s.engine.tier ?? null, px: s.playerX, pz: s.playerZ }; });
async function enter(page, { char = null, venue = null, headwear = null, shades = false } = {}) {
  if (venue) await page.click(`[data-venue="${venue}"]`);
  if (char) await page.click(`[data-char="${char}"]`);
  if (headwear) await page.click(`[data-headwear="${headwear}"]`);
  if (shades) await page.click('#btnToggleShades');
  await page.waitForTimeout(300);
  await page.click('#btnEnterStage');
  await page.waitForFunction(() => window.__shredder.stageScene.previewMode === 'off', null, { timeout: 60000 });
  await step(page, 3);
}
/** Where the hands and the pick are in the picture (NDC: inside is -1..1), and what the fretting hand holds. */
const hands = (page) => page.evaluate(() => { const S = window.__shredder, s = S.stageScene, g = s.guitarist, c = s.camera; const out = {}; c.updateMatrixWorld(true);
  const v = new S.THREE.Vector3(); g.model.traverse((o) => { for (const k of ['LeftHand', 'RightHand', 'LeftHandMiddle3', 'RightHandIndex3', 'LeftForeArm', 'RightForeArm']) if (o.isBone && o.name.endsWith(k) && !out[k]) { o.getWorldPosition(v); v.project(c); out[k] = [+v.x.toFixed(2), +v.y.toFixed(2)]; } });
  g.pickMesh.getWorldPosition(v); v.project(c); out.pick = [+v.x.toFixed(2), +v.y.toFixed(2)];
  out.held = g.heldShape ? g.heldShape.join(',') : null; out.fing = g.holdState.fingering ? 1 : 0; out.pitch = +(s.lookPitch * 57.2958).toFixed(1); out.rig = document.getElementById('hudRigSub').textContent; return out; });
const log = (...a) => console.log(...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
module.exports = { armOnSwitch, hands, open, n, step, settled, cap, arm, collect, shot, frames, look, st, enter, log, OUT, GL_ARGS, chromium };
