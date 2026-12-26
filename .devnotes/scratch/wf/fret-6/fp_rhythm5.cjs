// Rhythm mode in first person, real page: where the panel is against the hands. usage: node fp_rhythm.cjs PORT outDir tag
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs');
const fs = require('fs'); const { execFileSync } = require('child_process');
(async () => {
  const port = +process.argv[2]; const out = process.argv[3]; const tag = process.argv[4] || 'now';
  fs.mkdirSync(out, { recursive: true });
  const { browser, page, errors } = await L.open(port, {});
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 1 });
  const frames = (n) => page.evaluate((n) => new Promise((res) => { let i = 0; const f = () => { if (++i >= n) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n);
  const settled = async () => { await page.waitForFunction(() => { const g = window.__shredder.stageScene.guitarist; return g.wearShare === 1 && g.jumpHeight === 0 && g.rockTilt < 0.002; }, null, { timeout: 120000 }); await frames(3); };
  const key = async (k, ms = 50) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); };
  // Rectangles of the panel's parts and of both hands (bones), in CSS pixels; overlap of each hand point with each part.
  const info = () => page.evaluate(() => { const { stageScene: s, THREE: T } = window.__shredder; const g = s.guitarist; const cam = s.camera; cam.updateMatrixWorld(true); const W = innerWidth, H = innerHeight;
    const px = (o) => { const v = o.getWorldPosition(new T.Vector3()).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; }; const la = g.hold.leftArm, ra = g.hold.rightArm; const P = {};
    la.fingers.forEach((f, i) => f.joints.forEach((j, k) => { P['l' + i + k] = px(j); })); la.thumb.joints.forEach((j, k) => { P['lth' + k] = px(j); }); P.lw = px(la.hand);
    ra.fingers.forEach((f, i) => f.joints.forEach((j, k) => { P['r' + i + k] = px(j); })); ra.thumb.joints.forEach((j, k) => { P['rth' + k] = px(j); }); P.pick = px(g.pickMesh);
    const rects = {}; for (const [n, el] of [['panel', document.getElementById('rhythmPanel')], ['canvas', document.getElementById('rhythmCanvas')], ['bar', document.getElementById('songSelect').parentElement], ['lanes', document.querySelector('[data-lane]').parentElement]]) { const r = el.getBoundingClientRect(); rects[n] = [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; }
    const PAD = 14; const covered = []; for (const [k, p] of Object.entries(P)) for (const n of ['canvas', 'bar', 'lanes']) { const r = rects[n]; if (p[0] > r[0] - PAD && p[0] < r[2] + PAD && p[1] > r[1] - PAD && p[1] < r[3] + PAD) covered.push(k + '@' + n); }
    const box = (pre) => { const pts = Object.entries(P).filter(([k]) => (pre === 'l' ? k[0] === 'l' : k[0] !== 'l')).map(([, p]) => p); return [Math.round(Math.min(...pts.map((p) => p[0]))), Math.round(Math.min(...pts.map((p) => p[1]))), Math.round(Math.max(...pts.map((p) => p[0]))), Math.round(Math.max(...pts.map((p) => p[1])))]; };
    return { win: [W, H], rects, left: box('l'), right: box('r'), covered: covered.length, which: covered.slice(0, 8).join(' ') }; });
  const sheet = (name, cols, w, files) => execFileSync('python3', ['/tmp/claude-0/s/767637191183/scratchpad/tools/sheet.py', `${out}/${name}.jpg`, String(cols), String(w), ...files]);
  await page.click('#btnHudMode'); await page.waitForTimeout(400);
  const files = [];
  const one = async (label) => { await settled(); const f = `${out}/${tag}_${label}.jpg`; await L.shot(page, f); files.push(f); console.log(tag, label, JSON.stringify(await info())); };
  await key('KeyK'); await page.waitForTimeout(600); await one('alex_strat_C');
  await page.click('#btnStartSong'); await page.waitForTimeout(5000); await one('alex_strat_song');
  await page.click('#btnStopSong'); await page.waitForTimeout(300);
  await key('KeyZ'); await key('KeyN'); await page.waitForTimeout(700); await one('alex_strat_power_high'); await key('KeyZ');
  await L.setGuitar(page, 'bass', 600); await key('KeyL'); await page.waitForTimeout(700); await one('alex_bass_F');
  await page.evaluate(() => document.querySelector('[data-char="devon"]').click()); await page.waitForTimeout(1500); await L.setGuitar(page, 'acoustic', 600); await key('KeyJ'); await page.waitForTimeout(700); await one('devon_acoustic_G');
  await L.setGuitar(page, 'strat', 600); await key('KeyJ'); await page.waitForTimeout(700); await one('devon_strat_G');
  sheet(`${tag}_rhythm`, 3, 640, files);
  const f2 = [];
  for (const [w, h] of [[480, 800], [1400, 560]]) { await page.setViewportSize({ width: w, height: h }); await frames(4); await settled(); const f = `${out}/${tag}_devon_strat_${w}x${h}.jpg`; await L.shot(page, f); f2.push(f); console.log(tag, `${w}x${h}`, JSON.stringify(await info())); }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
