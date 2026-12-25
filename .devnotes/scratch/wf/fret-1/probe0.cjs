const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors, bootMs } = await openHarness(+process.argv[2] || 5181);
  console.log('bootMs', bootMs);
  const info = await page.evaluate(() => {
    const H = window.H; const out = {};
    out.guitars = [...H.assets.allGuitars.keys()];
    out.chars = [...H.assets.allCharacters.keys()];
    out.threeUrl = H.threeUrl;
    return out;
  });
  console.log(JSON.stringify(info), errors);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
