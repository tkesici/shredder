// audit2 run 2: launch screen + layout + fatal message (port 5191). Read-only.
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs');
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/audit2-gameplay/out';
const T0 = Date.now(); const res = {};
const log = (k, v) => { res[k] = v; console.log(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${k} ${JSON.stringify(v)}`); };
(async () => {
  const { browser, page, errors, bootMs } = await L.open(5191, { width: 1100, height: 720 });
  log('bootMs', bootMs);
  // G18 launch selection state for assistive technology
  log('G18_launch_aria', await page.evaluate(() => ['[data-guitar].active', '[data-venue].active', '[data-char].active', '[data-headwear].active', '#btnPreviewLook'].map((sel) => { const el = document.querySelector(sel); return sel + ' pressed=' + el.getAttribute('aria-pressed') + ' checked=' + el.getAttribute('aria-checked') + ' current=' + el.getAttribute('aria-current') + ' selected=' + el.getAttribute('aria-selected'); })));
  // G11 inertial flick on the launch screen
  log('G11_launch_flick', await page.evaluate(async () => {
    const picks = []; let last = document.querySelector('[data-guitar].active').dataset.guitar;
    const mo = new MutationObserver(() => { const now = document.querySelector('[data-guitar].active')?.dataset.guitar; if (now && now !== last) { picks.push(now); last = now; } });
    mo.observe(document.getElementById('guitarChoiceRow'), { subtree: true, attributes: true, attributeFilter: ['class'] });
    let d = 48; const t0 = performance.now();
    for (let i = 0; i < 85; i++) { window.dispatchEvent(new WheelEvent('wheel', { deltaY: d, bubbles: true })); d *= 0.955; await new Promise((r) => setTimeout(r, 16)); }
    await new Promise((r) => setTimeout(r, 300)); mo.disconnect();
    return { ms: Math.round(performance.now() - t0), switches: picks.length, picks, loadingNow: document.querySelectorAll('.is-loading').length };
  }));
  await page.click('[data-guitar="strat"]'); await page.waitForTimeout(500);
  // G15 short viewports on the launch screen
  const rect = (sel) => page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), innerHeight]; }, sel);
  const g15 = {};
  for (const [w, h] of [[568, 320], [667, 375], [740, 360], [844, 390]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(1200); g15[`${w}x${h}`] = await rect('#btnEnterStage'); if (w === 568) await L.shot(page, `${OUT}/r2_launch_568x320.jpg`); }
  log('G15_enter_button_rect', g15);
  await page.setViewportSize({ width: 1100, height: 720 }); await page.waitForTimeout(800);
  await page.click('#btnEnterStage');
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 180000 });
  await page.waitForTimeout(500);
  // G12: toast while the drawer is open
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.evaluate(() => document.querySelector('[data-preset="lead"]').click()); await page.waitForTimeout(150);
  log('G12_toast_vs_drawer', await page.evaluate(() => ({ toastZ: getComputedStyle(document.getElementById('toastContainer')).zIndex, drawerZ: getComputedStyle(document.getElementById('rigDrawer')).zIndex, toastParentIsHud: document.getElementById('hudRoot').contains(document.getElementById('toastContainer')), text: document.getElementById('toastContainer').textContent })));
  await page.screenshot({ path: `${OUT}/r2_toast_drawer.jpg`, type: 'jpeg', quality: 80, clip: { x: 350, y: 0, width: 400, height: 120 } });
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  // Rhythm HUD on short viewports, default and first-person (aside) layouts
  await page.evaluate(() => window.__shredder.controller.setMode('rhythm'));
  const panel = () => page.evaluate(() => { const p = document.getElementById('rhythmPanel').getBoundingClientRect(); const l = document.querySelector('[data-lane="0"]').getBoundingClientRect(); const top = document.getElementById('btnHudMenu').getBoundingClientRect(); return { panel: [Math.round(p.top), Math.round(p.bottom)], lanes: [Math.round(l.top), Math.round(l.bottom)], hudButtonsBottom: Math.round(top.bottom), vh: innerHeight }; });
  const g15b = {};
  for (const cam of [0, 1]) {
    await page.evaluate((c) => window.__shredder.controller.setCameraMode(c), cam);
    for (const [w, h] of [[1100, 720], [667, 375], [568, 320]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(900); g15b[`cam${cam}_${w}x${h}`] = await panel(); if (w === 667) await L.shot(page, `${OUT}/r2_rhythm_cam${cam}_667x375.jpg`); }
  }
  log('G15_rhythm_panel', g15b);
  await page.setViewportSize({ width: 1100, height: 720 });
  // G14: phone portrait freeplay — what on-screen controls exist
  await page.evaluate(() => { const c = window.__shredder.controller; c.setMode('freeplay'); c.setCameraMode(0); });
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(900);
  log('G14_phone_freeplay', await page.evaluate(() => ({ visibleButtons: [...document.querySelectorAll('#hudRoot button')].filter((b) => b.offsetParent !== null).map((b) => b.id || b.dataset.lane || b.textContent.trim()) })));
  log('errors', errors.slice(0, 30));
  await browser.close();

  // G9: WebGL2 missing, WebGL1 present
  const b2 = await require('playwright').chromium.launch({ args: L.GL_ARGS });
  const p2 = await b2.newPage({ viewport: { width: 900, height: 600 } });
  await p2.addInitScript(() => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { if (t === 'webgl2') return null; return o.call(this, t, ...a); }; });
  await p2.goto('http://localhost:5191/');
  await p2.waitForFunction(() => !document.getElementById('fatalError').classList.contains('hidden'), null, { timeout: 120000 }).catch(() => {});
  log('G9_no_webgl2', await p2.evaluate(() => ({ shown: !document.getElementById('fatalError').classList.contains('hidden'), text: document.getElementById('fatalErrorDetail').textContent })));
  await b2.close();
  fs.writeFileSync(`${OUT}/run2.json`, JSON.stringify(res, null, 1));
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });
