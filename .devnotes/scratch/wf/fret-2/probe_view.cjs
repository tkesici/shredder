// Where the first-person shoulders and elbows sit in the picture, per character and guitar (one boot).  node probe_view.cjs PORT
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const port = +process.argv[2];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 1, settleMs: 800 });
  const rows = await page.evaluate(async () => {
    const sh = window.__shredder; const s = sh.stageScene; const T = sh.THREE; cancelAnimationFrame(s.animFrameId); s.running = false;
    const CC = await import('/src/game/CharacterCustomizer.ts'); const FG = await import('/src/game/FretboardGeometry.ts'); const CH = (await import('/src/theory/chords.ts')).CHORD_BANKS;
    const out = [];
    for (const char of ['alex', 'chloe', 'devon', 'maya']) {
      s.setCharacter(sh.assets.getCharacterSync(char), { ...CC.DEFAULT_APPEARANCE, charId: char });
      for (const g of ['strat', 'sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass']) {
        document.querySelector(`[data-stage-guitar="${g}"]`).click(); document.querySelector('[data-cam="1"]').click();
        s.lookPitch = -0.05; s.triggerGuitarHit('down', CH.open.find((c) => c.name === 'F').frets); for (let i = 0; i < 30; i++) s.update(1 / 60);
        const pov = s.povViewmodel; const spec = pov.guitarSpec; pov.root.updateWorldMatrix(true, true); s.camera.updateMatrixWorld(true);
        const bone = (n) => { let b = null; pov.bodyModel.traverse((o) => { if (o.isBone && o.name === n && !b) b = o; }); return b.getWorldPosition(new T.Vector3()); };
        const eye = (v) => s.camera.worldToLocal(v.clone()); const below = (v) => { const e = eye(v); return +(Math.atan2(-e.y, -e.z) * 180 / Math.PI).toFixed(1); };
        const len = bone('LeftArm').distanceTo(bone('LeftForeArm')) + bone('LeftForeArm').distanceTo(bone('LeftHand'));
        const x1 = FG.fretWireX(spec, 1); const F1 = new T.Vector3(x1 + 0.3 * (spec.nutX - x1), spec.neckCenterY - FG.neckHalfWidth(spec, x1), FG.fretboardZ(spec, x1, spec.neckCenterY)).applyMatrix4(pov.guitarMount.matrixWorld);
        const rlen = bone('RightArm').distanceTo(bone('RightForeArm')) + bone('RightForeArm').distanceTo(bone('RightHand'));
        out.push({ char, g, arm: +len.toFixed(3), f1: +(bone('LeftArm').distanceTo(F1) / len).toFixed(3), lSh: eye(bone('LeftArm')).toArray().map((v) => +v.toFixed(2)), lShBelow: below(bone('LeftArm')), lElBelow: below(bone('LeftForeArm')), rShBelow: below(bone('RightArm')), rElBelow: below(bone('RightForeArm')), rShare: +(bone('RightArm').distanceTo(bone('RightHand')) / rlen).toFixed(2), f1Eye: eye(F1).toArray().map((v) => +v.toFixed(2)),
          wristShare: +(bone('LeftArm').distanceTo(bone('LeftHand')) / len).toFixed(3) });
      }
    }
    return out;
  });
  for (const r of rows) console.log(r.char.padEnd(6), r.g.padEnd(9), 'arm', r.arm, 'f1', r.f1, 'F wrist', r.wristShare, 'L shoulder eye', JSON.stringify(r.lSh), 'below axis: Lsh', r.lShBelow, 'Lel', r.lElBelow, 'Rsh', r.rShBelow, 'Rel', r.rElBelow, 'R reach', r.rShare, 'F1 eye', JSON.stringify(r.f1Eye));
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)).slice(0, 3));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
