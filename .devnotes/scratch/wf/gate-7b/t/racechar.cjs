// racechar.cjs URL out.json — pick Devon (not prepared), go back to Alex at once, click Enter: how long is Enter held, and by what?
const { chromium } = require('playwright'); const fs = require('fs');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
(async () => {
  const [url, out] = process.argv.slice(2);
  const b = await chromium.launch({ args: GL }); const p = await b.newPage({ viewport: { width: 960, height: 600 } });
  const errs = []; p.on('pageerror', (e) => errs.push('page ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('con ' + m.text().slice(0, 200)));
  await p.addInitScript(`window.__o = {};`); await p.addInitScript({ path: __dirname + '/probe5.js' });
  await p.goto(url);
  await p.waitForFunction(() => window.__G && window.__G.reveal !== null, null, { timeout: 300000, polling: 100 });
  const r = await p.evaluate(() => new Promise((resolve) => {
    const res = { samples: [] }; const t0 = performance.now();
    document.querySelector('[data-char="devon"]').click();
    setTimeout(() => {
      document.querySelector('[data-char="alex"]').click();
      setTimeout(() => {
        res.clickEnter = performance.now() - t0; document.getElementById('btnEnterStage').click();
        const iv = setInterval(() => {
          const busy = [...document.querySelectorAll('.is-loading')].map((e) => e.dataset.char || e.dataset.guitar || e.dataset.venue || e.id); const t = Math.round(performance.now() - t0);
          const hidden = document.getElementById('launchScreen').classList.contains('hidden');
          if (res.samples.length === 0 || JSON.stringify(res.samples[res.samples.length - 1][1]) !== JSON.stringify(busy)) res.samples.push([t, busy, document.getElementById('btnEnterStage').textContent.trim(), document.querySelector('[data-char].active') && document.querySelector('[data-char].active').dataset.char]);
          if (hidden || t > 240000) { clearInterval(iv); res.stageAfterClickMs = Math.round(performance.now() - t0 - res.clickEnter); res.hidden = hidden; resolve(res); }
        }, 100);
      }, 200);
    }, 200);
  }));
  await p.waitForTimeout(2500); await p.screenshot({ path: out.replace('.json', '.jpg'), type: 'jpeg', quality: 80, timeout: 120000 });
  r.errs = errs; fs.writeFileSync(out, JSON.stringify(r, null, 1)); console.log(JSON.stringify(r));
  await b.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
