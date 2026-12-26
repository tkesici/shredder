// audio.cjs <port> — gate-4b: key -> audio notes -> the strings the lead's pick really crosses (third person; real key events, hand-stepped frames).
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/rv.cjs');
(async () => {
  const { browser, page, errors } = await R.open(+process.argv[2], { spy: false });
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 400 });
  await R.freeze(page);
  await page.evaluate(() => {
    const { audioEngine: a, stageScene: s, THREE } = window.__shredder; window.__calls = [];
    const o = a.pluckString.bind(a); a.pluckString = (i, f, v, w) => { window.__calls.push({ string: i, fret: f, at: w === undefined ? 0 : +(w - a.ctx.currentTime).toFixed(3) }); return o(i, f, v, w); };
    const hit = s.triggerGuitarHit.bind(s); window.__hits = []; s.triggerGuitarHit = (...args) => { window.__hits.push(args.map((x) => (Array.isArray(x) ? x.join(',') : x))); return hit(...args); };
    window.__track = () => {
      const g = s.guitarist; const sp = g.guitarSpec; const n = sp.stringCount > 6 ? sp.stringCount / 2 : sp.stringCount;
      const tb = (sp.nutX - sp.pickupX) / (sp.nutX - sp.bridgeX); const span = sp.stringSpanNut + (sp.stringSpanBridge - sp.stringSpanNut) * tb;
      const ys = []; for (let c = 0; c < n; c++) ys.push(sp.neckCenterY + (n > 1 ? 0.5 - c / (n - 1) : 0) * span);
      g.pickMesh.geometry.computeBoundingBox(); const tipL = new THREE.Vector3(0, g.pickMesh.geometry.boundingBox.min.y, 0);
      const tip = () => { g.root.updateMatrixWorld(true); g.pickMesh.updateWorldMatrix(true, false); return tipL.clone().applyMatrix4(g.pickMesh.matrixWorld).applyMatrix4(g.guitarMount.matrixWorld.clone().invert()); };
      const planeZ = sp.stringZNut + (sp.stringZBridge - sp.stringZNut) * tb; const gs = new THREE.Vector3().setFromMatrixScale(g.guitarMount.matrixWorld).x;
      let prev = tip(); const crossed = [];
      for (let f = 1; f <= 120; f++) { s.update(1 / 480); const p = tip(); for (let c = 0; c < n; c++) if ((prev.y - ys[c]) * (p.y - ys[c]) < 0) { const u = (ys[c] - prev.y) / (p.y - prev.y); const z = prev.z + (p.z - prev.z) * u; if ((z - planeZ - 2 * sp.stringRadii[c]) * gs < 0.0008) crossed.push({ course: c, string: 6 - c, ms: +(f / 0.48).toFixed(0) }); } prev = p; }
      for (let f = 0; f < 60; f++) s.update(1 / 60);
      return crossed;
    };
  });
  const MIDI = [64, 59, 55, 50, 45, 40]; const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']; const nm = (m) => NAMES[m % 12] + (Math.floor(m / 12) - 1);
  let bad = 0;
  const act = async (label, code, expectStrings) => {
    await page.evaluate(() => { window.__calls.length = 0; window.__hits.length = 0; });
    await page.keyboard.down(code); await page.keyboard.up(code);
    const r = await page.evaluate(() => ({ calls: window.__calls.slice(), hits: window.__hits.slice(), crossed: window.__track(), readout: (document.querySelector('#hudReadout, [data-readout]') || {}).textContent }));
    const sounded = r.calls.map((c) => c.string + 1).sort(); const crossed = [...new Set(r.crossed.map((c) => c.string))].sort();
    const ok = JSON.stringify(sounded) === JSON.stringify(crossed) && (!expectStrings || JSON.stringify(sounded) === JSON.stringify(expectStrings));
    if (!ok) bad++;
    console.log(ok ? 'OK  ' : 'FAIL', label.padEnd(16), 'audio:', r.calls.map((c) => `s${c.string + 1} f${c.fret} ${nm(MIDI[c.string] + c.fret)} +${c.at * 1000 | 0}ms`).join(' '), '| pick crossed strings:', r.crossed.map((c) => `s${c.string}@${c.ms}ms`).join(' ') || 'none', '| hit args:', JSON.stringify(r.hits));
  };
  for (const cam of [0, 2]) {
    await R.clickCam(page, cam); await page.evaluate(() => { const s = window.__shredder.stageScene; for (let i = 0; i < 30; i++) s.update(1 / 30); });
    console.log('--- camera', cam);
    await act('KeyK (C chord)', 'KeyK', [1, 2, 3, 4, 5]);
    await act('Space (strum C)', 'Space', [1, 2, 3, 4, 5]);
    for (let d = 1; d <= 6; d++) await act(`Digit${d} on C`, `Digit${d}`, [d]);
    await act('KeyR (D chord)', 'KeyR', [1, 2, 3, 4]);
    await act('KeyY (E chord)', 'KeyY', [1, 2, 3, 4, 5, 6]);
    for (const d of [1, 6]) await act(`Digit${d} on E`, `Digit${d}`, [d]);
  }
  console.log('failing:', bad, 'errors:', JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
