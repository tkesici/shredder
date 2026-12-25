// Plain first-person screenshots as the player sees them (works on the baseline too).
// node pov_shots.cjs PORT outDir char "guitar1,guitar2" "pitch1,pitch2" [chordKeys csv, e.g. KeyL,KeyJ]
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const port = +process.argv[2]; const outDir = process.argv[3]; const char = process.argv[4]; const guitars = process.argv[5].split(','); const pitches = process.argv[6].split(',').map(Number); const keys = (process.argv[7] || 'KeyL').split(',');
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char, guitar: guitars[0], cam: 1, settleMs: 1500 });
  for (const g of guitars) {
    await L.setGuitar(page, g, 600);
    for (const key of keys) {
      await page.keyboard.press(key); await page.keyboard.press('Space');
      for (const pitch of pitches) {
        await page.evaluate((p) => { window.__shredder.stageScene.lookPitch = p; }, pitch);
        await page.waitForTimeout(2500);
        await L.shot(page, `${outDir}/${char}_${g}_${key}_p${Math.round(-pitch * 100)}.jpg`);
      }
    }
  }
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)).slice(0, 3));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
