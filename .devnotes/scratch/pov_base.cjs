const { chromium } = require('playwright');
const out = process.argv[2] || 'base'; const guitar = process.argv[3] || 'strat'; const char = process.argv[4] || 'alex';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
  const errs = []; page.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console.error ' + m.text()); });
  const t0 = Date.now();
  await page.goto('http://localhost:5173/');
  await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 240000 });
  console.log('launch ready ms', Date.now() - t0);
  await page.click(`[data-char="${char}"]`);
  await page.click('#btnEnterStage');
  await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), guitar);
  await page.evaluate(() => document.querySelector('[data-cam="1"]').click());
  await page.waitForTimeout(1500);
  const chords = [['E','KeyY'],['Em','KeyU'],['A','KeyI'],['Am','KeyP'],['D','KeyR'],['Dm','KeyT'],['G','KeyJ'],['C','KeyK'],['F','KeyL'],['B7','KeyN']];
  for (const pitch of [-0.05, -0.6]) {
    await page.evaluate((p) => { window.__shredder.stageScene.lookPitch = p; }, pitch);
    for (const [name, code] of chords) {
      await page.keyboard.press(code); await page.waitForTimeout(700);
      await page.screenshot({ path: `${out}/${char}_${guitar}_${pitch < -0.3 ? 'down' : 'fwd'}_${name}.jpg`, type: 'jpeg', quality: 85 });
    }
  }
  if (errs.length) console.log(errs.slice(0, 10).join('\n'));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
