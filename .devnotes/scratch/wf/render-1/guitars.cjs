// usage: node guitars.cjs <port> <outDir> [venue=hall]  -> every guitar from the front, every character wide, plus the launch screen
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/rl.cjs');
const V = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/viewdefs.cjs');
(async () => {
  const [port, out, venue = 'hall'] = process.argv.slice(2);
  const { browser, page, errors } = await R.open(+port, {});
  await page.waitForFunction(() => [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled), null, { timeout: 180000 });
  await page.waitForTimeout(800);
  await R.shot(page, `${out}/launch_look.jpg`);
  await page.click('#btnPreviewGuitar'); await page.waitForTimeout(1500); await R.shot(page, `${out}/launch_guitar.jpg`);
  await page.click('#btnPreviewLook');
  await R.enterStage(page, { char: 'alex', guitar: 'strat', venue, cam: 2, settleMs: 1500 });
  for (const g of ['strat', 'sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass']) {
    await R.setGuitar(page, g, 1100);
    await R.view(page, `${out}/g_${g}.jpg`, { rel: true, pos: [0.25, 1.25, 1.7], target: [0.05, 1.08, 0.1], fov: 34 });
  }
  await R.setGuitar(page, 'strat', 600);
  for (const c of ['devon', 'chloe', 'maya', 'alex']) {
    await page.evaluate((id) => document.querySelector(`[data-char="${id}"]`).click(), c);
    await page.waitForTimeout(1500);
    await R.view(page, `${out}/c_${c}.jpg`, V.front_lead);
  }
  console.log(JSON.stringify({ inv: await R.inventory(page), errors: errors.filter((e) => !/ReadPixels/.test(e)) }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
