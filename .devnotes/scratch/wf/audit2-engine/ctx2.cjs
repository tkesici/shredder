// (1) WebGL context lost for 2 s during boot: does the game still reach the launch screen?
// (2) env-map contribution before/after a loss+restore on the stage (same frame, environment on vs off).
process.env.LIB5_GUITARS = 'strat'; process.env.LIB5_CHARS = 'alex';
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs');
const { chromium } = require('playwright');
const MODE = process.argv[2];
const envProbe = async (page) => page.evaluate(() => {
  const s = window.__shredder.stageScene; const r = s.engine.renderer; const c = r.domElement;
  const mean = () => { s.engine.render(s.camera, performance.now()); const cv = document.createElement('canvas'); cv.width = 160; cv.height = 100; const x = cv.getContext('2d'); x.drawImage(c, 0, 0, 160, 100); const d = x.getImageData(0, 0, 160, 100).data; let m = 0; for (let i = 0; i < d.length; i += 4) m += d[i] + d[i + 1] + d[i + 2]; return +(m / (d.length / 4) / 3).toFixed(2); };
  const env = s.scene.environment; const withEnv = mean(); s.scene.environment = null; const noEnv = mean(); s.scene.environment = env;
  return { withEnv, noEnv, diff: +(withEnv - noEnv).toFixed(2) };
});
(async () => {
  if (MODE === 'boot') {
    const init = () => {
      const t0 = performance.now(); window.__ctxlog = [];
      const iv = setInterval(() => {
        const c = document.querySelector('canvas'); if (!c || !c.__lost && performance.now() - t0 < 4000) return;
        if (!c.__lost) { const gl = c.getContext('webgl2'); const ext = gl && gl.getExtension('WEBGL_lose_context'); if (!ext) return; c.__lost = true; ext.loseContext(); window.__ctxlog.push('lost@' + Math.round(performance.now())); setTimeout(() => { ext.restoreContext(); window.__ctxlog.push('restored@' + Math.round(performance.now())); }, 2000); clearInterval(iv); }
      }, 50);
    };
    const browser = await chromium.launch({ args: L.GL_ARGS });
    const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
    const errors = []; page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' || /Context/.test(m.text())) errors.push(m.type() + ' ' + m.text().slice(0, 200)); });
    await page.addInitScript(init);
    const t0 = Date.now(); await page.goto('http://localhost:5193/');
    let ok = true;
    try { await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 150000 }); } catch (e) { ok = false; }
    const st = await page.evaluate(() => ({ log: window.__ctxlog, status: (document.querySelector('#bootStatus, .boot-status, #loadingText') || {}).textContent, body: document.body.innerText.slice(0, 300) }));
    console.log('launch screen reached', ok, 'after', Date.now() - t0, 'ms', JSON.stringify(st));
    await page.screenshot({ path: '/tmp/claude-0/s/767637191183/scratchpad/wf/audit2-engine/ctx2_boot.jpg', type: 'jpeg', quality: 80 });
    await page.waitForTimeout(8000);
    await page.screenshot({ path: '/tmp/claude-0/s/767637191183/scratchpad/wf/audit2-engine/ctx2_boot_after.jpg', type: 'jpeg', quality: 80 });
    console.log('log now', JSON.stringify(await page.evaluate(() => window.__ctxlog)));
    try { await L.enterStage(page, { cam: 2, settleMs: 2500 }); console.log('stage after boot-time loss', JSON.stringify(await envProbe(page))); await page.screenshot({ path: '/tmp/claude-0/s/767637191183/scratchpad/wf/audit2-engine/ctx2_boot_stage.jpg', type: 'jpeg', quality: 80 }); } catch (e) { console.log('enter failed', e.message.slice(0, 200)); }
    console.log('errors', JSON.stringify(errors.slice(0, 10)));
    await browser.close(); return;
  }
  const { browser, page, errors } = await L.open(5193);
  await L.enterStage(page, { cam: 2, settleMs: 1500 });
  console.log('before loss', JSON.stringify(await envProbe(page)));
  await page.evaluate(() => { window.__ext = window.__shredder.stageScene.engine.renderer.getContext().getExtension('WEBGL_lose_context'); window.__ext.loseContext(); });
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.__ext.restoreContext());
  await page.waitForTimeout(5000);
  console.log('after restore', JSON.stringify(await envProbe(page)));
  console.log('errors', JSON.stringify(errors.slice(0, 10)));
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
