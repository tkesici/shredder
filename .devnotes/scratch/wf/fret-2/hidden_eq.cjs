// Are fingerings worked out while the first-person rig is hidden the same as when it is shown?  node hidden_eq.cjs PORT
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const port = +process.argv[2];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  const out = await page.evaluate(async () => {
    const sh = window.__shredder; const s = sh.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const FH = await import('/src/game/FrettingHand.ts'); const spec = () => s.povViewmodel.guitarSpec;
    const dump = () => { const h = s.povViewmodel.frettingHand; const list = FH.chordBankFingerings(spec()); return list.map((f) => { const p = f.placements.length ? h.placements.get(f) : h.restPlacements.get(3); return p ? [p.wrist.x, p.wrist.y, p.wrist.z, p.rotation.x, p.rotation.y, p.rotation.z, p.rotation.w, p.elbowSwing, ...p.angles] : null; }); };
    const res = {};
    for (const g of ['strat', 'bass']) {
      document.querySelector(`[data-stage-guitar="${g}"]`).click(); document.querySelector('[data-cam="0"]').click();
      // hidden: let the queues drain in third person
      let n = 0; while (n++ < 600) { s.update(1 / 60); if (!s.povViewmodel.frettingHand.hasAnnounced && !s.guitarist.hold.frettingHand.hasAnnounced) break; await sleep(20); }
      const hidden = dump(); const framesHidden = n; const hp = s.povViewmodel.frettingHand; const inH = [hp.shoulder.x, hp.shoulder.y, hp.shoulder.z, hp.pole.x, hp.pole.y, hp.pole.z, hp.unit, hp.upperLength, hp.foreLength];
      // shown: forget them and work them out again in first person, with some look pitch and sway
      document.querySelector('[data-cam="1"]').click(); s.lookPitch = -0.4; s.update(1 / 60);
      const h = s.povViewmodel.frettingHand; h.placements.clear(); h.restPlacements.clear(); h.target = null; h.prepare(FH.chordBankFingerings(spec()));
      n = 0; while (n++ < 600) { s.update(1 / 60); if (!h.hasAnnounced) break; await sleep(20); }
      const shown = dump(); const inS = [h.shoulder.x, h.shoulder.y, h.shoulder.z, h.pole.x, h.pole.y, h.pole.z, h.unit, h.upperLength, h.foreLength]; let worstPos = 0, worstAngle = 0, missing = 0; const per = [];
      for (let i = 0; i < hidden.length; i++) { if (!hidden[i] || !shown[i]) { missing++; continue; } let wp = 0; for (let k = 0; k < hidden[i].length; k++) { const d = Math.abs(hidden[i][k] - shown[i][k]); if (k < 3) { worstPos = Math.max(worstPos, d); wp = Math.max(wp, d); } else worstAngle = Math.max(worstAngle, d); } per.push(+(wp * 1000).toFixed(2)); }
      res[g] = { inputsHidden: inH.map((v) => +v.toFixed(6)), inputsShown: inS.map((v) => +v.toFixed(6)), perFingeringWristDiffMm: per.join(' '), framesHidden, framesShown: n, fingerings: hidden.length, missing, worstWristDiffMm: +(worstPos * 1000).toFixed(4), worstAngleOrQuatDiff: +worstAngle.toFixed(5) };
    }
    return res;
  });
  console.log(JSON.stringify(out)); if (errors.length) console.log(errors.filter((e) => !/404/.test(e)).slice(0, 3));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
