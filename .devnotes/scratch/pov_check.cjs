// Numeric POV pose check: chars x guitars x modes. Prints one line per flagged pose + summary.
const { chromium } = require('playwright');
const chars = (process.argv[2] || 'alex,devon,chloe,maya').split(','); const guitars = (process.argv[3] || 'strat,sunburst,ibanez,acoustic,12string,classical,bass').split(',');
const ready = (page) => page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 300000 });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 480, height: 360 } });
  page.on('pageerror', e => console.log('PAGEERROR ' + e.message));
  await page.goto('http://localhost:5173/'); await ready(page);
  let total = 0, flagged = 0; const agg = {};
  for (const [i, ch] of chars.entries()) {
    if (i) { await page.reload(); await ready(page); }
    await page.click(`[data-char="${ch}"]`); await page.click('#btnEnterStage').catch(() => {});
    await page.evaluate(() => document.querySelector('[data-cam="1"]').click());
    for (const g of guitars) {
      await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), g);
      await page.waitForTimeout(600);
      if (process.env.LAYOUT) await page.evaluate((l) => { const vm = window.__shredder.stageScene.povViewmodel; const L = vm.constructor.layout; for (const k in l) { if (Array.isArray(l[k])) L[k].fromArray(l[k]); else L[k] = l[k]; } vm.placeBody(); vm.layoutGuitar(); }, JSON.parse(process.env.LAYOUT));
      const rows = await page.evaluate(() => {
        const { stageScene: s, THREE } = window.__shredder; const vm = s.povViewmodel; const spec = vm.guitarSpec; const V = () => new THREE.Vector3();
        const modes = [['idle', {}], ['strumD.8', { e: 0.8, d: 1 }], ['strumD.5', { e: 0.5, d: 1 }], ['strumD.25', { e: 0.25, d: 1 }], ['strumU.6', { e: 0.6, d: -1 }], ['strumU.3', { e: 0.3, d: -1 }],
          ['chord1', { c: 1 }], ['chord2', { c: 2 }], ['chord3', { c: 3 }], ['chord4', { c: 4 }], ['nut', { f: 0 }], ['fret12', { f: 1 }], ['fret12c2', { f: 1, c: 2 }], ['nutc4', { f: 0, c: 4 }]];
        const out = [];
        const lerp = THREE.MathUtils.lerp;
        const sect = (x) => { const t12 = (spec.nutX - x) / (spec.nutX - spec.fret12X), ts = (spec.nutX - x) / spec.scaleLength; const f5 = spec.scaleLength * (1 - 2 ** (-5 / 12)); const t5 = Math.min((spec.nutX - x) / f5, 1.6);
          return { fb: lerp(spec.fretboardZNut, spec.fretboardZ12, t12), st: lerp(spec.stringZNut, spec.stringZBridge, ts), back: lerp(spec.neckBackZNut, spec.neckBackZ, t5), hw: lerp(spec.neckHalfWidthNut, spec.neckHalfWidth12, t12) }; };
        for (const [name, m] of modes) {
          for (const pitch of name === 'idle' ? [-0.55, -0.05, 0.55] : [-0.05]) {
            vm.strumEnergy = m.e ?? 0; vm.strumDir = m.d ?? 1; vm.chordShapeIdx = m.c ?? 0; vm.currentFretSlide = vm.targetFretSlide = m.f ?? 0.28; vm.lookPitch = pitch;
            vm.update(0, 0, 0);
            const inv = vm.guitarMount.matrixWorld.clone().invert(); const G = (p) => p.clone().applyMatrix4(inv);
            const scale = 1; const flags = []; const r = { name: name + '@' + pitch };
            const tip = (c) => { const q = c.joints[2].getWorldQuaternion(new THREE.Quaternion()); return c.axes[2].clone().applyQuaternion(q).multiplyScalar(c.lengths[2] * scale).add(c.joints[2].getWorldPosition(V())); };
            const L = vm.leftArm, R = vm.rightArm; const fr = (L.fingers[1].lengths[0] + L.fingers[1].lengths[1] + L.fingers[1].lengths[2]) * 0.088;
            // fretting fingers
            r.tips = []; let neckPen = 0;
            L.fingers.forEach((c, fi) => { const t = G(tip(c)); const se = sect(t.x); r.tips.push(+((t.z - se.st) * 1000).toFixed(1));
              const pts = [...c.joints.map(j => G(j.getWorldPosition(V()))), t];
              for (let k = 0; k < pts.length - 1; k++) for (let u = 0; u <= 4; u++) { const p = pts[k].clone().lerp(pts[k + 1], u / 4); const se2 = sect(p.x);
                const inside = Math.min(se2.hw - Math.abs(p.y - spec.neckCenterY), p.z - se2.back, se2.fb - p.z); // depth of bone axis inside neck box
                neckPen = Math.max(neckPen, inside + 0); } });
            r.neckPen = +(neckPen * 1000).toFixed(1);
            const tt = G(tip(L.thumb)); const ts = sect(tt.x); r.thumb = +((tt.z - ts.back) * 1000).toFixed(1); r.thumbY = +((tt.y - spec.neckCenterY) / ts.hw).toFixed(2);
            // palm/wrist vs neck
            const lw = G(L.hand.getWorldPosition(V())); const lws = sect(lw.x); r.wristBelowBack = +((lws.back - lw.z) * 1000).toFixed(0); r.wristY = +((lw.y - (spec.neckCenterY - lws.hw)) * 1000).toFixed(0);
            // arms
            const arm = (a, key) => { const sh = a.upper.getWorldPosition(V()), el = a.fore.getWorldPosition(V()), wr = a.hand.getWorldPosition(V());
              r[key + 'reach'] = +(sh.distanceTo(wr) / (sh.distanceTo(el) + el.distanceTo(wr))).toFixed(2);
              const fd = wr.clone().sub(el).normalize(); const hq = a.hand.getWorldQuaternion(new THREE.Quaternion()); const hf = a.handFingerAxis.clone().applyQuaternion(hq);
              r[key + 'wrist'] = +(Math.acos(Math.max(-1, Math.min(1, fd.dot(hf)))) * 57.3).toFixed(0);
              // forearm vs guitar body box and neck
              let pen = -1e9; const tailX = -spec.length / 2;
              for (let u = 0; u <= 10; u++) { const p = G(el.clone().lerp(wr, u / 10)); const rad = lerp(a.foreRadiusElbow, a.foreRadiusWrist, u / 10);
                if (key === 'R') { const outside = Math.max(0, tailX - p.x, p.x - spec.fretboardEndX, p.y - spec.upperBoutY, -spec.lowerBoutY - p.y); pen = Math.max(pen, rad - (p.z - spec.frontZ + outside)); }
                else if (u <= 8 && p.x < spec.nutX) { const se = sect(Math.max(p.x, spec.fret12X)); pen = Math.max(pen, Math.min(se.hw - Math.abs(p.y - spec.neckCenterY), se.fb - p.z, p.z - se.back) + rad); } }
              r[key + 'forePen'] = +(pen * 1000).toFixed(0);
              // near-plane / frustum
              let minDepth = 1e9; for (const p of [el, wr]) { const n = p.clone().project(s.camera); const d = -p.clone().applyMatrix4(s.camera.matrixWorldInverse).z; if (Math.abs(n.x) < 1.2 && Math.abs(n.y) < 1.2) minDepth = Math.min(minDepth, d); }
              r[key + 'depth'] = +minDepth.toFixed(2);
              const shN = sh.clone().project(s.camera); r[key + 'shoulderNDCy'] = +shN.y.toFixed(2); };
            arm(L, 'L'); arm(R, 'R');
            // pick tip: pick local -Y*0.015 is the tip
            const pk = vm.pickMesh; pk.updateWorldMatrix(true, false); const pt = G(V().set(0, -0.0135, 0).applyMatrix4(pk.matrixWorld)); const stz = lerp(spec.stringZNut, spec.stringZBridge, (spec.nutX - spec.pickupX) / spec.scaleLength);
            r.pick = +((pt.z - stz) * 1000).toFixed(1); r.pickX = +((pt.x - spec.pickupX) * 1000).toFixed(0);
            // picking hand joints above body top
            let minTop = 1e9; for (const c of [...R.fingers, R.thumb]) for (const j of [...c.joints.map(j => j.getWorldPosition(V())), tip(c)]) { const p = G(j); minTop = Math.min(minTop, p.z - spec.frontZ); }
            r.rHandAboveTop = +(minTop * 1000).toFixed(0); const rw = G(R.hand.getWorldPosition(V())); r.rWristAboveTop = +((rw.z - spec.frontZ) * 1000).toFixed(0);
            r.fr = +(fr * 1000).toFixed(1);
            if (r.neckPen > 1) flags.push('neckPen'); if (r.tips.some((t, i) => t < fr * 1000 * 0.5 - 0.5)) flags.push('tipLow'); if (r.thumb > 0) flags.push('thumbIn');
            if (r.Lreach > 0.97 || r.Rreach > 0.97) flags.push('reach'); if (r.Lwrist > 65 || r.Rwrist > 60) flags.push('wrist'); if (r.LforePen > 0 || r.RforePen > 0) flags.push('forePen');
            if (Math.abs(r.pick) > 2) flags.push('pick'); if (r.rHandAboveTop < 3) flags.push('rHandLow'); if (r.Ldepth < 0.15 || r.Rdepth < 0.15) flags.push('near'); if (r.LshoulderNDCy > -1.15 || r.RshoulderNDCy > -1.15) flags.push('shoulderVisible');
            r.flags = flags; out.push(r);
          }
        }
        vm.strumEnergy = 0; vm.chordShapeIdx = 0; vm.currentFretSlide = vm.targetFretSlide = 0.28; vm.lookPitch = -0.05;
        return out;
      });
      for (const r of rows) { total++; for (const k of ['neckPen', 'thumb', 'Lreach', 'Rreach', 'Lwrist', 'Rwrist', 'LforePen', 'RforePen', 'pick', 'rHandAboveTop', 'Ldepth', 'Rdepth', 'LshoulderNDCy', 'RshoulderNDCy', 'wristBelowBack']) { const a = agg[k] || (agg[k] = [1e9, -1e9]); a[0] = Math.min(a[0], r[k]); a[1] = Math.max(a[1], r[k]); }
        const tmin = Math.min(...r.tips), tmax = Math.max(...r.tips); const a = agg.tips || (agg.tips = [1e9, -1e9]); a[0] = Math.min(a[0], tmin); a[1] = Math.max(a[1], tmax);
        if (r.flags.length) flagged++; if (r.flags.length && !process.env.QUIET || process.env.ALL) console.log(ch, g, r.name, r.flags.join(','), 'Lw', r.Lwrist, 'Rw', r.Rwrist, 'Lr', r.Lreach, 'Rr', r.Rreach, 'fp', r.LforePen, r.RforePen, 'tips', r.tips.join('/'), 'thumb', r.thumb, 'pick', r.pick, 'rTop', r.rHandAboveTop, 'shY', r.LshoulderNDCy, r.RshoulderNDCy); }
    }
  }
  console.log('TOTAL', total, 'FLAGGED', flagged, JSON.stringify(agg));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
