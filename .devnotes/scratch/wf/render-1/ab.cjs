// usage: node ab.cjs <port> <outDir> <quality|-> <venue> <view names> <label=js;label=js...>
// Same views rendered under several engine settings in one session (A/B without re-booting).
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/rl.cjs');
const V = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/viewdefs.cjs');
(async () => {
  const [port, out, quality, venue, names, variants] = process.argv.slice(2);
  const { browser, page, errors } = await R.open(+port, { quality: quality !== '-' ? quality : null });
  await R.enterStage(page, { char: 'alex', guitar: 'strat', venue, cam: 2, settleMs: 2500 });
  for (const variant of variants.split(';')) {
    const [label, ...js] = variant.split('=');
    await page.evaluate(js.join('='));
    for (const name of names.split(',')) await R.view(page, `${out}/${name}_${label}.jpg`, V[name]);
  }
  console.log(JSON.stringify({ errors: errors.filter((e) => !/ReadPixels/.test(e)) }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
