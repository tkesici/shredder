// Near-plane scan in first person: nothing of the own body, strap, guitar or pick that lies inside the view
// pyramid may be nearer to the eye than the near plane. Skinned vertex positions, real game, real update loop.
// usage: node clipscan.cjs PORT chars guitars
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs');
(async () => {
  const port = +process.argv[2]; const chars = (process.argv[3] || 'alex,devon,chloe,maya').split(','); const guitars = (process.argv[4] || 'strat,acoustic').split(',');
  const { browser, page, errors } = await L.open(port, { width: +(process.argv[5] || 960), height: +(process.argv[6] || 600) });
  await L.enterStage(page, { char: chars[0], guitar: guitars[0], cam: 1 });
  let first = true;
  for (const ch of chars) {
    if (!first) { await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`).click(), ch); await page.waitForTimeout(1500); } first = false;
    for (const g of guitars) {
      await L.setGuitar(page, g, 1000);
      const res = await page.evaluate(() => {
        const { stageScene: s, THREE: T } = window.__shredder; const g = s.guitarist; const cam = s.camera; const DT = 1 / 60;
        const v = new T.Vector3(); const out = {}; const view = new T.Matrix4();
        const meshes = []; g.root.traverse((m) => { if (m.isMesh && m.geometry && m.geometry.attributes.position) meshes.push(m); });
        const scan = (label) => {
          g.root.updateMatrixWorld(true); cam.updateMatrixWorld(true); view.copy(cam.matrixWorld).invert();
          const tanY = Math.tan(cam.fov * Math.PI / 360), tanX = tanY * cam.aspect; const near = cam.near;
          let rec = out[label] || (out[label] = { poses: 0, offenders: 0, minDepth: 9, who: '', minAny: 9 }); rec.poses++;
          for (const m of meshes) {
            let vis = true; for (let o = m; o; o = o.parent) if (!o.visible) { vis = false; break; } if (!vis) continue;
            const pos = m.geometry.attributes.position; const n = pos.count; if (m.isSkinnedMesh) m.skeleton.update();
            const step = 1;
            for (let i = 0; i < n; i += step) {
              if (m.isSkinnedMesh) m.getVertexPosition(i, v); else v.fromBufferAttribute(pos, i);
              v.applyMatrix4(m.matrixWorld).applyMatrix4(view);
              const d = -v.z; if (d <= 0) continue; // behind the eye
              if (Math.abs(v.x) > d * tanX || Math.abs(v.y) > d * tanY) continue; // outside the view pyramid
              if (d < rec.minDepth) { rec.minDepth = d; let o = m, nm = ''; while (o && !nm) { nm = o === g.strapRig.group ? 'STRAP' : o.name; o = o.parent; } rec.who = nm || (m.isSkinnedMesh ? 'skinned' : 'unnamed mesh'); }
              if (d < near) rec.offenders++;
            }
          }
        };
        const run = (label, frames, every, moveY, sprint, pitches) => {
          for (const p of pitches) { s.lookPitch = s.withinPovPitch ? s.withinPovPitch(p * Math.PI / 180) : p * Math.PI / 180; for (let f = 0; f < frames; f++) { s.setMoveInput(0, moveY, sprint); s.update(DT); if (f % every === every - 1) scan(label); } }
          s.setMoveInput(0, 0, false);
        };
        const pitches = [-65, -55, -45, -40, -30, -20, -10, 0, 12, 25];
        const keepYaw = s.lookYaw, keepPitch = s.lookPitch, keepX = s.playerX, keepZ = s.playerZ;
        for (let f = 0; f < 40; f++) s.update(DT);
        run('idle', 24, 8, 0, false, pitches);
        // a full turn of yaw at three pitches
        for (const p of [-65, -40, 0]) { s.lookPitch = s.withinPovPitch ? s.withinPovPitch(p * Math.PI / 180) : p * Math.PI / 180; for (let k = 0; k < 8; k++) { s.lookYaw = keepYaw + k * Math.PI / 4; for (let f = 0; f < 6; f++) s.update(DT); scan('yaw turn'); } } s.lookYaw = keepYaw;
        run('walking', 36, 4, 1, false, pitches);
        run('running', 36, 4, 1, true, pitches);
        for (const p of [-65, -40, 0, 25]) { s.lookPitch = s.withinPovPitch ? s.withinPovPitch(p * Math.PI / 180) : p * Math.PI / 180; s.triggerRockJump([0, 0, 1, 2, 2, 0]); for (let f = 0; f < 60; f++) { s.update(DT); if (f % 4 === 3) scan('rock jump'); } }
        // chord changes and strums while looking at the guitar
        for (const frets of [[0, 0, 1, 2, 2, 0], [1, 1, 2, 3, 3, 1], [3, 0, 0, 0, 2, 3], [0, 1, 0, 2, 3, -1]]) { s.lookPitch = -40 * Math.PI / 180; s.triggerGuitarHit('down', frets); for (let f = 0; f < 30; f++) { s.update(DT); if (f % 3 === 2) scan('strumming'); } }
        s.lookYaw = keepYaw; s.lookPitch = keepPitch; s.playerX = keepX; s.playerZ = keepZ; for (let f = 0; f < 30; f++) s.update(DT);
        for (const r of Object.values(out)) r.minDepth = +r.minDepth.toFixed(4);
        return { near: cam.near, fov: cam.fov, eyeOffset: g.eyeOffset.toArray().map((x) => +x.toFixed(3)), out };
      });
      console.log(ch, g, 'eye offset', JSON.stringify(res.eyeOffset), Object.entries(res.out).map(([k, r]) => `${k}: ${r.offenders}/${r.poses} min ${r.minDepth} ${r.who}`).join(' | '));
    }
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
