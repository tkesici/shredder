// usage: node pov_tune.cjs <outDir> <configs.json>   configs: [{name, char, guitar, pitch, layout:{anchor:[x,y,z],shoulders:[..],frettingElbowPole:[..],pickingElbowPole:[..],faceTilt,neckYaw,neckRise,pitchStay}, strum, walk, slide, chord}]
const { chromium } = require('playwright'); const fs = require('fs');
const out = process.argv[2]; const cfgs = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
fs.mkdirSync(out, { recursive: true });
const ready = (page) => page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 300000 });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: +(process.env.W || 960), height: +(process.env.H || 720) }, deviceScaleFactor: 1 });
  const errs = []; page.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console.error ' + m.text()); });
  await page.goto('http://localhost:5173/'); await ready(page);
  let curChar = null;
  for (const c of cfgs) {
    const ch = c.char || 'alex';
    if (ch !== curChar) {
      if (curChar) { await page.reload(); await ready(page); }
      await page.click(`[data-char="${ch}"]`); await page.click('#btnEnterStage').catch(() => {});
      await page.evaluate(() => document.querySelector('[data-cam="1"]').click());
      await page.evaluate(() => { const vm = window.__shredder.stageScene.povViewmodel; const L = vm.constructor.layout; if (L) window.__L0 = JSON.parse(JSON.stringify({ a: L.anchor.toArray(), s: L.shoulders.toArray(), f: L.frettingElbowPole.toArray(), p: L.pickingElbowPole.toArray(), faceTilt: L.faceTilt, neckYaw: L.neckYaw, neckRise: L.neckRise, pitchStay: L.pitchStay, shoulderTurn: L.shoulderTurn, shoulderBank: L.shoulderBank })); });
      curChar = ch; await page.waitForTimeout(800);
    }
    await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), c.guitar || 'strat');
    await page.evaluate((c) => {
      const s = window.__shredder.stageScene; const vm = s.povViewmodel; const L = vm.constructor.layout;
      if (L) {
        const prevS = L.shoulders.clone(); const o = window.__L0; const l = c.layout || {};
        L.anchor.fromArray(l.anchor || o.a); L.shoulders.fromArray(l.shoulders || o.s); L.frettingElbowPole.fromArray(l.frettingElbowPole || o.f); L.pickingElbowPole.fromArray(l.pickingElbowPole || o.p);
        for (const k of ['faceTilt', 'neckYaw', 'neckRise', 'pitchStay', 'shoulderTurn', 'shoulderBank']) L[k] = l[k] ?? o[k];
        vm.placeBody(); vm.layoutGuitar();
      }
      s.lookPitch = c.pitch ?? -0.05; if (c.yaw != null) s.lookYaw = c.yaw;
      if (c.slide != null) { vm.targetFretSlide = c.slide; } if (c.chord != null) vm.chordShapeIdx = c.chord;
    }, c);
    if (c.walk) await page.keyboard.down('KeyW');
    await page.waitForTimeout(c.walk ? 500 : 900);
    if (c.strum) { await page.evaluate((e) => { const vm = window.__shredder.stageScene.povViewmodel; vm.strumFreeze = e; }, c.strum); await page.keyboard.press('Space'); await page.waitForTimeout(c.strumWait ?? 100); }
    await page.screenshot({ path: `${out}/${c.name}.jpg`, type: 'jpeg', quality: 88 });
    if (c.walk) await page.keyboard.up('KeyW');
    console.log(c.name, await page.evaluate(() => { const { stageScene: s, THREE } = window.__shredder; const vm = s.povViewmodel; const o = [];
      for (const a of [vm.leftArm, vm.rightArm]) { const sh = a.upper.getWorldPosition(new THREE.Vector3()), el = a.fore.getWorldPosition(new THREE.Vector3()), wr = a.hand.getWorldPosition(new THREE.Vector3());
        const reach = sh.distanceTo(wr) / (sh.distanceTo(el) + el.distanceTo(wr)); const n = el.clone().project(s.camera); o.push('reach ' + reach.toFixed(2) + ' elbowNDC ' + n.x.toFixed(2) + ',' + n.y.toFixed(2)); }
      return o.join(' | '); }));
    if (c.ext) { // external debug views of the viewmodel
      for (const v of [].concat(c.ext)) {
        const data = await page.evaluate((v) => {
          const { stageScene: s, THREE } = window.__shredder; const r = s.engine.renderer; const vm = s.povViewmodel;
          const cam = new THREE.PerspectiveCamera(30, r.domElement.width / r.domElement.height, 0.02, 60);
          const hand = v.startsWith('l') ? vm.leftArm.hand : v.startsWith('r') ? vm.rightArm.hand : null;
          const tgt = hand ? hand.getWorldPosition(new THREE.Vector3()) : vm.root.localToWorld(new THREE.Vector3(0, -0.25, -0.4));
          const offs = { lfront: [0.1, 0.12, -0.5], lneck: [-0.5, 0.05, -0.1], lunder: [0.0, -0.45, -0.25], ltop: [0.02, 0.5, 0.05], rtop: [0, 0.5, 0.05], rfront: [-0.1, 0.15, -0.5], rside: [0.5, 0.15, -0.1], side: [1.3, 0.1, 0], top: [0, 1.4, 0.01], front: [0, 0.2, -1.4], left: [-1.3, 0.1, 0] }[v];
          const off = new THREE.Vector3(...offs).applyQuaternion(vm.root.getWorldQuaternion(new THREE.Quaternion()));
          cam.position.copy(tgt).add(off); cam.lookAt(tgt); cam.updateMatrixWorld(true);
          r.render(s.scene, cam); return r.domElement.toDataURL('image/jpeg', 0.9);
        }, v);
        fs.writeFileSync(`${out}/${c.name}_${v}.jpg`, Buffer.from(data.split(',')[1], 'base64'));
      }
    }
  }
  if (errs.length) console.log([...new Set(errs)].slice(0, 20).join('\n'));
  console.log('done', cfgs.length);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
