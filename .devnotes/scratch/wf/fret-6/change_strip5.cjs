// Frame by frame pictures of chord changes on the lead (real page, third person; the game's loop replaced by hand-stepped 60 Hz updates).
// usage: node change_strip.cjs PORT outDir tag "From>To,From>To,..."
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs');
const fs = require('fs'); const { execFileSync } = require('child_process');
(async () => {
  const port = +process.argv[2]; const out = process.argv[3]; const tag = process.argv[4]; const pairs = process.argv[5].split(',').map((p) => p.split('>'));
  fs.mkdirSync(out, { recursive: true });
  const { browser, page, errors } = await L.open(port, { width: 560, height: 400 });
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 1500 });
  await page.evaluate(async () => { const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false; const mod = await import('/src/theory/chords.ts'); window.CH = [...mod.CHORD_BANKS.open, ...mod.CHORD_BANKS.power];
    const h = s.guitarist.hold.frettingHand; if (h.searchFor) { const orig = h.searchFor; h.searchFor = function (st, f, r) { return orig.call(this, st, f, r, false); }; } });
  const frame = (name) => page.evaluate((name) => { const { stageScene: s, THREE: T } = window.__shredder; if (name) s.guitarist.triggerStrum('down', window.CH.find((c) => c.name === name).frets); s.update(1 / 60);
    const g = s.guitarist; const sp = g.guitarSpec; const m = g.guitarMount; m.updateWorldMatrix(true, false); const x = sp.nutX - sp.scaleLength * (1 - Math.pow(2, -2.2 / 12)); const P = (a, b, c) => new T.Vector3(a, b, c).applyMatrix4(m.matrixWorld); const r = s.engine.renderer;
    const cam = new T.PerspectiveCamera(30, r.domElement.width / r.domElement.height, 0.02, 80); const sc = new T.Vector3().setFromMatrixScale(m.matrixWorld).x;
    cam.position.copy(P(x + 0.05 / sc, sp.neckCenterY - 0.13 / sc, sp.stringZNut + 0.2 / sc)); cam.up.copy(new T.Vector3(0, 1, 0).transformDirection(m.matrixWorld)); cam.lookAt(P(x, sp.neckCenterY - 0.01 / sc, sp.stringZNut)); cam.updateMatrixWorld(true);
    s.engine.render(cam, performance.now()); return { data: r.domElement.toDataURL('image/jpeg', 0.88), progress: g.hold.frettingHand.changeProgress }; }, name);
  const files = [];
  for (const [a, b] of pairs) {
    for (let i = 0; i < 30; i++) await page.evaluate((n) => { const s = window.__shredder.stageScene; if (n) s.guitarist.triggerStrum('down', window.CH.find((c) => c.name === n).frets); s.update(1 / 60); }, i === 0 ? b : i === 12 ? a : null);
    for (let i = 0; i < 20; i++) await page.evaluate(() => window.__shredder.stageScene.update(1 / 60));
    for (let k = 0; k < 8; k++) { const r = await frame(k === 1 ? b : null); const f = `${out}/${tag}_${a}_${b}_${k}.jpg`.replace(/[ ()#]/g, ''); fs.writeFileSync(f, Buffer.from(r.data.split(',')[1], 'base64')); files.push(f); if (k > 1) console.log(tag, `${a}>${b}`, 'frame', k, 'progress', r.progress.toFixed(2)); }
  }
  execFileSync('python3', ['/tmp/claude-0/s/767637191183/scratchpad/tools/sheet.py', `${out}/${tag}_strip.jpg`, '8', '300', ...files]);
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
