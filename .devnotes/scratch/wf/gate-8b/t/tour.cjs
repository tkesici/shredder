// tour.cjs <port> <label> — gate-5b: launch rounds (memory), deterministic stage pictures (3 tiers x 3 venues x 4 cams + close-ups), stage rounds, camera switches.
const { chromium } = require('playwright'); const fs = require('fs');
const S2 = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/s2_lib.cjs');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc', '--enable-precise-memory-info'];
const [port, label] = [process.argv[2], process.argv[3]]; const OUT = `/tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/out/tour_${label}`; fs.mkdirSync(OUT, { recursive: true });
const SPY = () => {
  const P = WebGL2RenderingContext.prototype; const s = (window.__spy = { n: { createProgram: 0, linkProgram: 0, compileShader: 0 }, live: { tex: 0, buf: 0, vao: 0, fb: 0, rb: 0, prog: 0, shader: 0 }, log: [], label: '' });
  for (const k of Object.keys(s.n)) { const o = P[k]; P[k] = function (...a) { s.n[k]++; if (s.rec) s.log.push([s.label, k, !!document.querySelector('.is-loading')]); return o.apply(this, a); }; }
  for (const [c, d, k] of [['createTexture', 'deleteTexture', 'tex'], ['createBuffer', 'deleteBuffer', 'buf'], ['createVertexArray', 'deleteVertexArray', 'vao'], ['createFramebuffer', 'deleteFramebuffer', 'fb'], ['createRenderbuffer', 'deleteRenderbuffer', 'rb'], ['createProgram', 'deleteProgram', 'prog'], ['createShader', 'deleteShader', 'shader']]) {
    const oc = P[c], od = P[d]; P[c] = function (...a) { s.live[k]++; return oc.apply(this, a); }; P[d] = function (o) { if (o) s.live[k]--; return od.call(this, o); };
  }
};
const log = { label, port, snaps: {}, waits: [], pics: {}, errors: [] };
const save = () => fs.writeFileSync(`${OUT}/log.json`, JSON.stringify(log, null, 1));
(async () => {
  const browser = await chromium.launch({ args: GL });
  const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => log.errors.push('PAGEERROR ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') log.errors.push('console.error ' + m.text().slice(0, 300)); });
  await page.addInitScript(SPY);
  const t0 = Date.now();
  await page.goto(`http://localhost:${port}/`);
  await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 300000 });
  log.bootMs = Date.now() - t0;
  const idle = async () => { await page.waitForTimeout(120); await page.waitForFunction(() => !document.querySelector('.is-loading'), null, { timeout: 400000, polling: 100 }); };
  const snap = async (name) => { log.snaps[name] = await page.evaluate(() => { const s = window.__shredder.stageScene, r = s.engine.renderer; if (window.gc) { gc(); gc(); } return { geo: r.info.memory.geometries, tex: r.info.memory.textures, prog: r.info.programs.length, live: { ...window.__spy.live }, n: { ...window.__spy.n }, heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, glErr: r.getContext().getError() }; }); console.log(name, JSON.stringify(log.snaps[name])); save(); };
  const pick = async (sel) => { const a = Date.now(); await page.click(sel); await idle(); const ms = Date.now() - a; if (ms > 1500) log.waits.push([sel, ms]); };
  await page.waitForFunction(() => [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled), null, { timeout: 120000 });
  await snap('launch0');
  const GUITARS = ['sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass', 'strat']; const CHARS = ['devon', 'chloe', 'maya', 'alex']; const VENUES = ['club', 'festival', 'hall'];
  for (let round = 1; round <= 3; round++) {
    for (const g of GUITARS) await pick(`[data-guitar="${g}"]`);
    for (const c of CHARS) await pick(`[data-char="${c}"]`);
    for (const v of VENUES) await pick(`[data-venue="${v}"]`);
    await page.waitForTimeout(1500);
    await snap('launch' + round);
  }
  console.log('waits', JSON.stringify(log.waits));
  await page.screenshot({ path: `${OUT}/launch.jpg`, type: 'jpeg', quality: 88, timeout: 120000 });
  // --- enter
  await page.evaluate(() => { window.__spy.label = 'enter'; });
  const e0 = Date.now(); await page.click('#btnEnterStage');
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder.stageScene.previewMode === 'off', null, { timeout: 240000 });
  log.enterMs = Date.now() - e0; await page.waitForTimeout(2500);
  await page.evaluate(() => { window.__spy.rec = true; window.__spy.label = 'stage'; });
  await snap('stage0');
  await page.evaluate(() => { const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.__frozen = true; });
  const PIN = 'if (s.engine.post) s.engine.post.frame = 0; s.guitarist.mixer.setTime(1.0); if (s.bassistMixer) s.bassistMixer.setTime(1.0); ';
  const BASE = { elapsed: 40, palette: 1, hype: 0.3, beat: 0, quality: 0.92 };
  const lab = (l) => page.evaluate((l) => { window.__spy.label = l; }, l);
  const cam = (c) => page.evaluate((c) => document.querySelector(`[data-cam="${c}"]`).click(), c);
  const det = async (name, o = {}) => { const r = await S2.det(page, `${OUT}/${name}.jpg`, { ...BASE, steps: 40, ...o, pre: PIN + (o.pre || '') }); log.pics[name] = { ...r.stats, ...r.info }; };
  await S2.det(page, null, { ...BASE, steps: 30, pre: PIN + "s.triggerGuitarHit('down', [0, 1, 0, 2, 3, -1]); ", stats: false, noImage: true });
  for (const tier of ['full', 'reduced', 'minimal']) {
    await lab('tier ' + tier);
    log['tier_' + tier] = await page.evaluate((t) => { const s = window.__shredder.stageScene; s.engine.setQualityTier(t); s.update(0.03); return s.engine.qualityTier; }, tier);
    for (const v of ['hall', 'club', 'festival']) {
      await lab(`${tier} venue ${v}`);
      await page.evaluate((v) => document.querySelector(`[data-stage-venue="${v}"]`).click(), v); await idle();
      for (const c of [0, 1, 2, 3]) { await lab(`${tier} ${v} cam ${c}`); await cam(c); await det(`${tier}_${v}_${c}`); }
    }
    save();
  }
  await snap('afterLooks');
  // --- close-ups, hall, full tier, third person
  await lab('closeups');
  await page.evaluate(() => { const s = window.__shredder.stageScene; s.engine.setQualityTier('full'); s.update(0.03); document.querySelector('[data-stage-venue="hall"]').click(); document.querySelector('[data-cam="0"]').click(); });
  await idle();
  const people = await page.evaluate(() => { const { stageScene: s, THREE } = window.__shredder; const out = []; s.scene.updateMatrixWorld(true); s.scene.traverse((o) => { if (o.isBone && /Head$/.test(o.name) && !/Top/.test(o.name)) { let inLead = false; for (let p = o; p; p = p.parent) if (p === s.guitarist.root) inLead = true; if (!inLead) { const v = o.getWorldPosition(new THREE.Vector3()); out.push(v.toArray().map((x) => +x.toFixed(2))); } } }); return out; });
  log.people = people;
  const rel = (pos, target, fov) => ({ pos, target, fov, rel: true, near: 0.05 });
  await det('cu_lead_front', { cam: rel([0.0, 1.25, 1.7], [0, 1.15, 0], 34) });
  await det('cu_lead_face', { cam: rel([0.15, 1.68, 0.75], [0, 1.6, 0], 26) });
  await det('cu_neck', { cam: rel([0.62, 1.52, 0.72], [0.42, 1.22, 0.17], 24) });
  await det('cu_body', { cam: rel([-0.25, 1.25, 0.8], [-0.1, 1.0, 0.15], 30) });
  let i = 0; for (const h of people.slice(0, 3)) { await det(`cu_band_${i}`, { cam: { pos: [h[0] + 0.25, h[1] - 0.15, h[2] + 1.7], target: [h[0], h[1] - 0.45, h[2]], fov: 36, near: 0.05 } }); await det(`cu_bandface_${i}`, { cam: { pos: [h[0] + 0.1, h[1] + 0.03, h[2] + 0.6], target: [h[0], h[1], h[2]], fov: 28, near: 0.05 } }); i++; }
  await det('cu_floor', { cam: { pos: [2.6, 3.1, 2.4], target: [0, 1.25, -1.2], fov: 45 } });
  await det('cu_backwall', { cam: { pos: [0, 2.4, 2.5], target: [0, 3.2, -6], fov: 50 } });
  await det('cu_crowd', { cam: { pos: [0, 2.7, 4.6], target: [0, 1.0, 9.5], fov: 40 } });
  await det('cu_crowd_near', { cam: { pos: [1.5, 1.9, 5.2], target: [0.5, 1.2, 8], fov: 30 } });
  await det('cu_amps', { cam: { pos: [0, 2.2, 1.0], target: [0, 1.9, -3], fov: 60 } });
  for (const v of ['club', 'festival']) { await page.evaluate((v) => document.querySelector(`[data-stage-venue="${v}"]`).click(), v); await idle(); await det(`cu_floor_${v}`, { cam: { pos: [2.6, 3.1, 2.4], target: [0, 1.25, -1.2], fov: 45 } }); await det(`cu_backwall_${v}`, { cam: { pos: [0, 2.4, 2.5], target: [0, 3.2, -6], fov: 50 } }); await det(`cu_crowd_${v}`, { cam: { pos: [0, 2.7, 4.6], target: [0, 1.0, 9.5], fov: 40 } }); }
  await page.evaluate(() => document.querySelector('[data-stage-venue="hall"]').click()); await idle();
  // noise reference: the first four pictures again
  for (const c of [0, 1, 2, 3]) { await cam(c); await det(`again_full_hall_${c}`); }
  await snap('afterCloseups');
  log.glLogAfterStage = await page.evaluate(() => { const m = {}; for (const [l, k, busy] of window.__spy.log) { const key = `${l} | ${k} | busy=${busy}`; m[key] = (m[key] || 0) + 1; } return m; });
  save();
  // --- stage rounds
  const step = () => page.evaluate(() => { const s = window.__shredder.stageScene; s.update(1 / 30); s.cullCrowd(); s.engine.render(s.camera, performance.now()); });
  await cam(0);
  for (let round = 1; round <= 3; round++) {
    await lab('stage round ' + round);
    for (const g of GUITARS) { await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), g); await idle(); await step(); }
    for (const v of VENUES) { await page.evaluate((v) => document.querySelector(`[data-stage-venue="${v}"]`).click(), v); await idle(); await step(); }
    await snap('stageRound' + round);
  }
  await lab('cams');
  for (let k = 0; k < 20; k++) { await cam((k + 1) % 4); await step(); await step(); }
  await snap('after20cams');
  log.glLogAfterStage2 = await page.evaluate(() => { const m = {}; for (const [l, k, busy] of window.__spy.log) { const key = `${l} | ${k} | busy=${busy}`; m[key] = (m[key] || 0) + 1; } return m; });
  save(); console.log('gl after stage', JSON.stringify(log.glLogAfterStage2)); console.log('errors', JSON.stringify(log.errors.slice(0, 8)), 'boot', log.bootMs, 'enter', log.enterMs);
  await browser.close();
})().catch((e) => { console.error('FAILED', e); save(); process.exit(1); });
