// Is the watched hold the same whether it is worked out in setCharacter (fresh clone, bind pose) or later?
const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(5187, { chars: ['alex', 'devon', 'chloe', 'maya'] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(() => {
    const H = window.H, M = window.M, T = H.THREE; const res = [];
    const ctx = M.make('alex', 'strat'); const gc = ctx.gc; M.step(ctx, 10);
    const show = (label) => { const h = gc.watched(gc.guitarSpec); const e = new T.Euler().setFromQuaternion(h.wear.attitude, 'ZYX'); res.push(`${label}: tip ${e.x.toFixed(3)} gaze ${(h.gaze.pitch * 180 / Math.PI).toFixed(1)} ${(h.gaze.turn * 180 / Math.PI).toFixed(1)}`); };
    gc.setFirstPerson(true); M.step(ctx, 30); show('alex first use (animated)');
    for (const c of ['devon', 'alex', 'chloe', 'maya', 'alex']) {
      gc.setCharacter(H.assets.getCharacterSync(c), { charId: c, hairColor: "natural", outfitColor: "natural", headwear: "none", eyewear: "none" });
      show(c + ' in setCharacter'); M.step(ctx, 30); gc.watchedHolds.clear(); show(c + ' later');
    }
    return res;
  });
  console.log(out.join('\n')); console.log(errors.filter((e) => !/404/.test(e)).slice(0, 3));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
