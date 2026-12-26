// node looks.cjs <port> <tag>  — stage pictures from the game's own cameras (3 venues x 4 cameras) and fixed world close-ups, canvas only.
const { chromium } = require('playwright'); const fs = require('fs');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const OUT = __dirname + '/out/looks';
(async () => {
  const [port, tag] = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error ' + m.text().slice(0, 200)); });
  await page.goto(`http://localhost:${port}/`);
  await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 400000, polling: 200 });
  await page.waitForFunction(() => performance.getEntriesByName('shredder:background-idle').length > 0 || (performance.getEntriesByName('shredder:reveal').length === 0 && [...document.querySelectorAll('[data-char],[data-venue]')].every((b) => !b.disabled)), null, { timeout: 400000, polling: 500 });
  await page.waitForTimeout(500);
  await page.evaluate(() => document.getElementById('btnEnterStage').click());
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 120000 });
  const frames = (n) => page.evaluate((n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const click = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
  const save = (name, data) => fs.writeFileSync(`${OUT}/${tag}_${name}.jpg`, Buffer.from(data.split(',')[1], 'base64'));
  const grab = () => page.evaluate(() => { const s = window.__shredder.stageScene; const r = s.engine.renderer || s.renderer; if (s.engine.render) s.engine.render(s.camera, performance.now()); else r.render(s.scene, s.camera); const info = { calls: r.info.render.calls, tris: r.info.render.triangles }; return { data: r.domElement.toDataURL('image/jpeg', 0.92), info }; });
  const closeup = (pos, target, fov) => page.evaluate(({ pos, target, fov }) => { const { stageScene: s, THREE } = window.__shredder; const r = s.engine.renderer || s.renderer; const cam = new THREE.PerspectiveCamera(fov, r.domElement.width / r.domElement.height, 0.05, 120); cam.position.set(...pos); cam.lookAt(...target); cam.updateMatrixWorld(true); if (s.engine.render) s.engine.render(cam, performance.now()); else r.render(s.scene, cam); return r.domElement.toDataURL('image/jpeg', 0.92); }, { pos, target, fov });
  const stats = {};
  const CLOSE = {
    mic: [[-0.95, 2.62, 4.15], [-1.35, 2.55, 3.5], 22], drums: [[1.5, 2.9, -1.2], [0, 2.1, -3.35], 30], lead: [[0.5, 2.75, 1.9], [0, 2.55, 0], 24],
    bassist: [[-3.9, 2.7, 0.4], [-4.6, 2.5, -1.6], 28], guitar: [[0.75, 2.45, 1.0], [0.25, 2.25, 0.1], 20], crowd: [[0.5, 2.5, 3.9], [0.5, 1.6, 7.0], 34],
    rig: [[0, 2.2, 3.5], [0, 7.5, -3], 55], house: [[0, 3.2, 3.0], [3, 3.5, 20], 50], amps: [[-2.2, 2.3, 0.6], [-3.6, 1.8, -2.6], 30],
  };
  for (const venue of ['hall', 'club', 'festival']) {
    await click(`[data-stage-venue="${venue}"]`);
    await page.waitForFunction(() => !document.querySelector('.is-loading'), null, { timeout: 180000, polling: 100 });
    for (const cam of [0, 1, 2, 3]) {
      await click(`[data-cam="${cam}"]`); await frames(4);
      const g = await grab(); save(`${venue}_cam${cam}`, g.data); stats[`${venue}_cam${cam}`] = g.info;
    }
    await click('[data-cam="0"]'); await frames(3);
    for (const [name, [pos, target, fov]] of Object.entries(CLOSE)) {
      if (venue !== 'hall' && !['mic', 'drums', 'crowd', 'house', 'rig'].includes(name)) continue;
      save(`${venue}_cu_${name}`, await closeup(pos, target, fov));
    }
  }
  fs.writeFileSync(`${OUT}/${tag}_stats.json`, JSON.stringify({ stats, errors }));
  console.log(tag, JSON.stringify(stats), 'errors', JSON.stringify(errors.slice(0, 5)));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
