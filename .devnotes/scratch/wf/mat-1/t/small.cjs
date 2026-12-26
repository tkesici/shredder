// small.cjs URL outDir — the gate's small findings: a dock picture that is 404, and the status pill after an Enter that fails for good.
const { chromium } = require('playwright'); const fs = require('fs');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
(async () => {
  const [url, out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: GL }); const res = {};
  const revealed = (p) => p.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 300000, polling: 100 });
  { // A: thumbnail 404
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    await p.route('**/thumbs/bass.webp', (r) => r.fulfill({ status: 404, body: 'gone' }));
    await p.goto(url); await revealed(p); await p.waitForTimeout(500);
    res.thumbs = await p.evaluate(() => [...document.querySelectorAll('img[data-guitar-thumb]')].map((i) => [i.dataset.guitarThumb, getComputedStyle(i).visibility, i.naturalWidth]));
    await p.screenshot({ path: `${out}/dock_404.jpg`, type: 'jpeg', quality: 80, clip: { x: 0, y: 520, width: 1000, height: 200 } });
    await p.close();
  }
  { // B: the crowd cannot be loaded, Enter at the reveal
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    await p.route('**/crowd_woman.glb', (r) => r.abort());
    await p.goto(url); await revealed(p);
    const pill = () => p.evaluate(() => ({ text: document.getElementById('stageReadyText').textContent, dot: document.getElementById('stageReadyDot').className, button: document.getElementById('btnEnterStage').textContent.trim() }));
    res.pillAtReveal = await pill();
    await p.click('#btnEnterStage');
    await p.waitForFunction(() => /Could not/.test(document.getElementById('btnEnterStage').textContent), null, { timeout: 120000, polling: 200 });
    res.pillAfterFailure = await pill();
    await p.screenshot({ path: `${out}/enter_failed.jpg`, type: 'jpeg', quality: 80 });
    await p.close();
  }
  fs.writeFileSync(`${out}/small.json`, JSON.stringify(res, null, 1)); console.log(JSON.stringify(res));
  await b.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
