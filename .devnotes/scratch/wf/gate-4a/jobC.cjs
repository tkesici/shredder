// Scope 3: characters x guitars at the resting gaze, one chord and one strum each; headwear and shades.
const L = require('./g.cjs');
const SETS = { alex: { headwear: 'cap' }, devon: { headwear: 'beanie', shades: true }, chloe: { headwear: 'swept' }, maya: { headwear: 'none', shades: true } };
const GUITARS = ['strat', 'sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass'];
(async () => {
  let browser = null;
  for (const char of process.argv.slice(2)) {
    const o = await L.open(5178, { width: 640, height: 400, browser }); browser = o.browser; const page = o.page;
    L.log(char, 'boot', o.bootMs);
    await L.enter(page, { char, ...SETS[char] });
    await page.keyboard.press('KeyV'); await L.settled(page);
    for (const g of GUITARS) {
      await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), g);
      await L.step(page, 8);
      await page.keyboard.press('KeyK'); await L.step(page, 6);
      await L.cap(page, 1, `${char}_${g}_chord`, 'C');
      const h = await L.hands(page);
      await L.arm(page, 4, `${char}_${g}_strum`); await page.keyboard.press('Space'); await L.collect(page, 'C');
      const inView = (p) => p && Math.abs(p[0]) <= 1 && Math.abs(p[1]) <= 1;
      L.log(char, g, { L: h.LeftHand, R: h.RightHand, pick: h.pick, Lin: inView(h.LeftHand), Rin: inView(h.RightHand), pickIn: inView(h.pick), held: h.held, fing: h.fing, pitch: h.pitch, rig: h.rig });
    }
    await page.evaluate(() => document.querySelector('[data-stage-guitar="strat"]').click()); await L.step(page, 6);
    await L.look(page, 0, -340); await L.step(page, 2); await L.cap(page, 1, `${char}_level`, 'C');
    await L.look(page, 0, -200); await L.step(page, 2); await L.cap(page, 1, `${char}_up`, 'C');
    await L.look(page, 0, 700); await L.step(page, 2); await L.cap(page, 1, `${char}_down`, 'C');
    await page.keyboard.down('KeyW'); await L.step(page, 3); await L.cap(page, 2, `${char}_down_walk`, 'C'); await page.keyboard.up('KeyW');
    L.log(char, 'errors', o.errors.filter((e) => !/ReadPixels/.test(e)));
    await page.close();
  }
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
