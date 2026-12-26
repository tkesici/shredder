// Headwear and shades in first person: near scan and what of the head is in view, per character; pictures.
const { L, boot, save, OPEN, D } = require('./lib2.cjs');
(async () => {
  const port = +process.argv[2]; const chars = (process.argv[3] || 'alex,devon,chloe,maya').split(','); const out = `${D}/b3`;
  const { browser, page, errors } = await boot(port, {}, { char: chars[0], guitar: 'strat', cam: 1 });
  await page.evaluate(() => { RV.freeze(); RV.step(30); });
  for (const ch of chars) {
    if (ch !== chars[0]) { await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`).click(), ch); await page.waitForTimeout(1500); }
    for (const hw of ['none', 'swept', 'beanie', 'cap', 'cap+shades', 'none+shades']) {
      const [h, sh] = hw.split('+');
      await page.evaluate(({ h, sh }) => { document.querySelector(`[data-headwear="${h}"]`).click(); const b = document.getElementById('btnToggleShades'); if (b.classList.contains('active') !== !!sh) b.click(); }, { h, sh });
      await page.waitForTimeout(300);
      const r = await page.evaluate((pic) => {
        const s = __shredder.stageScene; const rad = Math.PI / 180; const out = { rows: [], imgs: {} };
        const scan = (label) => { const n = RV.nearScan(); const head = Object.entries(n.seen).filter(([k]) => !/GUITAR|STRAP|PICK/.test(k)); out.rows.push(`${label}: cut ${n.cut} ${JSON.stringify(n.who)} min ${n.minDepthInView} ${n.minWho} seen ${JSON.stringify(Object.fromEntries(head))}`); };
        for (const p of [25, 0, -46, -65]) { s.lookPitch = p * rad; RV.step(12); scan('idle p' + p); if (pic && (p === 25 || p === 0)) out.imgs['p' + p] = RV.grab(0.8); }
        for (const [label, sprint] of [['walk', false], ['run', true]]) for (const p of [25, -10, -46]) { s.lookPitch = p * rad; let cut = 0, min = 9, who = '', seen = {}; for (let f = 0; f < 60; f++) { s.setMoveInput(0, 1, sprint); s.update(1 / 60); if (f > 20 && f % 5 === 0) { const n = RV.nearScan(); cut += n.cut; if (n.minDepthInView < min) { min = n.minDepthInView; who = n.minWho; } for (const k in n.seen) if (!/GUITAR|STRAP|PICK/.test(k)) seen[k] = Math.max(seen[k] || 0, n.seen[k]); } } out.rows.push(`${label} p${p}: cut ${cut} min ${min} ${who} seen ${JSON.stringify(seen)}`); }
        s.setMoveInput(0, 0, false); RV.step(40); s.triggerRockJump([0, 0, 1, 2, 2, 0]); let cut = 0, min = 9, who = ''; for (let f = 0; f < 60; f++) { s.update(1 / 60); if (f % 4 === 0) { const n = RV.nearScan(); cut += n.cut; if (n.minDepthInView < min) { min = n.minDepthInView; who = n.minWho; } } } out.rows.push(`jump p-46: cut ${cut} min ${min} ${who}`);
        s.playerZ = 1.85; s.playerX = 0; s.lookPitch = -46 * rad; RV.step(30);
        return out;
      }, hw === 'cap' || hw === 'cap+shades' || hw === 'swept' || (hw === 'none' && ch !== 'alex'));
      for (const row of r.rows) console.log(ch, hw, row);
      for (const [k, v] of Object.entries(r.imgs)) save(`${out}/${ch}_${hw}_${k}.jpg`, v);
    }
    await page.evaluate(() => { document.querySelector('[data-headwear="none"]').click(); const b = document.getElementById('btnToggleShades'); if (b.classList.contains('active')) b.click(); });
  }
  console.log('errors', errors.filter((e) => !/404/.test(e)).slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
