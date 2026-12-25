// Quick renders of the fretting hand without the stage: node view.cjs PORT outDir char guitar "E,A,F" [views] [cell]
// views: sq (square on the fretboard), sh (over the left shoulder), bk (behind the neck), wd (wide front)
const { openHarness } = require('./h.cjs');
const fs = require('fs'); const { execFileSync } = require('child_process');
(async () => {
  const port = +process.argv[2] || 5181; const out = process.argv[3]; const charId = process.argv[4] || 'alex'; const guitarId = process.argv[5] || 'strat';
  const want = (process.argv[6] || 'E,Em,A,Am,D,Dm,G,C,F,B7').split(','); const views = (process.argv[7] || 'sq,sh').split(','); const cell = +process.argv[8] || 480;
  fs.mkdirSync(out, { recursive: true });
  const { browser, page, errors } = await openHarness(port, { chars: [charId] });
  await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  await page.evaluate(({ charId, guitarId }) => {
    const H = window.H, M = window.M, T = H.THREE; const ctx = M.make(charId, guitarId); window.ctx = ctx;
    const scene = new T.Scene(); scene.background = new T.Color(0x30343c); scene.add(ctx.gc.root);
    scene.add(new T.HemisphereLight(0xffffff, 0x404858, 1.6)); const d = new T.DirectionalLight(0xffffff, 2.2); d.position.set(1.5, 4, 3); scene.add(d); const d2 = new T.DirectionalLight(0xfff0e0, 0.9); d2.position.set(-2, 2.5, -1.5); scene.add(d2);
    const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); window.R = { scene, renderer };
    window.shot = (view, w, h) => {
      const s = ctx.spec; const fh = M.fh(ctx); const mount = ctx.gc.guitarMount; mount.updateWorldMatrix(true, false);
      // hand centre in guitar space: mean of the finger task contacts
      let cx = 0; for (let f = 0; f < 4; f++) cx += fh.tasks[f].contact.x; cx /= 4; const cy = s.neckCenterY; const cz = s.fretboardZNut;
      const P = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(mount.matrixWorld); const D = (x, y, z) => new T.Vector3(x, y, z).transformDirection(mount.matrixWorld);
      const cam = new T.PerspectiveCamera(30, w / h, 0.02, 30); let pos, target, up;
      if (view === 'sq') { pos = P(cx, cy, cz + 0.34); target = P(cx, cy, cz); up = D(0, 1, 0); cam.fov = 26; }
      else if (view === 'bk') { pos = P(cx + 0.05, cy - 0.16, cz - 0.3); target = P(cx, cy, cz); up = D(0, 1, 0); cam.fov = 30; }
      else if (view === 'nut') { pos = P(cx + 0.33, cy - 0.02, cz + 0.07); target = P(cx, cy, cz); up = D(0, 0, 1); cam.fov = 24; }
      else if (view === 'sh') { const head = ctx.gc.model.getObjectByName('Head').getWorldPosition(new T.Vector3()); const root = ctx.gc.root; pos = head.clone().add(new T.Vector3(0.16, 0.1, -0.12).applyQuaternion(root.quaternion)); target = P(cx, cy, cz); up = new T.Vector3(0, 1, 0); cam.fov = 26; }
      else { pos = ctx.gc.root.localToWorld(new T.Vector3(0.35, 1.25, 2.2)); target = ctx.gc.root.localToWorld(new T.Vector3(0.1, 1.05, 0)); up = new T.Vector3(0, 1, 0); cam.fov = 30; }
      cam.position.copy(pos); cam.up.copy(up); cam.lookAt(target); cam.updateProjectionMatrix();
      renderer.setSize(w, h, false); ctx.gc.root.updateMatrixWorld(true); renderer.render(scene, cam); return renderer.domElement.toDataURL('image/jpeg', 0.9);
    };
  }, { charId, guitarId });
  const files = [];
  for (const name of want) {
    await page.evaluate((name) => { const H = window.H, M = window.M; if (name === 'rest') { M.step(window.ctx, 2); return; } const ch = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power].find((c) => c.name === name); M.play(window.ctx, ch.frets, 16); }, name);
    for (const v of views) { const d = await page.evaluate(({ v, cell }) => window.shot(v, cell, Math.round(cell * 0.75)), { v, cell }); const f = `${out}/${charId}_${guitarId}_${name.replace(/[^A-Za-z0-9#]/g, '')}_${v}.jpg`; fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); files.push(f); }
  }
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)));
  await browser.close();
  const sheet = `${out}/sheet_${charId}_${guitarId}_${views.join('')}.jpg`;
  console.log(execFileSync('python3', ['/tmp/claude-0/s/767637191183/scratchpad/tools/sheet.py', sheet, String(Math.min(4, views.length * 2)), String(cell), ...files]).toString());
})().catch((e) => { console.error(e); process.exit(1); });
