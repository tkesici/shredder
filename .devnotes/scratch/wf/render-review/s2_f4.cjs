// s2_f4.cjs <outdir> — spot-check of F4 (horizontal AO bands on the deck): Front view, same frame with AO on and off, row medians of the ratio.
const { R, det, freezeAll, save } = require('./s2_lib.cjs');
const fs = require('fs');
const out = process.argv[2];
(async () => {
  const { browser, page, errors } = await R.open(5192, { spy: false });
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 2, settleMs: 300 });
  await freezeAll(page);
  await det(page, null, { elapsed: 40, steps: 90, palette: 0, noImage: true, stats: false });
  const res = await page.evaluate(() => {
    const s = window.__shredder.stageScene; const e = s.engine; const rig = s.lightRig; const look = e.post.look;
    const c = document.createElement('canvas'); const ctx = c.getContext('2d', { willReadFrequently: true });
    const grab = () => { const src = e.renderer.domElement; c.width = src.width; c.height = src.height; ctx.drawImage(src, 0, 0); return ctx.getImageData(0, 0, c.width, c.height); };
    const frame = (ao) => { e.setFilmLook({ ...look, grain: 0, ambientOcclusion: ao }); s.hype = 0.3; s.beatPulse = 0; s.update(0); rig.key.shadow.needsUpdate = true; rig.followSpot.shadow.needsUpdate = true; s.cullCrowd(); e.render(s.camera, performance.now()); return grab(); };
    const on = frame(look.ambientOcclusion); const off = frame(0); e.setFilmLook(look);
    const W = on.width, H = on.height; const rows = [];
    const o = ctx.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      const ratios = [];
      for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; const a = on.data[i] + on.data[i + 1] + on.data[i + 2]; const b = off.data[i] + off.data[i + 1] + off.data[i + 2]; const r = b > 60 ? a / b : 1; if (b > 60) ratios.push(r); const v = Math.max(0, Math.min(255, (r - 0.5) * 510)); o.data[i] = o.data[i + 1] = o.data[i + 2] = v; o.data[i + 3] = 255; }
      ratios.sort((p, q) => p - q); rows.push(ratios.length > 200 ? +ratios[ratios.length >> 1].toFixed(3) : null);
    }
    ctx.putImageData(o, 0, 0);
    return { rows, pic: c.toDataURL('image/png') };
  });
  save(`${out}/f4_ao_ratio.png`, res.pic);
  const rows = res.rows; const bands = [];
  for (let y = 360; y < rows.length - 4; y++) { if (rows[y] === null) continue; const nb = [rows[y - 4], rows[y + 4]].filter((v) => v !== null); if (nb.length === 2 && rows[y] < Math.min(...nb) - 0.04) bands.push([y, rows[y], nb]); }
  console.log('rows 436-446:', rows.slice(436, 447).join(' ')); console.log('rows 510-526:', rows.slice(510, 527).join(' '));
  console.log('min row median 360..599:', Math.min(...rows.slice(360).filter((v) => v !== null)), 'band rows (dip > 0.04 below both rows 4 away):', JSON.stringify(bands.slice(0, 20)));
  fs.writeFileSync(`${out}/f4.json`, JSON.stringify({ rows, bands, errors }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
