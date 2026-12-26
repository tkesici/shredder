// mat-review harness (own code; uses render-review's deterministic frame helper S2.det).
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const S = '/tmp/claude-0/s/767637191183/scratchpad';
const S2 = require(S + '/wf/render-review/s2_lib.cjs');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc', '--enable-precise-memory-info'];
const PIN = 'if (s.engine.post) s.engine.post.frame = 0; s.guitarist.mixer.setTime(1.0); if (s.bassistMixer) s.bassistMixer.setTime(1.0); ';
const BASE = { elapsed: 40, palette: 1, hype: 0.3, beat: 0, quality: 0.93 };
async function boot(url, { w = 960, h = 600 } = {}) {
  const browser = await chromium.launch({ args: GL });
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ' ' + m.text().slice(0, 300)); });
  await page.addInitScript({ path: __dirname + '/spy.js' });
  const t0 = Date.now();
  await page.goto(url);
  await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 300000 });
  const bootMs = Date.now() - t0;
  await page.waitForFunction(() => [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled), null, { timeout: 120000 });
  const idle = async () => { await page.waitForTimeout(120); await page.waitForFunction(() => !document.querySelector('.is-loading'), null, { timeout: 400000, polling: 100 }); };
  const pick = async (sel) => { await page.click(sel); await idle(); };
  const epick = async (sel) => { await page.evaluate((q) => document.querySelector(q).click(), sel); await idle(); };
  const snap = () => page.evaluate(() => { const s = window.__shredder.stageScene, r = s.engine.renderer; if (window.gc) { gc(); gc(); } return { geo: r.info.memory.geometries, tex: r.info.memory.textures, prog: r.info.programs.length, ...window.__spy.snap(), heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, glErr: r.getContext().getError() }; });
  const freeze = () => page.evaluate(() => { const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.__frozen = true; });
  const enter = async () => { await page.click('#btnEnterStage'); await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder.stageScene.previewMode === 'off', null, { timeout: 240000 }); await page.waitForTimeout(2500); };
  const det = async (file, o = {}) => { const r = await S2.det(page, file, { ...BASE, steps: 40, ...o, pre: PIN + (o.pre || '') }); return { ...r.stats, ...r.info }; };
  const lab = (l) => page.evaluate((l) => { window.__spy.label = l; }, l);
  const cam = (c) => page.evaluate((c) => document.querySelector(`[data-cam="${c}"]`).click(), c);
  /** World pos/target for a camera given in the normalised space of the guitar under `under` ('lead' or 'preview'). */
  const guitarCam = (under, pos, target, fov) => page.evaluate(({ under, pos, target, fov }) => {
    const { stageScene: s, THREE } = window.__shredder; s.scene.updateMatrixWorld(true);
    const rootObj = under === 'preview' ? s.previewCloseUpSlot : s.guitarist.root; let m = null;
    rootObj.traverse((o) => { if (!m && o.isMesh && /^GuitarDetail/.test(o.name)) { let vis = true; for (let p = o; p; p = p.parent) if (!p.visible && p !== rootObj) vis = false; if (vis) m = o; } });
    if (!m) return null;
    const V = (a) => new THREE.Vector3(a[0], a[1], a[2]).applyMatrix4(m.matrixWorld);
    return { pos: V(pos).toArray(), target: V(target).toArray(), fov, near: 0.02 };
  }, { under, pos, target, fov });
  return { browser, page, errors, bootMs, idle, pick, epick, snap, freeze, enter, det, lab, cam, guitarCam };
}
module.exports = { boot, S, S2, PIN, BASE, fs, path };
