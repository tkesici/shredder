// A, B7, E, Em, Am square on (third person) and from the eyes (first person), real page. usage: node chords_views.cjs PORT outDir tag chars [guitar]
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs');
const fs = require('fs'); const { execFileSync } = require('child_process');
const KEYS = { A: 'KeyI', B7: 'KeyN', E: 'KeyY', Em: 'KeyU', Am: 'KeyP' };
(async () => {
  const port = +process.argv[2]; const out = process.argv[3]; const tag = process.argv[4]; const chars = (process.argv[5] || 'alex,devon,chloe,maya').split(','); const guitar = process.argv[6] || 'strat';
  fs.mkdirSync(out, { recursive: true });
  const { browser, page, errors } = await L.open(port, { width: 720, height: 480 });
  await L.enterStage(page, { char: chars[0], guitar, cam: 0 });
  const frames = (n) => page.evaluate((n) => new Promise((res) => { let i = 0; const f = () => { if (++i >= n) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n);
  const key = async (k, ms = 50) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); };
  const settled = async () => { await page.waitForFunction(() => { const g = window.__shredder.stageScene.guitarist; return (g.wearShare === 1 || g.wearShare === 0) && g.jumpHeight === 0 && g.rockTilt < 0.002; }, null, { timeout: 120000 }); await frames(4); };
  // mode 'square': camera on the fretboard's normal over fret 2.5, bass side up. mode 'eye': at the player's eye, zoomed on the same point.
  const grab = async (file, mode) => { const data = await page.evaluate((mode) => { const { stageScene: s, THREE: T } = window.__shredder; const g = s.guitarist; const sp = g.guitarSpec; const m = g.guitarMount; m.updateWorldMatrix(true, false);
    const x = sp.nutX - sp.scaleLength * (1 - Math.pow(2, -1.6 / 12)); const P = (a, b, c) => new T.Vector3(a, b, c).applyMatrix4(m.matrixWorld); const r = s.engine.renderer;
    const target = P(x, sp.neckCenterY, sp.stringZNut); const cam = new T.PerspectiveCamera(mode === 'square' ? 26 : 17, r.domElement.width / r.domElement.height, 0.02, 80);
    if (mode === 'square') { const sc = new T.Vector3().setFromMatrixScale(m.matrixWorld).x; cam.position.copy(P(x, sp.neckCenterY, sp.stringZNut + 0.26 / sc)); cam.up.copy(new T.Vector3(0, 1, 0).transformDirection(m.matrixWorld)); }
    else cam.position.copy(s.camera.getWorldPosition(new T.Vector3()));
    cam.lookAt(target); cam.updateMatrixWorld(true); s.engine.render(cam, performance.now()); return r.domElement.toDataURL('image/jpeg', 0.9); }, mode); fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64')); return file; };
  const sq = [], ey = [];
  for (const [i, c] of chars.entries()) {
    if (i > 0) { await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`).click(), c); await page.waitForTimeout(1500); }
    await L.setCam(page, 0, 500);
    for (const ch of Object.keys(KEYS)) { await key(KEYS[ch]); await page.waitForTimeout(700); await settled(); sq.push(await grab(`${out}/${tag}_${c}_${ch}_square.jpg`, 'square')); }
    await L.setCam(page, 1, 500);
    for (const ch of Object.keys(KEYS)) { await key(KEYS[ch]); await page.waitForTimeout(700); await settled(); ey.push(await grab(`${out}/${tag}_${c}_${ch}_eye.jpg`, 'eye')); }
  }
  const sheet = (name, files) => execFileSync('python3', ['/tmp/claude-0/s/767637191183/scratchpad/tools/sheet.py', `${out}/${name}.jpg`, '5', '400', ...files]);
  sheet(`${tag}_square`, sq); sheet(`${tag}_eye`, ey);
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
