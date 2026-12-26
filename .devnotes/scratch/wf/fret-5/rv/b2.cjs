// 4 characters x 7 guitars: finger measures for 20 chords, thigh against guitar walking and running, and (first person) sight, framing, near scan.
const { L, boot, save, OPEN, POWER, D } = require('./lib2.cjs');
(async () => {
  const port = +process.argv[2]; const tag = process.argv[3]; const cam = +process.argv[4]; const chars = (process.argv[5] || 'alex,devon,chloe,maya').split(',');
  const guitars = ['strat', 'sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass'];
  const { browser, page, errors } = await boot(port, {}, { char: chars[0], guitar: 'strat', cam });
  await page.evaluate(() => { RV.freeze(); RV.step(30); });
  const all = {};
  for (const ch of chars) {
    if (ch !== chars[0]) { await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`).click(), ch); await page.waitForTimeout(1500); }
    for (const gt of guitars) {
      await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), gt); await page.waitForTimeout(500);
      const r = await page.evaluate(({ chords, cam }) => {
        const s = __shredder.stageScene; const out = { chords: {}, thigh: {} }; RV.step(40);
        for (const [name, f] of Object.entries(chords)) { RV.hit(f); RV.step(70); const m = RV.skinFingers(); if (cam === 1) m.sight = RV.sight().deg; out.chords[name] = m; }
        if (cam === 1) { RV.hit(chords.C); RV.step(70); out.frame = RV.framing(); out.sight = RV.sight(); out.near = RV.nearScan(); }
        for (const [label, sprint, y] of [['walk', false, 1], ['run', true, 1]]) { let worst = 0, n = 0; for (let f = 0; f < 100; f++) { s.setMoveInput(0, y, sprint); s.update(1 / 60); if (f >= 28 && f % 3 === 0) { const t = RV.thigh(); if (t.mm > worst) worst = t.mm; n += t.n; } } out.thigh[label] = worst; }
        s.setMoveInput(0, 0, false); RV.step(45); s.playerZ = 1.85; s.playerX = 0;
        return out;
      }, { chords: { ...OPEN, ...POWER }, cam });
      all[`${ch}/${gt}`] = r;
      const bad = Object.entries(r.chords).filter(([, m]) => m.placements.some((p) => p.gapMm > 2.5 && !(p.f === 1 && m.held.includes('-')))).map(([n, m]) => `${n}(${Math.max(...m.placements.map((p) => p.gapMm))})`);
      const openTouched = Object.entries(r.chords).filter(([, m]) => m.open.some((o) => o.gapMm < -0.3)).map(([n, m]) => `${n}(${Math.min(...m.open.map((o) => o.gapMm))})`);
      const wr = Object.values(r.chords).map((m) => m.wristDeg); const wood = Object.entries(r.chords).filter(([, m]) => m.inWood > 0).map(([n, m]) => `${n}(${m.inWood}/${m.woodMm})`);
      console.log(tag, ch, gt, '| off-string', bad.join(' ') || '-', '| open touched', openTouched.join(' ') || '-', '| in neck', wood.join(' ') || '-', '| wrist max', Math.max(...wr), 'over65', wr.filter((w) => w > 65).length, 'over80', wr.filter((w) => w > 80).length, '| thigh walk/run mm', r.thigh.walk, r.thigh.run, cam === 1 ? `| sight ${r.sight.deg} dist ${r.sight.dist} | nut ${r.frame.nut.x},${r.frame.nut.y} lhand ${r.frame.lhand.x},${r.frame.lhand.y} pickBass ${r.frame.pickBass.x},${r.frame.pickBass.y} pickTreble ${r.frame.pickTreble.x},${r.frame.pickTreble.y} rhand ${r.frame.rhand.x},${r.frame.rhand.y} | near cut ${r.near.cut} ${JSON.stringify(r.near.who)} min ${r.near.minDepthInView} ${r.near.minWho}` : '');
    }
  }
  require('fs').writeFileSync(`${D}/b2_${tag}.json`, JSON.stringify(all));
  console.log('errors', errors.filter((e) => !/404/.test(e)).slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
