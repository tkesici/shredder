// In-game check: first person + third-person close-ups for a list of chords.
// usage: node game_pov.cjs PORT outDir char guitar [bank=open|power|both]
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const port = +process.argv[2] || 5181, out = process.argv[3], char = process.argv[4] || 'alex', guitar = process.argv[5] || 'strat', bank = process.argv[6] || 'open';
const KEYS = ['KeyY', 'KeyU', 'KeyI', 'KeyP', 'KeyR', 'KeyT', 'KeyJ', 'KeyK', 'KeyL', 'KeyN'];
const OPEN = ['E', 'Em', 'A', 'Am', 'D', 'Dm', 'G', 'C', 'F', 'B7'], POWER = ['E5', 'F5', 'Fs5', 'G5', 'A5', 'B5', 'C5', 'D5', 'E5High', 'G5High'];
(async () => {
  const { browser, page, errors, bootMs } = await L.open(port);
  console.log('boot ms', bootMs);
  await L.enterStage(page, { char, guitar, cam: 1 });
  await page.evaluate(() => { window.__shredder.stageScene.lookPitch = -0.6; });
  const banks = bank === 'both' ? ['open', 'power'] : [bank];
  let current = 'open';
  for (const b of banks) {
    if (b !== current) { await page.evaluate(() => window.__shredder.controller.toggleChordBank()); current = b; }
    const names = b === 'open' ? OPEN : POWER;
    for (let i = 0; i < 10; i++) {
      await L.setCam(page, 1, 100);
      await page.keyboard.press(KEYS[i]); await page.waitForTimeout(600);
      await L.shot(page, `${out}/${char}_${guitar}_${names[i]}_pov.jpg`);
      await L.renderFrom(page, `${out}/${char}_${guitar}_${names[i]}_lh.jpg`, { bone: 'LeftHand', pos: [0.18, 0.12, 0.42], fov: 22 });
    }
  }
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)).slice(0, 8).join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
