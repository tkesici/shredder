// First person at several window sizes, real page. usage: node fp_sizes.cjs PORT outDir set(sizes|bass|both) [tag]
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs');
const fs = require('fs'); const { execFileSync } = require('child_process');
const SIZES = [[360, 740], [480, 800], [768, 1024], [960, 600], [1400, 560], [1920, 1080]];
(async () => {
  const port = +process.argv[2]; const out = process.argv[3]; const set = process.argv[4] || 'both'; const tag = process.argv[5] || 'now';
  fs.mkdirSync(out, { recursive: true });
  const { browser, page, errors } = await L.open(port, {});
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 1 });
  const frames = (n) => page.evaluate((n) => new Promise((res) => { let i = 0; const f = () => { if (++i >= n) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n);
  const settled = async () => { await page.waitForFunction(() => { const s = window.__shredder.stageScene, g = s.guitarist; return g.wearShare === 1 && g.jumpHeight === 0 && g.rockTilt < 0.002 && Math.abs(s.camera.fov - (s.povFov === undefined ? s.camera.fov : s.povFov)) < 1e-6; }, null, { timeout: 120000 }); await frames(3); await page.waitForFunction(() => { const s = window.__shredder.stageScene; if (!s.guitarist.watchingView) return true; return s.povFov === s.guitarist.watchingView(s.camera.aspect, { fov: 76, lowestEdge: -103 * Math.PI / 180 }).fov; }, null, { timeout: 120000 }); await frames(3); };
  const key = async (k, ms = 50) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); };
  const info = () => page.evaluate(() => { const { stageScene: s, THREE: T } = window.__shredder; const g = s.guitarist; const cam = s.camera; cam.updateMatrixWorld(true);
    const nd = (o) => { const v = o.getWorldPosition(new T.Vector3()).project(cam); return [v.x, v.y, v.z]; }; const la = g.hold.leftArm, ra = g.hold.rightArm; const P = {};
    la.fingers.forEach((f, i) => { P['lk' + i] = nd(f.joints[0]); P['lt' + i] = nd(f.joints[f.joints.length - 1]); }); P.lth = nd(la.thumb.joints[la.thumb.joints.length - 1]);
    ra.fingers.forEach((f, i) => { P['rk' + i] = nd(f.joints[0]); P['rt' + i] = nd(f.joints[f.joints.length - 1]); }); P.rth = nd(ra.thumb.joints[ra.thumb.joints.length - 1]); P.pick = nd(g.pickMesh);
    let m = 9, why = ''; for (const [k, v] of Object.entries(P)) { const mm = v[2] > 1 ? -9 : Math.min(1 - Math.abs(v[0]), 1 - Math.abs(v[1])); if (mm < m) { m = mm; why = k; } }
    const L = Object.entries(P).filter(([k]) => k[0] === 'l').map(([, v]) => v), R = Object.entries(P).filter(([k]) => k[0] !== 'l').map(([, v]) => v);
    const r2 = (x) => +x.toFixed(2);
    return { fov: +cam.fov.toFixed(1), pitch: +(s.lookPitch * 180 / Math.PI).toFixed(1), turn: +(s.povHeadTurn * 180 / Math.PI).toFixed(1), margin: +m.toFixed(3), why, Lx: [r2(Math.min(...L.map((v) => v[0]))), r2(Math.max(...L.map((v) => v[0])))], Ly: [r2(Math.min(...L.map((v) => v[1]))), r2(Math.max(...L.map((v) => v[1])))], Rx: [r2(Math.min(...R.map((v) => v[0]))), r2(Math.max(...R.map((v) => v[0])))], Ry: [r2(Math.min(...R.map((v) => v[1]))), r2(Math.max(...R.map((v) => v[1])))], calls: s.engine.renderer.info.render.calls, tris: s.engine.renderer.info.render.triangles }; });
  const sheet = (name, cols, w, files) => execFileSync('python3', ['/tmp/claude-0/s/767637191183/scratchpad/tools/sheet.py', `${out}/${name}.jpg`, String(cols), String(w), ...files]);
  await key('KeyL'); await settled();
  if (set === 'sizes' || set === 'both') {
    const files = [];
    for (const [w, h] of SIZES) { await page.setViewportSize({ width: w, height: h }); await frames(2); await settled(); const f = `${out}/${tag}_alex_strat_F_${w}x${h}.jpg`; await L.shot(page, f); files.push(f); console.log(tag, 'alex strat F', `${w}x${h}`, JSON.stringify(await info())); }
    await page.setViewportSize({ width: 960, height: 600 }); await frames(2); await settled();
    sheet(`${tag}_sizes`, 6, 420, files);
  }
  if (set === 'bass' || set === 'both') {
    const files = [];
    await L.setGuitar(page, 'bass', 500);
    for (const c of ['alex', 'devon', 'chloe', 'maya']) {
      if (c !== 'alex') { await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`).click(), c); await page.waitForTimeout(1500); }
      await key('KeyL'); await page.waitForTimeout(900); await settled(); const f = `${out}/${tag}_${c}_bass_F_960x600.jpg`; await L.shot(page, f); files.push(f); console.log(tag, c, 'bass F 960x600', JSON.stringify(await info()));
    }
    sheet(`${tag}_bass`, 2, 760, files);
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
