// Prototype of first person on the real body: candidate ways of wearing the guitar, seen from the eyes.
// usage: node proto.cjs PORT outDir 'json list of candidates'
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs');
(async () => {
  const port = +process.argv[2]; const out = process.argv[3]; const cands = JSON.parse(process.argv[4]);
  const char = process.argv[5] || 'alex'; const guitar = process.argv[6] || 'strat';
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char, guitar, cam: 2 });
  const key = async (k, ms = 60) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); };
  for (const c of cands) {
    await page.evaluate((c) => {
      const { stageScene: s, THREE: T } = window.__shredder; const g = s.guitarist; const hold = g.hold;
      if (!hold.__hang) { hold.__hang = hold.hangGuitar.bind(hold); hold.__fs = hold.frettingStance.bind(hold); }
      const W = { attitude: new T.Quaternion().setFromEuler(new T.Euler(c.face, c.fwd, c.rise, 'ZYX')), lift: c.lift, away: c.away };
      hold.hangGuitar = (root, pivot, mount, spec) => hold.__hang(root, pivot, mount, spec, W);
      hold.frettingStance = (root, spec) => hold.__fs(root, spec, W);
    }, c);
    await key(c.key || 'KeyK'); await page.waitForTimeout(2500);
    const res = await page.evaluate((c) => {
      const { stageScene: s, THREE: T } = window.__shredder; const g = s.guitarist; const r = s.engine.renderer; const root = g.root; const spec = g.guitarSpec; const mount = g.guitarMount;
      const head = g.model.getObjectByName('Head'); const keep = head.scale.clone(); 
      root.updateMatrixWorld(true);
      const hp = head.getWorldPosition(new T.Vector3());
      const yaw = root.rotation.y + c.turn * Math.PI / 180; const pitch = c.pitch * Math.PI / 180;
      const q = new T.Quaternion().setFromEuler(new T.Euler(-pitch, yaw, 0, 'YXZ')); // character faces +Z: local +Z forward
      const eye = hp.clone().add(new T.Vector3(0, c.eyeUp, c.eyeFwd).applyQuaternion(q));
      const cam = new T.PerspectiveCamera(c.fov, r.domElement.width / r.domElement.height, 0.03, 100);
      cam.position.copy(eye); const fwd = new T.Vector3(0, 0, 1).applyQuaternion(q); cam.lookAt(eye.clone().add(fwd)); cam.updateMatrixWorld(true);
      const G = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(mount.matrixWorld);
      const wireX = (n) => spec.nutX - spec.scaleLength * (1 - Math.pow(2, -n / 12));
      const pts = { nut: G(spec.nutX, spec.neckCenterY, spec.stringZ), f3: G(wireX(2.5), spec.neckCenterY, spec.stringZ), f12: G(spec.fret12X, spec.neckCenterY, spec.stringZ), pick: G(spec.pickupX, spec.neckCenterY, spec.stringZ), bridge: G(spec.bridgeX, spec.neckCenterY, spec.stringZ), tail: G(-spec.length / 2, spec.neckCenterY, spec.frontZ), head: G(spec.length / 2, spec.neckCenterY, spec.frontZ) };
      const normal = new T.Vector3(0, 0, 1).transformDirection(mount.matrixWorld);
      const info = {}; for (const [k, p] of Object.entries(pts)) { const n = p.clone().project(cam); info[k] = [+n.x.toFixed(2), +n.y.toFixed(2), +eye.distanceTo(p).toFixed(3)]; }
      const sight = pts.f3.clone().sub(eye).normalize(); info.sightDeg = +(Math.asin(-sight.dot(normal)) * 180 / Math.PI).toFixed(1);
      const fh = g.hold.frettingHand; const arm = fh.arm; const sh = arm.upper.getWorldPosition(new T.Vector3()), el = arm.fore.getWorldPosition(new T.Vector3()), ha = arm.hand.getWorldPosition(new T.Vector3());
      info.reachL = +(sh.distanceTo(ha) / (sh.distanceTo(el) + el.distanceTo(ha))).toFixed(3);
      const ra = g.hold.rightArm; const rs = ra.upper.getWorldPosition(new T.Vector3()), re = ra.fore.getWorldPosition(new T.Vector3()), rh = ra.hand.getWorldPosition(new T.Vector3());
      info.reachR = +(rs.distanceTo(rh) / (rs.distanceTo(re) + re.distanceTo(rh))).toFixed(3);
      const w = new T.Vector3().copy(fh.current.wrist).applyMatrix4(mount.matrixWorld); info.handOffMm = +(w.distanceTo(ha) * 1000).toFixed(1);
      head.scale.setScalar(0.0001); root.updateMatrixWorld(true);
      s.engine.render(cam, performance.now());
      const data = r.domElement.toDataURL('image/jpeg', 0.9);
      head.scale.copy(keep);
      return { info, data };
    }, c);
    fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(`${out}/${c.name}.jpg`, Buffer.from(res.data.split(',')[1], 'base64'));
    console.log(c.name, JSON.stringify(res.info));
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
