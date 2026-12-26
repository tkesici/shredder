// node tour.cjs <url> <out.json> <mode: patient|eager> <char> [tierSwitch]
// Enters the stage and walks through 3 venues x 4 cameras and 7 guitars, logging every createProgram/linkProgram/compileShader
// with: inside an animation frame? a busy state on show? Reports those after stage entry.
const { chromium } = require('playwright'); const fs = require('fs');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const [url, out, mode, char, tierSwitch] = process.argv.slice(2);
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = []; const reqs = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error ' + m.text().slice(0, 300)); });
  page.on('request', (r) => reqs.push([Date.now(), r.url().replace(/^https?:\/\/[^/]+/, '')]));
  await page.addInitScript(`window.__probeOpts = {};`);
  await page.addInitScript({ path: __dirname + '/probe.js' });
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__P && window.__P.reveal !== null, null, { timeout: 400000, polling: 100 });
  const mark = (n) => page.evaluate((n) => performance.getEntriesByName('shredder:' + n).length > 0, n);
  if (char !== 'alex') await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`).click(), char);
  if (mode === 'patient') {
    await page.waitForFunction(() => performance.getEntriesByName('shredder:background-idle').length > 0, null, { timeout: 300000, polling: 250 });
    await page.waitForFunction(() => !document.querySelector('.is-loading'), null, { timeout: 120000, polling: 250 });
  }
  const tEnter = Date.now();
  await page.evaluate(() => document.getElementById('btnEnterStage').click());
  await page.waitForFunction(() => window.__P.stagePainted !== null, null, { timeout: 200000, polling: 100 });
  const steps = [];
  const frames = (n) => page.evaluate((n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const step = async (label, fn) => {
    await page.evaluate((l) => { window.__P.label = l; }, label);
    const t = Date.now(); await fn();
    // let a busy state finish, then draw three frames with the result on show
    await page.waitForFunction(() => !document.querySelector('.is-loading'), null, { timeout: 180000, polling: 100 });
    await frames(3);
    steps.push([label, Date.now() - t]);
  };
  const click = (sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) throw new Error('no ' + s); el.click(); }, sel);
  for (const venue of (process.env.TOUR_VENUES || 'hall,club,festival').split(',')) {
    await step('venue:' + venue, () => click(`[data-stage-venue="${venue}"]`));
    for (const cam of [0, 1, 2, 3]) await step(`cam:${venue}:${cam}`, () => click(`[data-cam="${cam}"]`));
  }
  await step('cam:0', () => click('[data-cam="0"]'));
  for (const g of (process.env.TOUR_GUITARS || 'sunburst,ibanez,acoustic,12string,classical,bass,strat').split(',')) {
    await step('guitar:' + g, () => click(`[data-stage-guitar="${g}"]`));
    if (g === 'ibanez' || g === 'bass') await step('pov:' + g, async () => { await click('[data-cam="1"]'); await frames(2); await click('[data-cam="0"]'); });
  }
  if (tierSwitch) {
    for (const tier of ['minimal', 'reduced', 'full']) await step('tier:' + tier, () => page.evaluate((t) => window.__shredder.stageScene.engine.setQualityTier(t), tier));
    for (const cam of [1, 2, 3, 0]) await step(`cam-after-tiers:${cam}`, () => click(`[data-cam="${cam}"]`));
  }
  // play a few chords and strum, walk
  await step('play', async () => { for (const k of ['KeyY', 'Space', 'KeyU', 'Space', 'KeyD', 'KeyA']) { await page.keyboard.down(k); await page.waitForTimeout(120); await page.keyboard.up(k); } });
  const P = await page.evaluate(() => ({ gl: window.__P.gl, counts: window.__P.counts, stage: window.__P.stage, long: window.__P.long, tex: window.__P.tex, marks: performance.getEntriesByType('mark').map((m) => [m.name, Math.round(m.startTime)]) }));
  const after = P.gl.filter((g) => g[4]);
  const bad = after.filter((g) => g[2] || !g[3]); // inside a frame, or no busy state on show
  const byLabel = {}; for (const g of after) { const k = `${g[5]}|${g[1]}|raf=${g[2]}|busy=${g[3]}`; byLabel[k] = (byLabel[k] || 0) + 1; }
  const stageReqs = reqs.filter((r) => r[0] > tEnter && !/^(data|blob):/.test(r[1])).map((r) => r[1]);
  fs.writeFileSync(out, JSON.stringify({ url, mode, char, errors, P, steps, stageReqs }));
  console.log(JSON.stringify({ url, mode, char, programsTotal: P.counts.createProgram - P.counts.deleteProgram, created: P.counts.createProgram, afterStage: after.length, bad: bad.length, byLabel, stageReqs, errors: errors.slice(0, 5), slowSteps: steps.filter((s) => s[1] > 8000), tex: P.tex }));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
