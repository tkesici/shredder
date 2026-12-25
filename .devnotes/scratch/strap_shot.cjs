// usage: node strap_shot.cjs <outDir> --chars a,b --guitars x,y --views v1,v2 [--walk] [--strum] [--jump] [--nocheck] [--bassist]
const { boot } = require('./hold_lib.cjs');
const fs = require('fs');
const args = process.argv.slice(2); const out = args[0];
const opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const guitars = String(opt('guitars', 'strat')).split(','); const chars = String(opt('chars', 'alex')).split(',');
const views = String(opt('views', 'sfront,sback')).split(',');
fs.mkdirSync(out, { recursive: true });
(async () => {
  const { browser, page, errs, wait } = await boot();
  for (const c of chars) {
    await page.click(`[data-char="${c}"]`);
    await page.click('#btnEnterStage').catch(() => {});
    for (const g of guitars) {
      await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), g);
      await page.evaluate(() => document.querySelector('[data-cam="2"]').click());
      if (opt('walk', false)) await page.keyboard.down('KeyD');
      await page.waitForTimeout(1500);
      if (opt('strum', false)) { await page.keyboard.press('Space'); await page.waitForTimeout(120); }
      if (opt('jump', false)) { await page.evaluate(() => window.__shredder.stageScene.guitarist.triggerRockJump()); await page.waitForTimeout(250); }
      const res = await page.evaluate(({ views, check, bassist }) => {
        const { stageScene: s, THREE } = window.__shredder;
        const r = s.engine.renderer;
        const V = (x, y, z) => new THREE.Vector3(x, y, z);
        const subjects = [{ tag: '', root: s.guitarist.root, model: s.guitarist.model, strap: s.guitarist.strapRig, mount: s.guitarist.guitarMount }];
        if (bassist) subjects.push({ tag: 'B', root: s.bassistModel, model: s.bassistModel, strap: s.bassistStrap, mount: s.bassMount });
        const result = { shots: {}, checks: {} };
        for (const sub of subjects) {
          const root = sub.root; root.updateMatrixWorld(true);
          const loc = (x, y, z) => root.localToWorld(V(x, y, z));
          const bone = (n) => { let b; sub.model.traverse(o => { if (o.name === n) b = o; }); return b.getWorldPosition(V(0, 0, 0)); };
          const hips = root.worldToLocal(bone('Hips')); const sh = root.worldToLocal(bone('LeftArm')); const sp = root.worldToLocal(bone('Spine2'));
          const cy = sp.y; const hy = hips.y;
          const specs = {
            sfront: [loc(0.35, cy + 0.25, 1.15), loc(0.02, cy - 0.05, 0.05), 32],
            sback: [loc(-0.3, cy + 0.3, -1.25), loc(-0.03, cy - 0.08, 0), 32],
            sshoulder: [loc(0.45, cy + 0.6, -0.45), loc(0.09, cy + 0.14, -0.02), 28],
            sshoulderf: [loc(0.5, cy + 0.5, 0.5), loc(0.09, cy + 0.14, 0.0), 26],
            ship: [loc(-1.0, hy + 0.15, -0.35), loc(-0.15, hy + 0.12, 0.02), 30],
            shipf: [loc(-1.0, hy + 0.2, 0.55), loc(-0.2, hy + 0.08, 0.1), 30],
            sleft: [loc(1.5, cy + 0.1, 0.1), loc(0, cy - 0.1, 0.05), 30],
            sright: [loc(-1.5, cy + 0.1, 0.0), loc(0, cy - 0.1, 0.05), 30],
            stop: [loc(0, cy + 1.5, 0.15), loc(0, cy, 0.03), 30],
            spinU: [loc(0.45, cy + 0.05, 0.75), loc(0.1, hy + 0.22, 0.22), 18],
            sfull: [loc(0.6, cy + 0.1, 2.6), loc(0, hy + 0.1, 0), 32],
            sfullback: [loc(-0.6, cy + 0.2, -2.6), loc(0, hy + 0.1, 0), 32],
          };
          for (const v of views) {
            const sv = specs[v]; if (!sv) continue;
            const cam = new THREE.PerspectiveCamera(sv[2], r.domElement.width / r.domElement.height, 0.02, 60);
            cam.position.copy(sv[0]); cam.lookAt(sv[1]); cam.updateMatrixWorld(true);
            r.render(s.scene, cam);
            result.shots[sub.tag + v] = r.domElement.toDataURL('image/jpeg', 0.9);
          }
          if (!check) continue;
          // ---- numeric clearance check: rays against the skinned body (own LBS) ----
          const tris = []; // {a,b,c, kind}
          sub.model.traverse(o => {
            if (!o.isSkinnedMesh) return;
            const mat = Array.isArray(o.material) ? o.material[0] : o.material;
            const tag = (o.name + ' ' + mat.name).toLowerCase();
            if (/teeth|tongue|eye|shoe|boot|custom/.test(tag)) return;
            const kind = /hair|ponytail/.test(tag) ? 'hair' : 'body';
            const g = o.geometry; const pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, nrm = g.attributes.normal;
            const loft = mat.userData.__suitLoftApplied ? 0.014 : 0;
            const sk = o.skeleton; const bm = sk.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[i]));
            const armBone = sk.bones.map(b => /Arm|Hand/.test(b.name));
            const P = new Float32Array(pos.count * 3); const armW = new Float32Array(pos.count);
            const v = V(0, 0, 0), acc = V(0, 0, 0), t = V(0, 0, 0), n = V(0, 0, 0), nacc = V(0, 0, 0);
            for (let i = 0; i < pos.count; i++) {
              v.fromBufferAttribute(pos, i); if (nrm) n.fromBufferAttribute(nrm, i);
              acc.set(0, 0, 0); nacc.set(0, 0, 0); let aw = 0;
              for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (!w) continue; const bi = si.getComponent(i, k); acc.addScaledVector(t.copy(v).applyMatrix4(bm[bi]), w); if (loft) nacc.addScaledVector(t.copy(n).transformDirection(bm[bi]), w); if (armBone[bi]) aw += w; }
              if (loft) acc.addScaledVector(nacc.normalize(), loft);
              P[i * 3] = acc.x; P[i * 3 + 1] = acc.y; P[i * 3 + 2] = acc.z; armW[i] = aw;
            }
            const idx = g.index; const nt = (idx ? idx.count : pos.count) / 3;
            for (let k = 0; k < nt; k++) {
              const a = idx ? idx.getX(k * 3) : k * 3, b = idx ? idx.getX(k * 3 + 1) : k * 3 + 1, c2 = idx ? idx.getX(k * 3 + 2) : k * 3 + 2;
              const isArm = (armW[a] + armW[b] + armW[c2]) / 3 > 0.5;
              tris.push([P[a * 3], P[a * 3 + 1], P[a * 3 + 2], P[b * 3], P[b * 3 + 1], P[b * 3 + 2], P[c2 * 3], P[c2 * 3 + 1], P[c2 * 3 + 2], kind === 'hair' ? 2 : isArm ? 1 : 0]);
            }
          });
          // guitar triangles
          sub.mount.traverse(o => {
            if (!o.isMesh) return; const g = o.geometry; const pos = g.attributes.position; const idx = g.index; const nt = (idx ? idx.count : pos.count) / 3; const v = V(0, 0, 0);
            const P = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
            for (let k = 0; k < nt; k++) { const a = idx ? idx.getX(k * 3) : k * 3, b = idx ? idx.getX(k * 3 + 1) : k * 3 + 1, c2 = idx ? idx.getX(k * 3 + 2) : k * 3 + 2; tris.push([P[a * 3], P[a * 3 + 1], P[a * 3 + 2], P[b * 3], P[b * 3 + 1], P[b * 3 + 2], P[c2 * 3], P[c2 * 3 + 1], P[c2 * 3 + 2], 3]); }
          });
          const band = sub.strap.band; const pa = band.geometry.attributes.position; const na = band.geometry.attributes.normal;
          const NS = pa.count / 8; const START = 0.06;
          const ray = (o, d) => { // nearest hit per kind
            const best = [1e9, 1e9, 1e9, 1e9];
            for (const T of tris) {
              const e1x = T[3] - T[0], e1y = T[4] - T[1], e1z = T[5] - T[2], e2x = T[6] - T[0], e2y = T[7] - T[1], e2z = T[8] - T[2];
              const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x;
              const det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue; const inv = 1 / det;
              const tx = o.x - T[0], ty = o.y - T[1], tz = o.z - T[2];
              const u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
              const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
              const vv = (d.x * qx + d.y * qy + d.z * qz) * inv; if (vv < 0 || u + vv > 1) continue;
              const tt = (e2x * qx + e2y * qy + e2z * qz) * inv; if (tt > 0 && tt < best[T[9]]) best[T[9]] = tt;
            }
            return best;
          };
          const rows = []; const wm = band.matrixWorld; const nm = new THREE.Matrix3().getNormalMatrix(wm);
          for (let i = 0; i < NS; i++) {
            const L = V(0, 0, 0).fromBufferAttribute(pa, i * 8 + 2).applyMatrix4(wm), R = V(0, 0, 0).fromBufferAttribute(pa, i * 8 + 3).applyMatrix4(wm);
            const N = V(0, 0, 0).fromBufferAttribute(na, i * 8).applyMatrix3(nm).normalize();
            const row = { i, w: +L.distanceTo(R).toFixed(4), c: [] };
            for (const f of [0.03, 0.5, 0.97]) {
              const P = L.clone().lerp(R, f); const o = P.clone().addScaledVector(N, START); const d = N.clone().negate();
              const b = ray(o, d); row.c.push(b.map(t => t > 1e8 ? null : +((t - START) * 1000).toFixed(1)));
            }
            rows.push(row);
          }
          // summary
          const sum = { minBody: 1e9, minArm: 1e9, minHair: 1e9, minGuitar: 1e9, floatMax: 0, pen: [] };
          let len = 0; const cen = []; for (let i = 0; i < NS; i++) cen.push(V(0, 0, 0).fromBufferAttribute(pa, i * 8 + 2).add(V(0, 0, 0).fromBufferAttribute(pa, i * 8 + 3)).multiplyScalar(0.5));
          for (let i = 1; i < NS; i++) len += cen[i].distanceTo(cen[i - 1]);
          let maxTurn = 0; for (let i = 1; i < NS - 1; i++) { const a = cen[i].clone().sub(cen[i - 1]).normalize(), b = cen[i + 1].clone().sub(cen[i]).normalize(); maxTurn = Math.max(maxTurn, Math.acos(Math.min(1, a.dot(b))) * 57.3); }
          let maxTwist = 0; for (let i = 1; i < NS; i++) { const a = V(0, 0, 0).fromBufferAttribute(na, i * 8), b = V(0, 0, 0).fromBufferAttribute(na, (i - 1) * 8); maxTwist = Math.max(maxTwist, Math.acos(Math.min(1, a.dot(b))) * 57.3); }
          for (const row of rows) for (const b of row.c) {
            if (b[0] !== null) { sum.minBody = Math.min(sum.minBody, b[0]); if (b[0] < -0.5) sum.pen.push([row.i, b[0]]); }
            if (b[1] !== null) sum.minArm = Math.min(sum.minArm, b[1]);
            if (b[2] !== null) sum.minHair = Math.min(sum.minHair, b[2]);
            if (b[3] !== null && row.i > 4 && row.i < NS - 5) sum.minGuitar = Math.min(sum.minGuitar, b[3]);
          }
          // gap distribution on centre points that are near the body (<30mm)
          const gaps = rows.map(r2 => r2.c[1][0]).filter(x => x !== null && x < 30).sort((a, b) => a - b);
          sum.gapMedian = gaps[gaps.length >> 1]; sum.gapP90 = gaps[Math.floor(gaps.length * 0.9)]; sum.nearCount = gaps.length;
          sum.len = +len.toFixed(3); sum.maxTurn = +maxTurn.toFixed(1); sum.maxTwist = +maxTwist.toFixed(1); sum.visible = band.visible;
          sum.samples = sub.strap.cloud ? sub.strap.cloud.sampleCount : 0; sum.verts = sub.strap.cloud ? sub.strap.cloud.vertexCount : 0;
          result.checks[sub.tag || 'lead'] = { sum, rows };
        }
        return result;
      }, { views, check: !opt('nocheck', false), bassist: !!opt('bassist', false) });
      for (const [k, d] of Object.entries(res.shots)) fs.writeFileSync(`${out}/${c}_${g}_${k}.jpg`, Buffer.from(d.split(',')[1], 'base64'));
      for (const [k, d] of Object.entries(res.checks)) {
        const s = d.sum; console.log(`${c} ${g} ${k}: vis=${s.visible} samples=${s.samples}/${s.verts} len=${s.len} minBody=${s.minBody} minArm=${s.minArm} minHair=${s.minHair} minGuitar=${s.minGuitar} gapMed=${s.gapMedian} gapP90=${s.gapP90} near=${s.nearCount} turn=${s.maxTurn} twist=${s.maxTwist} pen=${JSON.stringify(s.pen.slice(0, 12))}`);
        fs.writeFileSync(`${out}/${c}_${g}_${k}.json`, JSON.stringify(d));
      }
      if (opt('walk', false)) await page.keyboard.up('KeyD');
    }
    if (chars.indexOf(c) < chars.length - 1) { await page.reload(); await wait(); }
  }
  if (errs.length) console.log(errs.slice(0, 20).join('\n'));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
