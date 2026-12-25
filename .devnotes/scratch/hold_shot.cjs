// usage: node hold_shot.cjs <outDir> --chars a,b --guitars g1,g2 --views v1,v2 --modes idle,strum,walk,jump,shape1..4,fretlo,frethi  [--nopics]
const { boot } = require('./hold_lib.cjs');
const fs = require('fs');
const args = process.argv.slice(2); const out = args[0];
const opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const chars = String(opt('chars', 'alex')).split(','), guitars = String(opt('guitars', 'strat')).split(',');
const views = opt('nopics', false) ? [] : String(opt('views', 'front,lh_front,lh_end,lh_top,rh_front,rh_top')).split(',');
const modes = String(opt('modes', 'idle')).split(',');
const picmodes = opt('picmodes', false) ? String(opt('picmodes')).split(',') : null;
const tunes = opt('tunes', false) ? JSON.parse(fs.readFileSync(opt('tunes'), 'utf8')) : { d: {} };
fs.mkdirSync(out, { recursive: true });
(async () => {
  const { browser, page, errs, wait } = await boot();
  const report = {};
  for (const c of chars) {
    await page.click(`[data-char="${c}"]`);
    await page.click('#btnEnterStage').catch(() => {});
    await page.waitForTimeout(800);
    for (const g of guitars) {
      await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), g);
      await page.evaluate(() => document.querySelector('[data-cam="2"]').click());
      await page.waitForTimeout(700);
      for (const tn of Object.keys(tunes)) for (const mode of modes) {
        const tag = tn === 'd' ? mode : mode + '-' + tn;
        const res = await page.evaluate(({ views, mode, g: g0 }) => {
          let g = g0;
          const { stageScene: s, THREE } = window.__shredder;
          const r = s.engine.renderer; let G = s.guitarist; let root = G.root;
          const V = (x, y, z) => new THREE.Vector3(x, y, z);
          const isBass = mode === 'bassist';
          if (!isBass) {
          // ---- drive the pose deterministically
          const step = (n, dt, speed) => { for (let i = 0; i < n; i++) G.update(dt, speed, false, 0, 0); };
          G.jumpHeight = 0; G.jumpVelocity = 0; G.rockPoseTimer = 0; G.strumEnergy = 0; G.chordShapeIdx = 0; G.targetFretSlide = 0.28;
          step(30, 0.033, 0);
          if (mode === 'strum') { G.triggerStrum('down', 0.28, 0); step(1, 0.1, 0); }
          else if (mode === 'strum2') { G.triggerStrum('down', 0.28, 0); step(1, 0.17, 0); }
          else if (mode === 'strumup') { G.triggerStrum('up', 0.28, 0); step(1, 0.1, 0); }
          else if (mode === 'walk') { step(14, 0.033, 0.8); }
          else if (mode === 'walk2') { step(26, 0.033, 0.8); }
          else if (mode === 'jump') { G.triggerRockJump(); step(8, 0.033, 0); }
          else if (/^shape/.test(mode)) { G.triggerStrum('down', 0.28, +mode.slice(5)); step(20, 0.05, 0); }
          else if (mode === 'fretlo') { G.triggerStrum('down', 0.0, 0); step(20, 0.05, 0); }
          else if (mode === 'frethi') { G.triggerStrum('down', 1.0, 2); step(20, 0.05, 0); }
          }
          const S = s; const LG = S.guitarist;
          if (isBass) { G = { model: s.bassistModel, guitarMount: s.bassMount, guitarSpec: s.bassSpec, pickMesh: s.bassPick, holdState: s.bassHoldState, root: s.bassistModel, guitarModelSlot: s.bassMount.children[0], guitarPivot: s.bassPivot }; root = G.root; g = 'bassistbass'; }
          s.scene.updateMatrixWorld(true);
          const spec = G.guitarSpec; const M = G.guitarMount.matrixWorld; const Minv = M.clone().invert();
          const gp = (x, y, z) => V(x, y, z).applyMatrix4(M);
          const gd = (x, y, z) => V(x, y, z).transformDirection(M);
          const bone = (n) => G.model.getObjectByName(n);
          const bl = (n) => bone(n).getWorldPosition(V(0,0,0)).applyMatrix4(Minv);
          // ---- guitar height field (top / bottom z over xy), cached per guitar
          window.__hf = window.__hf || {};
          const CELL = 0.004, X0 = -0.6, Y0 = -0.24, NX = 300, NY = 120;
          const buildHF = (rootObj) => {
            const top = new Float32Array(NX * NY).fill(-9), bot = new Float32Array(NX * NY).fill(9);
            rootObj.updateMatrixWorld(true); const inv = rootObj.matrixWorld.clone().invert();
            const a = V(0,0,0), b = V(0,0,0), cc = V(0,0,0);
            rootObj.traverse(o => { if (!o.isMesh) return; const pos = o.geometry.attributes.position, idx = o.geometry.index; const m = inv.clone().multiply(o.matrixWorld);
              const n = idx ? idx.count : pos.count;
              for (let i = 0; i < n; i += 3) {
                a.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(m); b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(m); cc.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(m);
                const ix0 = Math.max(0, Math.floor((Math.min(a.x, b.x, cc.x) - X0) / CELL)), ix1 = Math.min(NX - 1, Math.ceil((Math.max(a.x, b.x, cc.x) - X0) / CELL));
                const iy0 = Math.max(0, Math.floor((Math.min(a.y, b.y, cc.y) - Y0) / CELL)), iy1 = Math.min(NY - 1, Math.ceil((Math.max(a.y, b.y, cc.y) - Y0) / CELL));
                const d = (b.y - cc.y) * (a.x - cc.x) + (cc.x - b.x) * (a.y - cc.y); if (Math.abs(d) < 1e-12) continue;
                for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
                  const px = X0 + ix * CELL, py = Y0 + iy * CELL;
                  const w0 = ((b.y - cc.y) * (px - cc.x) + (cc.x - b.x) * (py - cc.y)) / d, w1 = ((cc.y - a.y) * (px - cc.x) + (a.x - cc.x) * (py - cc.y)) / d, w2 = 1 - w0 - w1;
                  if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
                  const z = w0 * a.z + w1 * b.z + w2 * cc.z; const k = iy * NX + ix; if (z > top[k]) top[k] = z; if (z < bot[k]) bot[k] = z;
                } } });
            return { top, bot };
          };
          const hf = window.__hf[g] || (window.__hf[g] = buildHF(G.guitarModelSlot));
          const depthAt = (p) => { const ix = Math.round((p.x - X0) / CELL), iy = Math.round((p.y - Y0) / CELL); if (ix < 0 || iy < 0 || ix >= NX || iy >= NY) return -1; const k = iy * NX + ix; if (hf.top[k] < -8) return -1; return Math.min(hf.top[k] - p.z, p.z - hf.bot[k]); };
          // ---- penetration of every skinned body vertex into the guitar, grouped by dominant bone
          const pen = {}; const v = V(0,0,0);
          G.model.traverse(o => { if (!o.isSkinnedMesh || !o.visible) return; const pos = o.geometry.attributes.position, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
            for (let i = 0; i < pos.count; i++) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).applyMatrix4(Minv); const d = depthAt(v); if (d <= 0.0015) continue;
              let bi = si.getX(i), bw = sw.getX(i); if (sw.getY(i) > bw) { bi = si.getY(i); bw = sw.getY(i); } if (sw.getZ(i) > bw) { bi = si.getZ(i); bw = sw.getZ(i); } if (sw.getW(i) > bw) { bi = si.getW(i); }
              const name = o.skeleton.bones[bi].name; const e = pen[name] || (pen[name] = { n: 0, max: 0 }); e.n++; if (d > e.max) e.max = +d.toFixed(4); } });
          // ---- contact numbers
          const num = {};
          const tipOf = (prefix) => { const j3 = bone(prefix + '3'), j4 = bone(prefix + '4'); if (j4) return j4.getWorldPosition(V(0,0,0)).applyMatrix4(Minv); const j2 = bone(prefix + '2'); const p3 = j3.getWorldPosition(V(0,0,0)), p2 = j2.getWorldPosition(V(0,0,0)); const dir = V(0, j3.position.length() * 0.82, 0).applyQuaternion(j3.getWorldQuaternion(new THREE.Quaternion())); return p3.add(dir).applyMatrix4(Minv); };
          const strZ = (x) => spec.stringZNut + (spec.stringZBridge - spec.stringZNut) * (spec.nutX - x) / spec.scaleLength;
          num.tipAboveString = ['Index', 'Middle', 'Ring', 'Pinky'].map(f => { const t = tipOf('LeftHand' + f); return [+((t.z - strZ(t.x)) * 1000).toFixed(1), +((t.y - spec.neckCenterY) * 1000).toFixed(0)]; });
          const tt = tipOf('LeftHandThumb'); num.thumbTip = [+(tt.x*1000).toFixed(0), +(tt.y*1000).toFixed(0), +(tt.z*1000).toFixed(1)]; num.neckBackZ = +(spec.neckBackZ * 1000).toFixed(1);
          const pick = G.pickMesh; const ptip = pick.localToWorld(V(0, -0.0135, 0)).applyMatrix4(Minv); num.pickTip = [+(ptip.x*1000).toFixed(0), +(ptip.y*1000).toFixed(0), +((ptip.z - strZ(ptip.x)) * 1000).toFixed(1)];
          const ang = (a, b, c) => { const u = bone(b).getWorldPosition(V(0,0,0)).sub(bone(a).getWorldPosition(V(0,0,0))).normalize(), w = bone(c).getWorldPosition(V(0,0,0)).sub(bone(b).getWorldPosition(V(0,0,0))).normalize(); return Math.round(Math.acos(Math.max(-1, Math.min(1, u.dot(w)))) * 57.3); };
          num.lWrist = ang('LeftForeArm', 'LeftHand', 'LeftHandMiddle1'); num.rWrist = ang('RightForeArm', 'RightHand', 'RightHandMiddle1'); num.lElbow = ang('LeftArm', 'LeftForeArm', 'LeftHand'); num.rElbow = ang('RightArm', 'RightForeArm', 'RightHand');
          const wl = (n) => { const p = root.worldToLocal(bone(n).getWorldPosition(V(0,0,0))); return [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)]; };
          num.lElbowPos = wl('LeftForeArm'); num.rElbowPos = wl('RightForeArm'); num.lHandErr = +(bl('LeftHand').distanceTo(bl('LeftHand')) ).toFixed(3);
          const pv = G.guitarPivot.position; num.pivot = [+pv.x.toFixed(3), +pv.y.toFixed(3), +pv.z.toFixed(3)];
          // ---- pictures
          const pics = {};
          const cam = new THREE.PerspectiveCamera(30, r.domElement.width / r.domElement.height, 0.02, 60);
          const loc = (x, y, z) => root.localToWorld(V(x, y, z));
          const fx = G.holdState.fretX; const px = spec.pickupX; const sz = spec.stringZ;
          const defs = {
            front: [loc(0, 1.2, 2.6), loc(0, 1.0, 0), 32], left: [loc(2.6, 1.2, 0.2), loc(0, 1.0, 0), 32], right: [loc(-2.6, 1.2, 0.2), loc(0, 1.0, 0), 32], back: [loc(0, 1.3, -2.6), loc(0, 1.0, 0), 32],
            top: [loc(0, 3.0, 0.45), loc(0, 1.1, 0.1), 30], q34: [loc(1.6, 1.5, 2.0), loc(0, 1.05, 0), 32], q34r: [loc(-1.6, 1.5, 2.0), loc(0, 1.05, 0), 32],
            lh_front: [gp(fx + 0.05, -0.02, 0.5), gp(fx, 0, 0.02), 26], lh_end: [gp(fx + 0.42, 0.03, 0.08), gp(fx, -0.01, 0.01), 26], lh_top: [gp(fx + 0.05, 0.45, 0.18), gp(fx, 0, 0.02), 26],
            lh_low: [gp(fx + 0.12, -0.4, 0.28), gp(fx, 0, 0.0), 26], lh_back: [gp(fx + 0.3, -0.12, -0.3), gp(fx, 0, 0.0), 30],
            rh_front: [gp(px + 0.02, 0.0, sz + 0.55), gp(px, 0.02, sz), 30], rh_top: [gp(px, 0.5, sz + 0.16), gp(px, 0, sz), 30], rh_end: [gp(px + 0.5, 0.06, sz + 0.1), gp(px, 0.02, sz + 0.02), 26], rh_low: [gp(px + 0.1, -0.42, sz + 0.25), gp(px, 0, sz), 28],
          };
          const up = gd(0, 1, 0);
          for (const vname of views) {
            const d = defs[vname]; if (!d) continue; cam.fov = d[2]; cam.updateProjectionMatrix(); cam.position.copy(d[0]);
            cam.up.copy(/^(lh|rh)_(front|end|low|back)/.test(vname) ? up : (/_top/.test(vname) ? gd(0, 0, 1) : V(0, 1, 0)));
            cam.lookAt(d[1]); cam.updateMatrixWorld(true); r.render(s.scene, cam); pics[vname] = r.domElement.toDataURL('image/jpeg', 0.88);
          }
          return { pen, num, pics };
        }, { views: (!picmodes || picmodes.includes(mode)) ? views : [], mode, g });
        for (const v in res.pics) fs.writeFileSync(`${out}/${c}_${g}_${tag}_${v}.jpg`, Buffer.from(res.pics[v].split(',')[1], 'base64'));
        report[`${c}_${g}_${tag}`] = { pen: res.pen, num: res.num };
        console.log(`${c}_${g}_${tag}`, JSON.stringify(res.num), '\n   PEN', JSON.stringify(res.pen));
      }
    }
    if (chars.indexOf(c) < chars.length - 1) { await page.reload(); await wait(); }
  }
  fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 1));
  if (errs.length) console.log('ERRORS', errs.slice(0, 10).join('\n'));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
