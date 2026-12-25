// In-game contact sheets of the fretting hand.
// usage: node game_shots.cjs PORT outDir char guitar mode(tp|pov) [bank=both|open|power] [chords=E,C,...]
// tp : Front camera active (third-person body visible); renders (a) square on the fretboard, (b) over the left shoulder
// pov: first-person camera, looking down; full screenshot + crop around the fretting hand
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs');
const port = +process.argv[2] || 5181, out = process.argv[3], char = process.argv[4] || 'alex', guitar = process.argv[5] || 'strat', mode = process.argv[6] || 'tp', bank = process.argv[7] || 'both';
const only = process.argv[8] ? process.argv[8].split(',') : null;
const KEYS = ['KeyY', 'KeyU', 'KeyI', 'KeyP', 'KeyR', 'KeyT', 'KeyJ', 'KeyK', 'KeyL', 'KeyN'];
const NAMES = { open: ['E', 'Em', 'A', 'Am', 'D', 'Dm', 'G', 'C', 'F', 'B7'], power: ['E5', 'F5', 'Fs5', 'G5', 'A5', 'B5', 'C5', 'D5', 'E5High', 'G5High'] };
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const { browser, page, errors, bootMs } = await L.open(port);
  await L.enterStage(page, { char, guitar, cam: mode === 'pov' ? 1 : 2 });
  if (mode === 'pov') await page.evaluate(() => { window.__shredder.stageScene.lookPitch = -0.6; });
  const render = async (file, view) => {
    const data = await page.evaluate((view) => {
      const { stageScene: s, THREE: T } = window.__shredder; const r = s.engine.renderer; const g = s.guitarist; const mount = g.guitarMount; mount.updateWorldMatrix(true, false);
      const inv = new T.Matrix4().copy(mount.matrixWorld).invert(); let hand = null; g.model.traverse((o) => { if (o.name === 'LeftHandMiddle1') hand = o; });
      const h = hand.getWorldPosition(new T.Vector3()).applyMatrix4(inv); const spec = g.guitarSpec; const cx = h.x - 0.01, cy = spec.neckCenterY, cz = spec.fretboardZNut;
      const P = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(mount.matrixWorld); const D = (x, y, z) => new T.Vector3(x, y, z).transformDirection(mount.matrixWorld);
      const cam = new T.PerspectiveCamera(24, r.domElement.width / r.domElement.height, 0.02, 60); let pos, up;
      if (view === 'sq') { pos = P(cx, cy, cz + 0.36); up = D(0, 1, 0); }
      else { let head = null; g.model.traverse((o) => { if (o.name === 'Head') head = o; }); pos = head.getWorldPosition(new T.Vector3()).add(new T.Vector3(0.17, 0.1, -0.1).applyQuaternion(g.root.quaternion)); up = new T.Vector3(0, 1, 0); cam.fov = 20; }
      cam.position.copy(pos); cam.up.copy(up); cam.lookAt(P(cx, cy, cz)); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      r.render(s.scene, cam); return r.domElement.toDataURL('image/jpeg', 0.9);
    }, view);
    fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
  };
  let current = 'open';
  for (const b of bank === 'both' ? ['open', 'power'] : [bank]) {
    if (b !== current) { await page.evaluate(() => window.__shredder.controller.toggleChordBank()); current = b; }
    for (let i = 0; i < 10; i++) {
      const name = NAMES[b][i]; if (only && !only.includes(name)) continue;
      await page.keyboard.press(KEYS[i]); await page.waitForTimeout(1300);
      const base = `${out}/${char}_${guitar}_${name}`;
      if (mode === 'pov') await L.shot(page, `${base}_pov.jpg`);
      else { await render(`${base}_sq.jpg`, 'sq'); await render(`${base}_sh.jpg`, 'sh'); }
    }
  }
  if (mode === 'pov') {
    // the bassist, from the front and close on his fretting hand, while the backing groove runs
    await L.setCam(page, 2, 2500);
    for (const view of ['wide', 'hand']) { const data = await page.evaluate((view) => { const { stageScene: s, THREE: T } = window.__shredder; const r = s.engine.renderer; const b = s.bassistModel; const cam = new T.PerspectiveCamera(view === 'wide' ? 30 : 16, r.domElement.width / r.domElement.height, 0.02, 60);
        let hand = null; b.traverse((o) => { if (o.name === 'LeftHand') hand = o; }); const h = hand.getWorldPosition(new T.Vector3());
        if (view === 'wide') { cam.position.copy(b.localToWorld(new T.Vector3(0.2, 1.3, 2.4))); cam.lookAt(b.localToWorld(new T.Vector3(0, 1.05, 0))); } else { cam.position.copy(h).add(new T.Vector3(0.1, 0.12, 0.7).applyQuaternion(b.getWorldQuaternion(new T.Quaternion()))); cam.lookAt(h); }
        cam.updateMatrixWorld(true); r.render(s.scene, cam); return r.domElement.toDataURL('image/jpeg', 0.9); }, view); fs.writeFileSync(`${out}/bassist_${view}.jpg`, Buffer.from(data.split(',')[1], 'base64')); }
    console.log('bassist fingering', await page.evaluate(() => { const s = window.__shredder.stageScene; const f = s.bassHoldState.fingering; const fh = s.bassistHold.frettingHand; return JSON.stringify({ fingering: f && f.placements, solved: fh.placements.size, hasHand: !!fh.hand }); }));
  }
  console.log('boot ms', bootMs, 'errors', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
