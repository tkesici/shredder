// Reviewer helpers (own code; only L.open/enterStage reused from the shared tools lib).
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs');
const path = require('path');

/** Init script: counts GL object lifetimes and logs shader work per phase. */
const GL_SPY = `(() => {
  const P = WebGL2RenderingContext.prototype;
  const log = (window.__gl = { phase: 'boot', events: [], live: { tex: 0, rb: 0, fb: 0, buf: 0, prog: 0, shader: 0, vao: 0 }, counts: {} });
  const bump = (k) => { const key = k + '@' + log.phase; log.counts[key] = (log.counts[key] || 0) + 1; };
  const srcOf = new WeakMap(); const shadersOf = new WeakMap();
  const oSS = P.shaderSource; P.shaderSource = function (sh, src) { srcOf.set(sh, src); return oSS.call(this, sh, src); };
  const oAS = P.attachShader; P.attachShader = function (p, sh) { const l = shadersOf.get(p) || []; l.push(sh); shadersOf.set(p, l); return oAS.call(this, p, sh); };
  const sig = (p) => { const l = shadersOf.get(p) || []; let out = ''; for (const sh of l) { const s = srcOf.get(sh) || ''; const m = s.match(/#define SHADER_TYPE (\\S+)/); const n = s.match(/#define SHADER_NAME (\\S*)/); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; out += (m ? m[1] : '?') + '/' + (n ? n[1] : '') + '#' + (h >>> 0).toString(16) + ' '; } return out.trim(); };
  for (const n of ['createProgram', 'linkProgram', 'compileShader', 'renderbufferStorageMultisample', 'renderbufferStorage', 'texStorage2D', 'texImage2D', 'texSubImage2D', 'bufferData', 'blitFramebuffer', 'drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'clear']) {
    const orig = P[n];
    P[n] = function (...a) { bump(n); if (n === 'linkProgram' && log.phase !== 'boot') log.events.push({ n, phase: log.phase, t: Math.round(performance.now()), sig: sig(a[0]) }); return orig.apply(this, a); };
  }
  const live = [['createTexture', 'deleteTexture', 'tex'], ['createRenderbuffer', 'deleteRenderbuffer', 'rb'], ['createFramebuffer', 'deleteFramebuffer', 'fb'], ['createBuffer', 'deleteBuffer', 'buf'], ['createProgram', 'deleteProgram', 'prog'], ['createShader', 'deleteShader', 'shader'], ['createVertexArray', 'deleteVertexArray', 'vao']];
  for (const [c, d, k] of live) { const oc = P[c], od = P[d]; P[c] = function (...a) { log.live[k]++; return oc.apply(this, a); }; P[d] = function (o) { if (o) log.live[k]--; return od.call(this, o); }; }
  window.__longTasks = [];
  try { new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__longTasks.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] }); } catch (e) {}
})();`;

async function open(port, opts = {}) {
  const url = `http://localhost:${port}/${opts.query ? '?' + opts.query : ''}`;
  const init = (opts.spy === false ? '' : GL_SPY) + (opts.init || '');
  const r = await L.open(port, { url, init, width: opts.width, height: opts.height });
  r.page.on('console', (m) => { if (m.type() === 'warning' && /WebGL|GL_|INVALID|three/i.test(m.text())) r.errors.push('console.warn ' + m.text().slice(0, 300)); });
  return r;
}

/** Stops the game's own rAF loop so frames can be stepped by hand (deterministic pictures and timings). */
async function freeze(page) {
  await page.evaluate(() => { const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.__frozen = true; });
}

/** Advances the game `steps` fixed steps, then renders one frame; returns the canvas as JPEG when `file` is given. */
async function stepRender(page, file, { steps = 0, dt = 1 / 30, quality = 0.92, renders = 1 } = {}) {
  const data = await page.evaluate(({ steps, dt, quality, renders, wantFile }) => {
    const s = window.__shredder.stageScene;
    for (let i = 0; i < steps; i++) s.update(dt);
    for (let i = 0; i < renders; i++) { if (i > 0) s.update(0); s.cullCrowd(); s.engine.render(s.camera, performance.now()); }
    return wantFile ? s.engine.renderer.domElement.toDataURL('image/jpeg', quality) : null;
  }, { steps, dt, quality, renders, wantFile: !!file });
  if (file) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64')); }
}

/** Free camera through the engine (world coordinates unless rel: true = lead guitarist space). PNG when file ends in .png */
async function freeShot(page, file, { pos, target, fov = 35, rel = false, near = 0.05, far = 120 }) {
  const data = await page.evaluate(({ pos, target, fov, rel, near, far, png }) => {
    const { stageScene: s, THREE } = window.__shredder;
    const r = s.engine.renderer;
    const cam = new THREE.PerspectiveCamera(fov, r.domElement.width / r.domElement.height, near, far);
    const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
    const root = s.guitarist.root;
    const p = rel ? root.localToWorld(V(pos)) : V(pos);
    const t = rel ? root.localToWorld(V(target)) : V(target);
    cam.position.copy(p); cam.lookAt(t); cam.updateMatrixWorld(true);
    if (typeof s.engine.setFilmLook === 'function') s.engine.render(cam, performance.now());
    else r.render(s.scene, cam);
    return png ? r.domElement.toDataURL('image/png') : r.domElement.toDataURL('image/jpeg', 0.92);
  }, { pos, target, fov, rel, near, far, png: file.endsWith('.png') });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
}

async function setVenue(page, venue) {
  await page.evaluate((v) => document.querySelector(`[data-stage-venue="${v}"]`).click(), venue);
  await page.waitForFunction((v) => window.__shredder.stageScene.activeVenueId === v, venue, { timeout: 120000 });
}
async function clickCam(page, cam) { await page.evaluate((c) => document.querySelector(`[data-cam="${c}"]`).click(), cam); }

const glState = (page) => page.evaluate(() => { const r = window.__shredder.stageScene.engine.renderer; return { live: { ...window.__gl.live }, counts: { ...window.__gl.counts }, events: window.__gl.events.slice(), programs: r.info.programs.length, mem: { ...r.info.memory } }; });
const setPhase = (page, phase) => page.evaluate((p) => { window.__gl.phase = p; }, phase);

module.exports = { L, open, freeze, stepRender, freeShot, setVenue, clickCam, glState, setPhase, GL_SPY };
