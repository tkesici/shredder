// Experiment: reach the first fret in first person by a longer (hidden) upper arm instead of slid shoulders.
// node exp_long.cjs PORT outDir chars(csv) guitars(csv) modes(csv: slide,long) [chords csv] [pitches csv]
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs');
(async () => {
  const port = +process.argv[2]; const outDir = process.argv[3]; const chars = process.argv[4].split(','); const guitars = process.argv[5].split(','); const modes = process.argv[6].split(',');
  const only = (process.argv[7] || 'F,C').split(','); const pitches = (process.argv[8] || '-0.05,-0.55').split(',').map(Number);
  fs.mkdirSync(outDir, { recursive: true });
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 1, settleMs: 800 });
  await page.addScriptTag({ path: '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review/rv_page.js' });
  await page.evaluate(() => window.RV.init());
  for (const char of chars) for (const g of guitars) for (const mode of modes) {
    const res = await page.evaluate(async ({ char, g, mode, only, pitches }) => {
      const RV = window.RV, T = RV.THREE, FG = RV.FG; const s = RV.s; const sh = RV.sh; const pov = s.povViewmodel;
      const CC = await import('/src/game/CharacterCustomizer.ts');
      if (pov.__char !== char) { s.setCharacter(sh.assets.getCharacterSync(char), { ...CC.DEFAULT_APPEARANCE, charId: char }); pov.__char = char; pov.__bind = null; }
      RV.setCam(1); RV.setGuitar(g); RV.step(2);
      const ctx = RV.ctx('pov'); const spec = ctx.spec; const fh = ctx.fh;
      const find = (n) => { let b = null; ctx.model.traverse((o) => { if (o.isBone && o.name === n && !b) b = o; }); return b; };
      const boneW = (n) => find(n).getWorldPosition(new T.Vector3());
      const fore = find('LeftForeArm'); if (!pov.__bind) pov.__bind = fore.position.clone(); fore.position.copy(pov.__bind);
      pov.placeBody(); pov.root.updateWorldMatrix(true, true);
      const x1 = FG.fretWireX(spec, 1); const F1 = new T.Vector3(x1 + 0.3 * (spec.nutX - x1), spec.neckCenterY - FG.neckHalfWidth(spec, x1), FG.fretboardZ(spec, x1, spec.neckCenterY)).applyMatrix4(ctx.mount.matrixWorld);
      let k = 1;
      if (mode === 'long') {
        const qInv = pov.swayPivot.getWorldQuaternion(new T.Quaternion()).invert();
        const mid = boneW('LeftArm').add(boneW('RightArm')).multiplyScalar(0.5); const want = pov.swayPivot.localToWorld(new T.Vector3(0.03, -0.54, -0.31)); ctx.model.position.add(want.sub(mid).applyQuaternion(qInv)); pov.root.updateWorldMatrix(true, true);
        const upper = boneW('LeftArm').distanceTo(boneW('LeftForeArm')), lower = boneW('LeftForeArm').distanceTo(boneW('LeftHand')); const d = boneW('LeftArm').distanceTo(F1);
        k = Math.max(1, (d / 0.86 - lower) / upper); fore.position.copy(pov.__bind).multiplyScalar(k);
      }
      pov.root.updateWorldMatrix(true, true);
      fh.placements.clear(); fh.restPlacements.clear(); fh.target = null; fh.announced.length = 0;
      const out = []; const shots = [];
      for (const c of RV.chordList().filter((c) => only.includes(c.name))) {
        s.lookPitch = -0.05; s.triggerGuitarHit('down', c.frets); RV.step(30);
        const r = RV.measure(ctx, { skipOverlap: true }); const f = ctx.fingering(); const idle = fh.placements.get(f) === fh.restPlacements.get(3);
        out.push(`${c.name.padEnd(9)} ${r.fellBack ? 'S' : idle ? 'I' : ' '} reach ${r.reachShare.toFixed(3)} err ${(r.wristErr * 1000).toFixed(1)} flex ${Math.round(r.wristFlex)} dev ${Math.round(r.wristDev)} gap ${r.fingers.length ? (Math.max(...r.fingers.map((x) => x.gap)) * 1000).toFixed(1) : '-'} pen f/t/p ${[r.penS.finger, r.penS.thumb, r.penS.palm].map((v) => (v * 1000).toFixed(1)).join('/')} thumb ${(r.thumb.gap * 1000).toFixed(1)}${r.thumb.where[0]}`);
        for (const p of pitches) { s.lookPitch = p; RV.step(6); shots.push({ name: `${char}_${g}_${mode}_${c.name.replace(/[^A-Za-z0-9#]/g, '')}_p${Math.round(-p * 100)}`, data: RV.shotGame('pov', null) }); }
      }
      const eye = (v) => s.camera.worldToLocal(v.clone()); const below = (v) => { const e = eye(v); return +(Math.atan2(-e.y, -e.z) * 180 / Math.PI).toFixed(1); };
      return { k: +k.toFixed(2), out, shots, sh: below(boneW('LeftArm')), el: below(boneW('LeftForeArm')) };
    }, { char, g, mode, only, pitches });
    console.log(`== ${char} ${g} ${mode}: upper arm x${res.k}; at look pitch ${pitches[pitches.length - 1]}: shoulder ${res.sh} deg below axis, elbow ${res.el}`);
    for (const l of res.out) console.log('   ' + l);
    for (const sh of res.shots) fs.writeFileSync(`${outDir}/${sh.name}.jpg`, Buffer.from(sh.data.split(',')[1], 'base64'));
  }
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)).slice(0, 3));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
