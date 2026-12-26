// tools/lib.cjs for the trunk after the loading work (bcb6266): guitars and characters the first screen does not show are prepared in
// the background, and a pick made before its turn is applied late (the performance mark shredder:background-idle comes too early to tell).
// enterStage here picks every guitar and character once through the game's own controls and waits for each to be on the stage, so that
// later clicks apply at once, as the tools written before the merge assume. LIB5_GUITARS / LIB5_CHARS (csv) restrict what is visited.
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const ALL_G = ['strat', 'sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass']; const ALL_C = ['alex', 'devon', 'chloe', 'maya'];
async function pickGuitar(page, g) {
  await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), g);
  await page.waitForFunction((g) => { const sh = window.__shredder; return sh.assets.allGuitars.has(g) && sh.stageScene.guitarist.guitarSpec === sh.assets.allGuitars.get(g).spec && !document.querySelector('.is-loading'); }, g, { timeout: 240000 });
}
async function pickChar(page, c) {
  await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`).click(), c);
  await page.waitForFunction((c) => window.__shredder.assets.allCharacters.has(c) && !document.querySelector('.is-loading'), c, { timeout: 240000 });
  await page.waitForTimeout(700);
}
async function enterStage(page, o = {}) {
  const char = o.char || 'alex', guitar = o.guitar || 'strat'; const t0 = Date.now();
  await L.enterStage(page, o);
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden') && !document.querySelector('.is-loading'), null, { timeout: 240000 });
  const guitars = (process.env.LIB5_GUITARS ? process.env.LIB5_GUITARS.split(',') : ALL_G).filter((g) => g !== guitar);
  const chars = (process.env.LIB5_CHARS ? process.env.LIB5_CHARS.split(',') : ALL_C).filter((c) => c !== char);
  for (const g of guitars) await pickGuitar(page, g);
  for (const c of chars) await pickChar(page, c);
  if (chars.length) await pickChar(page, char);
  await pickGuitar(page, guitar);
  await page.waitForTimeout(o.settleMs || 1200);
  console.log(`[lib5] ${guitars.length} guitars and ${chars.length} characters on the stage once, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
module.exports = Object.assign({}, L, { enterStage, pickGuitar, pickChar });
