// Experiment: first-person shoulders slid toward the first fret until it is at a given share of the arm's length.
// node exp_layout.cjs PORT char guitars(csv) shares(csv; 0 = as built) [chords csv]
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const port = +process.argv[2]; const char = process.argv[3] || 'alex'; const guitars = (process.argv[4] || 'strat,bass').split(','); const shares = (process.argv[5] || '0,0.86').split(',');
  const only = (process.argv[6] || 'F,F5,B7,A,C,G,E5,G5 (High)').split(',');
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char, guitar: 'strat', cam: 1, settleMs: 800 });
  await page.addScriptTag({ path: '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review/rv_page.js' });
  await page.evaluate(() => window.RV.init());
  for (const g of guitars) for (const share of shares) {
    const rows = await page.evaluate(async ({ g, shareS, only }) => { const [share, mix, drop] = shareS.split('@').map(Number);
      const RV = window.RV, T = RV.THREE, FG = RV.FG; const s = RV.s; const pov = s.povViewmodel;
      RV.setCam(1); RV.setGuitar(g); RV.step(2);
      const ctx = RV.ctx('pov'); const spec = ctx.spec; const fh = ctx.fh;
      pov.placeBody();
      const boneW = (n) => { let b = null; ctx.model.traverse((o) => { if (o.isBone && o.name === n && !b) b = o; }); return b.getWorldPosition(new T.Vector3()); };
      pov.root.updateWorldMatrix(true, true);
      const qInv = pov.swayPivot.getWorldQuaternion(new T.Quaternion()).invert();
      // back to the as-built layout: midpoint of the shoulder joints on (0.03, -0.54, -0.31) of the sway pivot's space
      { const mid = boneW('LeftArm').add(boneW('RightArm')).multiplyScalar(0.5); const want = pov.swayPivot.localToWorld(new T.Vector3(0.03, -0.54, -0.31)); ctx.model.position.add(want.sub(mid).applyQuaternion(qInv)); pov.root.updateWorldMatrix(true, true); }
      const x1 = FG.fretWireX(spec, 1), x0 = spec.nutX; const hw = FG.neckHalfWidth(spec, x1);
      const F1 = new T.Vector3(x1 + 0.3 * (x0 - x1), spec.neckCenterY - hw, FG.fretboardZ(spec, x1, spec.neckCenterY)).applyMatrix4(ctx.mount.matrixWorld);
      const len = boneW('LeftArm').distanceTo(boneW('LeftForeArm')) + boneW('LeftForeArm').distanceTo(boneW('LeftHand'));
      const Sh = boneW('LeftArm'); const d0 = Sh.distanceTo(F1); let slid = 0;
      if (share > 0 && d0 > share * len) {
        const toward = F1.clone().sub(Sh).normalize(); const along = new T.Vector3(1, 0, 0).transformDirection(ctx.mount.matrixWorld); const down = new T.Vector3(0, 0, -1).transformDirection(ctx.mount.matrixWorld);
        const u = toward.clone().multiplyScalar(1 - (mix || 0)).addScaledVector(along, mix || 0).addScaledVector(down, drop || 0).normalize();
        // |Sh + t u - F1| = share * len
        const rel = Sh.clone().sub(F1); const b = rel.dot(u); const c = rel.lengthSq() - (share * len) ** 2; const disc = b * b - c;
        slid = disc >= 0 ? -b - Math.sqrt(disc) : -b;
        ctx.model.position.add(u.multiplyScalar(slid).applyQuaternion(qInv));
      }
      pov.root.updateWorldMatrix(true, true);
      fh.placements.clear(); fh.restPlacements.clear(); fh.target = null; fh.announced.length = 0;
      const Rs = boneW('RightArm'); const out = [];
      for (const c of RV.chordList().filter((c) => only.includes(c.name))) {
        s.triggerGuitarHit('down', c.frets); RV.step(24);
        const r = RV.measure(ctx, { skipOverlap: true });
        const f = ctx.fingering(); const pl = fh.placements.get(f); const idle = pl === fh.restPlacements.get(3);
        const rightShare = Rs.distanceTo(boneW('RightHand')) / (boneW('RightArm').distanceTo(boneW('RightForeArm')) + boneW('RightForeArm').distanceTo(boneW('RightHand')));
        out.push({ chord: c.name, share: +r.reachShare.toFixed(3), err: +(r.wristErr * 1000).toFixed(1), fell: r.fellBack ? 'S' : idle ? 'I' : '', flex: Math.round(r.wristFlex), dev: Math.round(r.wristDev),
          gapMax: r.fingers.length ? +(Math.max(...r.fingers.map((x) => x.gap)) * 1000).toFixed(1) : null, acrossMax: +(Math.max(0, ...r.fingers.filter((x) => !x.barre).map((x) => Math.abs(x.across))) * 1000).toFixed(1),
          sunk: +(Math.max(0, ...r.fingers.flatMap((x) => x.strings.map((q) => -q.gap))) * 1000).toFixed(1),
          pen: [r.penS.finger, r.penS.thumb, r.penS.palm].map((v) => +(v * 1000).toFixed(1)).join('/'), thumb: +(r.thumb.gap * 1000).toFixed(1) + r.thumb.where[0],
          idleMin: r.idle.filter((x) => x.over > 0).length ? +(Math.min(...r.idle.filter((x) => x.over > 0).map((x) => x.clear)) * 1000).toFixed(1) : null,
          openMin: r.open.filter((x) => x.clear != null).length ? +(Math.min(...r.open.filter((x) => x.clear != null).map((x) => x.clear)) * 1000).toFixed(1) : null, right: +rightShare.toFixed(2) });
      }
      pov.root.updateWorldMatrix(true, true); const eye = s.camera.worldToLocal(boneW('LeftArm')); return { slid: +(slid * 1000).toFixed(0), f1Before: +(d0 / len).toFixed(3), f1Now: +(boneW('LeftArm').distanceTo(F1) / len).toFixed(3), len: +len.toFixed(3), eye: eye.toArray().map((v) => +v.toFixed(2)), below: +(Math.atan2(-eye.y, -eye.z) * 180 / Math.PI).toFixed(1), out };
    }, { g, shareS: share, only });
    console.log(`== ${char} ${g} share@mix@drop ${share}: f1 was ${rows.f1Before} now ${rows.f1Now}, arm ${rows.len}, slid ${rows.slid} mm, shoulder in eye space ${JSON.stringify(rows.eye)} = ${rows.below} deg below the view axis`);
    for (const r of rows.out) console.log(`   ${r.chord.padEnd(10)} ${r.fell.padEnd(1)} reach ${r.share} err ${r.err} flex ${r.flex} dev ${r.dev} | gap ${r.gapMax} across ${r.acrossMax} sunk ${r.sunk} | pen f/t/p ${r.pen} thumb ${r.thumb} idle ${r.idleMin} open ${r.openMin} | right ${r.right}`);
  }
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)).slice(0, 3));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
