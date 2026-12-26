// Which step of the acceptance sequence changes the first-person geometry of alex/strat at rest?
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const { browser, page, errors } = await L.open(5187);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 1 });
  const key = async (k, ms = 50) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); };
  const info = async (label) => { const r = await page.evaluate(() => { const { stageScene: s, THREE: T } = window.__shredder; const g = s.guitarist; const spec = g.guitarSpec; const m = g.guitarMount; const cam = s.camera;
    const inv = new T.Matrix4().copy(g.root.matrixWorld).invert(); const R = (v) => v.clone().applyMatrix4(inv).toArray().map((x) => +x.toFixed(3));
    const P = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(m.matrixWorld); const nut = P(spec.nutX, spec.neckCenterY, spec.stringZ), pk = P(spec.pickupX, spec.neckCenterY, spec.stringZ);
    const nd = (p) => { const v = p.clone().project(cam); return [+v.x.toFixed(2), +v.y.toFixed(2)]; }; const h = g.watchedHolds.get(spec); const e = h ? new T.Euler().setFromQuaternion(h.wear.attitude, 'ZYX') : null;
    const me = new T.Euler().setFromQuaternion(m.quaternion, 'ZYX');
    return { guitar: spec.id || '', pitch: +(s.lookPitch * 180 / Math.PI).toFixed(1), rest: +(s.povRestPitch * 180 / Math.PI).toFixed(1), turn: +(s.headTurn() * 180 / Math.PI).toFixed(1), share: g.wearShare, rockTilt: +g.rockTilt.toFixed(3), pivotRot: g.guitarPivot.rotation.toArray().slice(0, 3).map((x) => +x.toFixed(3)), tip: e && +e.x.toFixed(3), mountTip: +me.x.toFixed(3), eye: R(g.eye), camPos: R(cam.getWorldPosition(new T.Vector3())), nut: R(nut), pick: R(pk), ndcNut: nd(nut), ndcPick: nd(pk), anim: g.currentState, yaw: +s.playerYaw.toFixed(2), jump: g.jumpHeight }; }); console.log(label, JSON.stringify(r)); };
  await page.waitForTimeout(800); await info('entered');
  for (const k of ['KeyY', 'KeyK', 'KeyL']) { await key(k); await page.waitForTimeout(500); } await info('after chords');
  for (const c of ['devon', 'alex']) { await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`).click(), c); await page.waitForTimeout(1500); } await info('after devon->alex');
  await L.setGuitar(page, 'acoustic', 1200); await L.setGuitar(page, 'strat', 1200); await info('after acoustic->strat');
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1200); await page.keyboard.up('KeyW'); await page.waitForTimeout(1200); await info('after walking');
  await key('Enter'); await page.waitForTimeout(2500); await info('after jump');
  await page.evaluate(() => { window.__shredder.stageScene.lookPitch = -65 * Math.PI / 180; }); await page.waitForTimeout(500); await page.evaluate(() => { window.__shredder.stageScene.lookPitch = window.__shredder.stageScene.guitarist.watchingGaze.pitch; }); await page.waitForTimeout(800); await info('after looking down and back');
  for (let i = 0; i < 8; i++) { await key('KeyV'); await page.waitForTimeout(400); } await page.waitForTimeout(800); await info('after 8 mode switches');
  console.log('errors', errors.filter((e) => !/404/.test(e)).slice(0, 3));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
