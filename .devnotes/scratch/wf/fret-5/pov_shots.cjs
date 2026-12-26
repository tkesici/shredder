// First-person acceptance pictures from the real game with real keys. usage: node pov_shots.cjs PORT outDir setName[,setName...] [quality]
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs'); const { execFileSync } = require('child_process');
const KEYS = { E: 'KeyY', Em: 'KeyU', A: 'KeyI', Am: 'KeyP', D: 'KeyR', Dm: 'KeyT', G: 'KeyJ', C: 'KeyK', F: 'KeyL', B7: 'KeyN' };
(async () => {
  const port = +process.argv[2]; const out = process.argv[3]; const sets = (process.argv[4] || 'open').split(','); const quality = process.argv[5];
  fs.mkdirSync(out, { recursive: true });
  const { browser, page, errors } = await L.open(port, quality ? { url: `http://localhost:${port}/?quality=${quality}` } : {});
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 1, venue: process.argv[6] || null });
  const key = async (k, ms = 50) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); };
  const grab = async (name) => { const data = await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => res(window.__shredder.stageScene.engine.renderer.domElement.toDataURL('image/jpeg', 0.9))))); const f = `${out}/${name}.jpg`; fs.writeFileSync(f, Buffer.from(data.split(',')[1], 'base64')); return f; };
  const gaze = (pitchDeg) => page.evaluate((p) => { const s = window.__shredder.stageScene; s.lookPitch = p === null ? s.guitarist.watchingGaze.pitch : p * Math.PI / 180; }, pitchDeg);
  const settled = () => page.waitForFunction(() => { const g = window.__shredder.stageScene.guitarist; return g.wearShare === 1 && g.jumpHeight === 0 && g.rockTilt < 0.002; }, null, { timeout: 120000 });
  const char = async (c) => { await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`).click(), c); await page.waitForTimeout(1500); };
  const sheet = (name, cols, files) => execFileSync('python3', ['/tmp/claude-0/s/767637191183/scratchpad/tools/sheet.py', `${out}/${name}.jpg`, String(cols), '640', ...files]);
  const chord = async (name, wait = 900) => { await key(KEYS[name]); await page.waitForTimeout(wait); };
  for (const set of sets) {
    const files = [];
    if (set === 'open') { for (const c of Object.keys(KEYS)) { await chord(c); files.push(await grab(`alex_strat_${c}`)); } sheet('sheet_open', 4, files); }
    if (set === 'power') { await key('KeyB'); for (const [c, n] of [['E', 'p1'], ['A', 'p3'], ['G', 'p7']]) { await chord(c); files.push(await grab(`alex_strat_${n}`)); } await key('KeyB'); sheet('sheet_power', 3, files); }
    if (set.startsWith('guitars')) { const gs = set === 'guitars1' ? ['acoustic', 'classical', '12string'] : ['bass', 'ibanez', 'sunburst']; for (const g of gs) { await L.setGuitar(page, g, 1200); for (const c of ['E', 'C', 'F']) { await chord(c); files.push(await grab(`alex_${g}_${c}`)); } } await L.setGuitar(page, 'strat', 800); sheet('sheet_' + set, 3, files); }
    if (set === 'chars') { for (const c of ['devon', 'chloe', 'maya']) { await char(c); await chord('C', 1200); files.push(await grab(`${c}_strat_C`)); } await char('alex'); sheet('sheet_chars', 3, files); }
    if (set === 'one') { const tag = (quality || 'auto') + '_' + (process.argv[6] || 'hall'); await chord('C', 1500); files.push(await grab('C_' + tag)); await chord('F', 1500); files.push(await grab('F_' + tag)); await gaze(-12); await page.waitForTimeout(700); files.push(await grab('ahead_' + tag)); await gaze(null); sheet('sheet_one_' + tag, 3, files); }
    if (set === 'views') {
      await chord('G'); await gaze(0); await page.waitForTimeout(500); files.push(await grab('level'));
      await gaze(-65); await page.waitForTimeout(500); files.push(await grab('down'));
      await gaze(null); await page.keyboard.down('KeyW'); await page.waitForTimeout(1200); files.push(await grab('walking')); await page.keyboard.up('KeyW'); await page.waitForTimeout(600);
      await key(KEYS.G); await page.waitForTimeout(40); files.push(await grab('midstrum')); await page.waitForTimeout(800);
      await key('Digit3'); await page.waitForTimeout(30); files.push(await grab('pluck3')); await page.waitForTimeout(700);
      await key('Enter'); await page.waitForTimeout(250); files.push(await grab('jump'));
      await settled(); await gaze(null);
      sheet('sheet_views', 3, files);
    }
  }
  if (sets.includes('modes')) {
    const read = () => page.evaluate(() => { const r = window.__shredder.stageScene.engine.renderer; return { geometries: r.info.memory.geometries, textures: r.info.memory.textures, programs: r.info.programs.length, mode: window.__shredder.stageScene.getCameraMode() }; });
    for (let i = 0; i < 4; i++) { await key('KeyV'); await page.waitForTimeout(700); }
    const before = await read();
    for (let i = 0; i < 20; i++) { await key('KeyV'); await page.waitForTimeout(i % 4 === 0 ? 700 : 350); if (i % 5 === 2) await key('KeyK'); }
    await page.waitForTimeout(700); const after = await read();
    console.log('modes before', JSON.stringify(before), 'after 20 switches', JSON.stringify(after), before.geometries === after.geometries && before.textures === after.textures && before.programs === after.programs ? 'UNCHANGED' : 'CHANGED');
  }
  await settled(); await page.waitForTimeout(600);
  const info = await page.evaluate(() => { const { stageScene: s, THREE: T } = window.__shredder; const g = s.guitarist; const spec = g.guitarSpec; const m = g.guitarMount; const cam = s.camera; const P = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(m.matrixWorld);
    const wx = (n) => spec.nutX - spec.scaleLength * (1 - Math.pow(2, -n / 12)); const eye = cam.getWorldPosition(new T.Vector3()); const nut = P(spec.nutX, spec.neckCenterY, spec.stringZ), f3 = P(wx(2.5), spec.neckCenterY, spec.stringZ), br = P(spec.bridgeX, spec.neckCenterY, spec.stringZ), pk = P(spec.pickupX, spec.neckCenterY, spec.stringZ); const n = new T.Vector3(0, 0, 1).transformDirection(m.matrixWorld);
    const nd = (p) => { const v = p.clone().project(cam); return [+v.x.toFixed(2), +v.y.toFixed(2)]; };
    return { fov: cam.fov, near: cam.near, pitchDeg: +(s.lookPitch * 180 / Math.PI).toFixed(1), eyeToNut: +eye.distanceTo(nut).toFixed(3), eyeToBridge: +eye.distanceTo(br).toFixed(3), eyeToF3: +eye.distanceTo(f3).toFixed(3), sightDeg: +(g.hold.fretboardSight(g.root, spec, g.watchedHolds.get(spec).wear, g.root.worldToLocal(eye.clone()), 2.5) * 180 / Math.PI).toFixed(1), gaze: [+(g.watchingGaze.pitch * 180 / Math.PI).toFixed(1), +(g.watchingGaze.turn * 180 / Math.PI).toFixed(1)], ndc: { nut: nd(nut), f3: nd(f3), pick: nd(pk), bridge: nd(br) }, mem: s.engine.renderer.info.memory, programs: s.engine.renderer.info.programs.length }; });
  console.log(JSON.stringify(info));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
