// Production-build check without dev hooks: boot, launch screen, enter the stage, play chords in every camera.
// usage: node prodcheck.cjs URL outDir
const { chromium } = require('playwright'); const fs = require('fs');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
(async () => {
  const url = process.argv[2], out = process.argv[3]; fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: GL });
  const p = await b.newPage({ viewport: { width: 960, height: 600 } });
  const e = [];
  p.on('pageerror', (x) => e.push('page ' + x.message));
  p.on('console', (m) => m.type() === 'error' && e.push('con ' + m.text().slice(0, 200)));
  p.on('response', (r) => r.status() >= 400 && e.push(r.status() + ' ' + r.url()));
  p.on('requestfailed', (r) => e.push('fail ' + r.url() + ' ' + (r.failure() || {}).errorText));
  const t0 = Date.now();
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => { const l = document.getElementById('launchScreen'); return l && !l.classList.contains('hidden'); }, null, { timeout: 300000 });
  const bootMs = Date.now() - t0;
  await p.waitForTimeout(1500); await p.screenshot({ path: out + '/1_launch.jpg', type: 'jpeg', quality: 85, timeout: 120000 });
  await p.waitForFunction(() => [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled), null, { timeout: 180000 });
  await p.click('#btnEnterStage'); await p.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 180000 }); await p.waitForTimeout(3000);
  const shots = [['0', 'KeyK', '2_tps_C'], ['1', 'KeyL', '3_pov_F'], ['2', 'KeyJ', '4_front_G'], ['3', 'KeyY', '5_arena_E']];
  for (const [cam, key, name] of shots) {
    await p.evaluate((c) => document.querySelector(`[data-cam="${c}"]`).click(), cam); await p.waitForTimeout(1500);
    await p.keyboard.press(key); await p.waitForTimeout(200); await p.keyboard.press('Space'); await p.waitForTimeout(1200);
    await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 85, timeout: 120000 });
  }
  for (const v of ['club', 'festival']) {
    await p.evaluate((v) => { const el = document.querySelector(`[data-stage-venue="${v}"]`); if (el) el.click(); }, v); await p.waitForTimeout(300); await p.waitForFunction(() => !document.querySelector('.is-loading'), null, { timeout: 240000 }); await p.waitForTimeout(3500);
    await p.screenshot({ path: `${out}/6_${v}.jpg`, type: 'jpeg', quality: 85, timeout: 120000 });
  }
  const scripts = await p.evaluate(() => [...document.scripts].map((s) => s.src.split('/').pop()).filter(Boolean));
  console.log(JSON.stringify({ url, bootMs, scripts, errors: e }));
  await b.close();
})().catch((x) => { console.error('FAILED', x); process.exit(1); });
