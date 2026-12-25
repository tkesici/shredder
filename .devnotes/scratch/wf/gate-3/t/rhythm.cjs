// rhythm.cjs <port> <outdir> — rhythm mode with a song running, as the player sees it (HUD and note highway), third and first person, hall and festival.
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const [port, out] = [+process.argv[2], process.argv[3]];
(async () => {
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 800 });
  await page.click('#btnHudMode'); await page.waitForTimeout(400);
  await page.click('#btnStartSong'); await page.waitForTimeout(7000);
  await L.shot(page, `${out}/rhythm_hall_tps.jpg`);
  await L.setCam(page, 1, 2500); await L.shot(page, `${out}/rhythm_hall_pov.jpg`);
  await page.evaluate(() => document.querySelector('[data-stage-venue="festival"]').click());
  await page.waitForFunction(() => window.__shredder.stageScene.activeVenueId === 'festival', null, { timeout: 120000 });
  await page.waitForTimeout(2500); await L.shot(page, `${out}/rhythm_festival_pov.jpg`);
  await L.setCam(page, 0, 2500); await L.shot(page, `${out}/rhythm_festival_tps.jpg`);
  console.log(JSON.stringify({ port, errors, playing: await page.evaluate(() => window.__shredder.controller.rhythmPlaying) }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
