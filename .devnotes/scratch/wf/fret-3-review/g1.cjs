// Dense near-plane scan while moving, no headwear: characters x guitars x walk/run x steep pitches, every second frame.
const { L, boot, save, OPEN, D } = require('./lib2.cjs');
(async () => {
  const port = +process.argv[2];
  const { browser, page, errors } = await boot(port, {}, { char: 'alex', guitar: 'strat', cam: 1 });
  await page.evaluate(() => { RV.freeze(); RV.step(30); });
  let pics = 0;
  for (const ch of ['alex', 'devon', 'chloe', 'maya']) {
    if (ch !== 'alex') { await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`).click(), ch); await page.waitForTimeout(1500); }
    for (const gt of ['strat', 'acoustic', 'bass']) {
      await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), gt); await page.waitForTimeout(400);
      const r = await page.evaluate((wantPic) => {
        const s = __shredder.stageScene; const rad = Math.PI / 180; const rows = []; let pic = null; RV.step(30);
        for (const [label, x, y, sprint] of [['walk', 0, 1, false], ['run', 0, 1, true], ['strafe run', 1, 0, true]]) for (const p of [-65, -55, -46, -30]) { s.lookPitch = p * rad; let cut = 0, n = 0, who = {}, min = 9, mw = ''; for (let f = 0; f < 76; f++) { s.setMoveInput(x, y, sprint); s.update(1 / 60); if (f > 16 && f % 2 === 0) { const q = RV.nearScan(); n++; if (q.cut) { cut++; if (wantPic && !pic) pic = RV.grab(); } for (const k in q.who) who[k] = (who[k] || 0) + q.who[k]; if (q.minDepthInView < min) { min = q.minDepthInView; mw = q.minWho; } } } if (cut || min < 0.03) rows.push(`${label} p${p}: cut in ${cut}/${n} poses ${JSON.stringify(who)} nearest in view ${min} ${mw}`); }
        s.setMoveInput(0, 0, false); RV.step(40); s.playerZ = 1.85; s.playerX = 0;
        return { rows, pic };
      }, pics < 2);
      if (r.pic) { save(`${D}/g1_cut_${ch}_${gt}.jpg`, r.pic); pics++; }
      console.log(ch, gt, r.rows.length ? r.rows.join(' || ') : 'no cut, nothing nearer than 3 cm');
    }
  }
  console.log('errors', errors.filter((e) => !/404/.test(e)).slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
