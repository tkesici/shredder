// Tuning of the watched wear and the gaze in the real game: replaces the wear by monkeypatching the hold. usage: node tune.cjs PORT outDir candidatesJson [char] [guitar]
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs'); const { execFileSync } = require('child_process');
(async () => {
  const port = +process.argv[2]; const out = process.argv[3]; const cands = JSON.parse(process.argv[4]); const char = process.argv[5] || 'alex'; const guitar = process.argv[6] || 'strat';
  fs.mkdirSync(out, { recursive: true });
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char, guitar, cam: 1 });
  const key = async (k, ms = 50) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); };
  const grab = async (name) => { const data = await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => res(window.__shredder.stageScene.engine.renderer.domElement.toDataURL('image/jpeg', 0.9))))); const f = `${out}/${name}.jpg`; fs.writeFileSync(f, Buffer.from(data.split(',')[1], 'base64')); return f; };
  const files = [];
  let curChar = char, curGuitar = guitar;
  for (const c of cands) {
    if (c.char && c.char !== curChar) { await page.evaluate((id) => document.querySelector(`[data-char="${id}"]`).click(), c.char); await page.waitForTimeout(1800); curChar = c.char; }
    if (c.guitar && c.guitar !== curGuitar) { await L.setGuitar(page, c.guitar, 1200); curGuitar = c.guitar; }
    await page.evaluate((c) => {
      const { stageScene: s, THREE: T } = window.__shredder; const g = s.guitarist; const hold = g.hold;
      if (!hold.__hang) { hold.__hang = hold.hangGuitar.bind(hold); hold.__fs = hold.frettingStance.bind(hold); }
      const W = { attitude: new T.Quaternion().setFromEuler(new T.Euler(c.face, c.fwd, c.rise, 'ZYX')), lift: c.lift, away: c.away, raisePerBodyDepth: c.raise || 0, frettingElbow: new T.Vector3().fromArray(c.pole || [0.5, -0.8, -0.35]) };
      let strapped = null;
      hold.hangGuitar = (r, p, m, sp, wear, toward, share) => { strapped = wear; return hold.__hang(r, p, m, sp, wear, W, share); };
      hold.frettingStance = (r, sp, wear) => hold.__fs(r, sp, wear === strapped || strapped === null ? wear : W);
      s.headTurn = () => c.turn * Math.PI / 180; s.lookPitch = c.pitch * Math.PI / 180; s.camera.fov = c.fov; s.camera.updateProjectionMatrix();
    }, c);
    for (const k of (c.keys || ['KeyK'])) { await key(k); await page.waitForTimeout(c.wait || 2600); const f = await grab(c.name + '_' + k); files.push(f);
      if (c.crop) { const z = f.replace('.jpg', '_z.jpg'); execFileSync('python3', ['-c', `from PIL import Image; im=Image.open('${f}'); w,h=im.size; b=(${c.crop[0]}*w,${c.crop[1]}*h,${c.crop[2]}*w,${c.crop[3]}*h); im.crop(tuple(int(x) for x in b)).resize((640,400)).save('${z}')`]); files.push(z); } }
    const info = await page.evaluate(() => { const { stageScene: s, THREE: T } = window.__shredder; const g = s.guitarist; const spec = g.guitarSpec; const m = g.guitarMount; const cam = s.camera; const P = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(m.matrixWorld);
      const wx = (n) => spec.nutX - spec.scaleLength * (1 - Math.pow(2, -n / 12)); const eye = cam.getWorldPosition(new T.Vector3()); const nut = P(spec.nutX, spec.neckCenterY, spec.stringZ), f3 = P(wx(2.5), spec.neckCenterY, spec.stringZ), br = P(spec.bridgeX, spec.neckCenterY, spec.stringZ), pk = P(spec.pickupX, spec.neckCenterY, spec.stringZ); const n = new T.Vector3(0, 0, 1).transformDirection(m.matrixWorld);
      const nd = (p) => { const v = p.clone().project(cam); return [+v.x.toFixed(2), +v.y.toFixed(2)]; }; const reach = (a) => { const sh = a.upper.getWorldPosition(new T.Vector3()), e = a.fore.getWorldPosition(new T.Vector3()), h = a.hand.getWorldPosition(new T.Vector3()); return +(sh.distanceTo(h) / (sh.distanceTo(e) + e.distanceTo(h))).toFixed(3); };
      const fh = g.hold.frettingHand; const worn = g.hold.stances.get(spec); let shown = '?'; for (const st of worn.values()) { const mem = fh.memories.get(st); if (!mem) continue; let f = g.holdState.fingering; let hops = 0; let sh = 'own'; while (f && f.placements.length) { const k = mem.held.get(f); if (k === undefined) { sh = 'unknown'; break; } if (k && k.wrist) break; f = k; hops++; sh = f && f.placements.length ? 'simpler' : 'IDLE'; } if (mem.held.size) shown = sh + '/' + mem.held.size; }
      return { shown, eyeToNut: +eye.distanceTo(nut).toFixed(3), eyeToBridge: +eye.distanceTo(br).toFixed(3), eyeToF3: +eye.distanceTo(f3).toFixed(3), sightDeg: +(Math.asin(-f3.clone().sub(eye).normalize().dot(n)) * 180 / Math.PI).toFixed(1), nut: nd(nut), f3: nd(f3), pick: nd(pk), rh: nd(g.hold.rightArm.hand.getWorldPosition(new T.Vector3())), reachL: reach(g.hold.leftArm), reachR: reach(g.hold.rightArm) }; });
    console.log(c.name, JSON.stringify(c), JSON.stringify(info));
  }
  execFileSync('python3', ['/tmp/claude-0/s/767637191183/scratchpad/tools/sheet.py', `${out}/sheet.jpg`, '3', '640', ...files]);
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
