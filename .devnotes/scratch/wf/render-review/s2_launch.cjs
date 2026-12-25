// s2_launch.cjs <port> <outdir> <w> <h> [query]  — page screenshots (HUD included): boot spinner at several progress values,
// launch screen in both preview modes, stage + rhythm highway in TPS/POV. Works on baseline and trunk.
const { chromium } = require('playwright');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs');
const [port, out, W, H, query = ''] = [+process.argv[2], process.argv[3], +process.argv[4], +process.argv[5], process.argv[6]];
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /WebGL|GL_|INVALID|THREE/i.test(m.text()))) errors.push(m.type() + ' ' + m.text().slice(0, 300)); });
  const shot = (name) => page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 90, timeout: 120000 });
  const log = { port, W, H, query, spinner: [] };
  const t0 = Date.now();
  await page.goto(`http://localhost:${port}/${query ? '?' + query : ''}`);
  // Spinner: one screenshot each time the percentage has passed the next threshold
  const thresholds = [1, 15, 35, 55, 75, 92];
  let next = 0;
  for (;;) {
    const st = await page.evaluate(() => {
      const pct = document.getElementById('bootLoaderPct'); const boot = document.getElementById('bootLoaderScreen'); const launch = document.getElementById('launchScreen');
      return { pct: pct ? (parseFloat((pct.textContent.match(/(\d+)%/) || [0, 0])[1]) || 0) : -1, bootHidden: !boot || boot.classList.contains('hidden') || getComputedStyle(boot).display === 'none', launch: launch && !launch.classList.contains('hidden') && !!window.__shredder };
    });
    if (st.launch) break;
    if (next < thresholds.length && st.pct >= thresholds[next]) {
      while (next < thresholds.length && st.pct >= thresholds[next]) next++;
      const name = `spin_${String(log.spinner.length).padStart(2, '0')}`;
      await shot(name);
      log.spinner.push({ name, pct: st.pct, t: Date.now() - t0 });
    }
    await page.waitForTimeout(120);
    if (Date.now() - t0 > 240000) throw new Error('boot timeout');
  }
  log.bootMs = Date.now() - t0;
  await page.waitForFunction(() => [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled), null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  await shot('launch_look');
  if (process.env.SPIN_ONLY) { log.errors = errors; fs.writeFileSync(`${out}/log_spin.json`, JSON.stringify(log, null, 1)); console.log(JSON.stringify(log)); await browser.close(); return; }
  log.tier = await page.evaluate(() => window.__shredder.stageScene.engine.qualityTier || 'baseline');
  const tabs = await page.isVisible('#btnPreviewGuitar'); log.previewTabsVisible = tabs;
  const click = (sel) => page.evaluate((q) => { const el = document.querySelector(q); if (el) el.click(); }, sel);
  await click('#btnPreviewGuitar'); await page.waitForTimeout(1500); await shot('launch_guitar');
  await click('[data-venue="festival"]'); await page.waitForTimeout(2500); await shot('launch_guitar_festival');
  await click('#btnPreviewLook'); await page.waitForTimeout(1500); await shot('launch_look_festival');
  await click('[data-venue="hall"]'); await page.waitForTimeout(1500);
  log.thumbs = await page.evaluate(() => { const s = window.__shredder.stageScene; return s.thumbSlots.map((t) => ({ on: t.onScreen, v: [t.viewport.x, t.viewport.y, t.viewport.z, t.viewport.w].map((x) => Math.round(x)) })); });
  // Into the stage: freeplay TPS, then rhythm mode with a song running, TPS and POV
  await click('[data-char="alex"]'); await page.waitForTimeout(300);
  await click('#btnEnterStage');
  await page.waitForTimeout(1500);
  await shot('stage_tps_freeplay');
  await click('#btnHudMode'); await page.waitForTimeout(400);
  await click('#btnStartSong'); await page.waitForTimeout(6000);
  await shot('rhythm_tps_hall');
  await page.evaluate(() => document.querySelector('[data-cam="1"]').click()); await page.waitForTimeout(2500);
  await shot('rhythm_pov_hall');
  await page.evaluate(() => document.querySelector('[data-stage-venue="festival"]').click()); await page.waitForTimeout(3000);
  await shot('rhythm_pov_festival');
  await page.evaluate(() => document.querySelector('[data-cam="0"]').click()); await page.waitForTimeout(2500);
  await shot('rhythm_tps_festival');
  await page.evaluate(() => document.querySelector('[data-stage-venue="club"]').click()); await page.waitForTimeout(3000);
  await shot('rhythm_tps_club');
  log.canvas = await page.evaluate(() => { const c = window.__shredder.stageScene.engine.renderer.domElement; const h = document.getElementById('rhythmCanvas').getBoundingClientRect(); return { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight, highway: [h.left, h.top, h.width, h.height].map(Math.round) }; });
  log.errors = errors;
  fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log(JSON.stringify(log));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
