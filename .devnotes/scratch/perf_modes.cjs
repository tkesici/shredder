// Per-mode renderer.info + program inventory. usage: node perf_modes.cjs [--adaptive]
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push('console.error ' + m.text()); });
  await page.addInitScript(() => {
    window.__long = [];
    new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] });
  });
  const t0 = Date.now();
  await page.goto('http://localhost:5173/');
  await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 100000 });
  console.log('launch visible after', Date.now() - t0, 'ms; boot longtasks', JSON.stringify(await page.evaluate(() => window.__long)));
  const sample = async (label, frames = 6) => {
    const r = await page.evaluate(async (frames) => {
      const s = window.__shredder.stageScene; const r = s.engine.renderer; const info = r.info;
      const raf = () => new Promise(res => requestAnimationFrame(res));
      await raf(); await raf();
      const p0 = info.programs.length; window.__long.length = 0;
      info.autoReset = false; info.reset(); const tA = performance.now();
      for (let i = 0; i < frames; i++) await raf();
      const dt = (performance.now() - tA) / frames;
      const out = { calls: Math.round(info.render.calls / frames), tris: Math.round(info.render.triangles / frames), programs: info.programs.length, newPrograms: info.programs.length - p0, textures: info.memory.textures, geometries: info.memory.geometries, frameMs: Math.round(dt), pr: r.getPixelRatio(), long: window.__long.map(l => l[1]) };
      info.autoReset = true; return out;
    }, frames);
    console.log(label.padEnd(22), JSON.stringify(r));
  };
  const progs = () => page.evaluate(() => window.__shredder.stageScene.engine.renderer.info.programs.length);
  await sample('launch look');
  await page.click('#btnPreviewGuitar'); await sample('launch guitar');
  await page.click('#btnPreviewLook');
  let p = await progs();
  for (const v of ['club', 'festival', 'hall']) { await page.click(`[data-venue="${v}"]`); await sample('venue ' + v, 3); }
  for (const c of ['devon', 'chloe', 'maya', 'alex']) { await page.click(`[data-char="${c}"]`); await sample('char ' + c, 3); }
  for (const g of ['sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass', 'strat']) { await page.click(`[data-guitar="${g}"]`); await sample('guitar ' + g, 3); }
  await page.click('[data-headwear="beanie"]').catch(()=>{}); await page.click('#btnToggleShades').catch(()=>{}); await sample('beanie+shades', 3);
  console.log('programs before/after launch interactions', p, await progs());
  await page.click('#btnEnterStage'); await sample('TPS (first frames)', 3); await sample('TPS');
  await page.evaluate(() => document.querySelector('[data-cam="1"]').click()); await sample('POV (first frames)', 3); await sample('POV');
  await page.evaluate(() => { window.__shredder.stageScene.lookYaw = Math.PI; }); await sample('POV look back', 3);
  await page.evaluate(() => { window.__shredder.stageScene.lookYaw = 0; });
  await page.evaluate(() => document.querySelector('[data-cam="2"]').click()); await sample('Front');
  await page.evaluate(() => document.querySelector('[data-cam="3"]').click()); await sample('Arena');
  await page.evaluate(() => document.querySelector('[data-cam="0"]').click());
  await page.keyboard.press('Space'); await sample('TPS strum', 3);
  console.log('final programs', await progs());
  if (process.argv.includes('--keys')) {
    const keys = await page.evaluate(() => window.__shredder.stageScene.engine.renderer.info.programs.map(p => `${p.name}|${p.type}|used=${p.usedTimes}|${p.cacheKey.length}`));
    console.log(keys.join('\n'));
  }
  if (errs.length) console.log(errs.slice(0, 20).join('\n'));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
