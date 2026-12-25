// Visual inspection harness for Shredder (dev server must be on :5173).
// usage: node closeup.cjs <outDir> [--guitars strat,acoustic] [--chars alex,devon] [--views front,back,...] [--pov] [--strum] [--walk] [--headwear beanie] [--shades]
// Views (camera relative to lead guitarist, character faces +Z toward crowd):
//   front, back, left, right, lhand (fretting hand close-up), rhand (picking hand close-up), strapfront, strapback, top, head, bassist, drummer, crowd
const { chromium } = require('playwright');
const args = process.argv.slice(2); const out = args[0] || 'closeups';
const opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const guitars = String(opt('guitars', 'strat')).split(','); const chars = String(opt('chars', 'alex')).split(',');
const views = String(opt('views', 'front,back,left,right,lhand,rhand')).split(',');
const URL = opt('url', 'http://localhost:5173/');
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 720 }, deviceScaleFactor: 1 });
  const errs = []; page.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console.error ' + m.text()); });
  await page.goto(URL);
  await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 240000 });
  if (opt('headwear', false)) await page.click(`[data-headwear="${opt('headwear')}"]`);
  if (opt('shades', false)) await page.click('#btnToggleShades');
  for (const c of chars) {
    await page.click(`[data-char="${c}"]`);
    await page.click('#btnEnterStage').catch(() => {});
    for (const g of guitars) {
      await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), g);
      await page.evaluate(() => document.querySelector('[data-cam="2"]').click());
      if (opt('walk', false)) { await page.keyboard.down('KeyD'); }
      await page.waitForTimeout(1500);
      if (opt('strum', false)) { await page.keyboard.press('Space'); await page.waitForTimeout(120); }
      for (const v of views) {
        const data = await page.evaluate((v) => {
          const { stageScene: s, THREE } = window.__shredder;
          const r = s.engine.renderer; const root = s.guitarist.root;
          const cam = new THREE.PerspectiveCamera(32, r.domElement.width / r.domElement.height, 0.02, 60);
          const V = (x, y, z) => new THREE.Vector3(x, y, z);
          const bone = (n) => { let b; s.guitarist.model.traverse(o => { if (o.name === n) b = o; }); return b ? b.getWorldPosition(V(0,0,0)) : root.getWorldPosition(V(0,0,0)); };
          const loc = (x, y, z) => root.localToWorld(V(x, y, z));
          const chest = loc(0, 1.15, 0);
          const specs = {
            front: [loc(0.0, 1.2, 2.6), loc(0, 1.0, 0)], back: [loc(0, 1.3, -2.6), loc(0, 1.0, 0)],
            left: [loc(2.6, 1.2, 0.2), loc(0, 1.0, 0)], right: [loc(-2.6, 1.2, 0.2), loc(0, 1.0, 0)],
            strapfront: [loc(0.3, 1.45, 1.25), chest], strapback: [loc(-0.3, 1.5, -1.25), chest], tail: [loc(-1.0,1.25,-0.75), loc(-0.35,0.95,0.12)], tailside: [loc(-1.25,1.0,0.35), loc(-0.35,0.95,0.12)], top: [loc(0, 2.9, 0.5), chest],
            head: [loc(0.35, 1.7, 0.9), bone('Head')], face: [bone('Head').add(loc(0.02,0.1,0.55).sub(loc(0,0,0))), bone('Head').add(loc(0,0.08,0).sub(loc(0,0,0)))],
          };
          let pos, tgt;
          if (v === 'lhand' || v === 'lhand2') { const h = bone('LeftHand'); pos = v === 'lhand' ? h.clone().add(loc(0.25, 0.25, 0.6).sub(loc(0,0,0))) : h.clone().add(loc(0.1, 0.3, -0.6).sub(loc(0,0,0))); tgt = h; cam.fov = 28; }
          else if (v === 'rhand' || v === 'rhand2') { const h = bone('RightHand'); pos = v === 'rhand' ? h.clone().add(loc(-0.15, 0.25, 0.6).sub(loc(0,0,0))) : h.clone().add(loc(-0.45, 0.45, 0.25).sub(loc(0,0,0))); tgt = h; cam.fov = 28; }
          else if (v === 'bassist') { const b = s.bassistModel; pos = b.localToWorld(V(0.2, 1.3, 2.4)); tgt = b.localToWorld(V(0, 1.05, 0)); }
          else if (v === 'bassistback') { const b = s.bassistModel; pos = b.localToWorld(V(-0.2, 1.4, -2.2)); tgt = b.localToWorld(V(0, 1.05, 0)); }
          else if (v === 'drummer') { const b = s.bandRiserGroup; pos = b.localToWorld(V(1.4, 1.5, 2.8)); tgt = b.localToWorld(V(0, 0.9, -0.2)); }
          else if (v === 'drummerside') { const b = s.bandRiserGroup; pos = b.localToWorld(V(2.6, 1.3, -0.4)); tgt = b.localToWorld(V(0, 0.8, -0.3)); }
          else if (v === 'crowd') { pos = V(0, 3.2, 4.4); tgt = V(0, 1.4, 9); cam.fov = 50; }
          else { [pos, tgt] = specs[v] || specs.front; }
          cam.updateProjectionMatrix(); cam.position.copy(pos); cam.lookAt(tgt); cam.updateMatrixWorld(true);
          r.render(s.scene, cam);
          return r.domElement.toDataURL('image/jpeg', 0.9);
        }, v);
        require('fs').writeFileSync(`${out}/${c}_${g}_${v}.jpg`, Buffer.from(data.split(',')[1], 'base64'));
      }
      if (opt('pov', false)) {
        await page.evaluate(() => document.querySelector('[data-cam="1"]').click()); await page.waitForTimeout(1200);
        if (opt('strum', false)) { await page.keyboard.press('Space'); await page.waitForTimeout(120); }
        await page.screenshot({ path: `${out}/${c}_${g}_pov.jpg`, type: 'jpeg', quality: 88 });
        // look-down POV
        await page.evaluate(() => { window.__shredder.stageScene.lookPitch = -0.5; }); await page.waitForTimeout(900);
        await page.screenshot({ path: `${out}/${c}_${g}_povdown.jpg`, type: 'jpeg', quality: 88 });
        await page.evaluate(() => { window.__shredder.stageScene.lookPitch = -0.05; });
      }
      if (opt('walk', false)) await page.keyboard.up('KeyD');
    }
    // back to launch screen is not possible; reload for the next character
    if (chars.indexOf(c) < chars.length - 1) { await page.reload(); await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 240000 }); }
  }
  if (errs.length) console.log(errs.slice(0, 20).join('\n'));
  console.log('wrote', require('fs').readdirSync(out).length, 'files to', out);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
