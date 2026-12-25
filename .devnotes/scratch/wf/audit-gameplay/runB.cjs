// Run B: launch-screen and HUD layout at small viewports, wheel inertia, launch aria, WebGL1-only fatal message.
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs');
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/audit-gameplay/out';
const T0 = Date.now();
const res = {};
const log = (k, v) => { res[k] = v; console.log(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${k} ${JSON.stringify(v)}`); };
(async () => {
  const { browser, page, errors, bootMs } = await L.open(5173, { width: 1100, height: 720 });
  log('bootMs', bootMs);
  const cdp = await page.context().newCDPSession(page);
  const size = async (w, h, wait = 450) => { await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await page.waitForTimeout(wait); };
  const shot = async (name) => { await page.waitForTimeout(1800); await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 80, timeout: 120000 }); };

  // ---- launch aria / selection state
  log('G18_launch_state_exposure', await page.evaluate(() => {
    const attrs = (el) => ['aria-pressed', 'aria-checked', 'aria-current', 'aria-selected'].filter((a) => el.hasAttribute(a));
    const one = (sel) => { const el = document.querySelector(sel); return el ? { cls: el.className, stateAttrs: attrs(el), role: el.getAttribute('role'), name: el.getAttribute('aria-label') || el.title || el.textContent.trim() } : null; };
    return { guitar: one('[data-guitar].active'), venue: one('[data-venue].active'), char: one('[data-char].active'), headwear: one('[data-headwear].active'), shades: one('#btnToggleShades'), hairSwatch: one('#hairColorRow .swatch-dot.active'), previewTab: one('#btnPreviewLook'),
      disabledNow: [...document.querySelectorAll('button:disabled')].map((b) => b.dataset.char || b.dataset.venue || b.dataset.stageVenue || b.id), readyPill: document.querySelector('#launchScreen .bg-emerald-400').parentElement.textContent.trim() };
  }));

  // ---- launch layout at several viewport sizes
  const launchLayout = () => page.evaluate(() => {
    const R = (el) => { const r = el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; };
    const W = innerWidth, H = innerHeight;
    const inside = (r) => r[0] >= 0 && r[1] >= 0 && r[2] <= W && r[3] <= H;
    const enter = R(document.getElementById('btnEnterStage'));
    const inner = document.querySelector('#launchScreen > .relative');
    const top = R(inner.children[0]), dock = R(inner.children[1]);
    const strip = document.getElementById('guitarChoiceRow');
    const venue = R(document.getElementById('venueChoiceRow'));
    const charStrip = R(document.querySelector('[data-char]').closest('.flex-wrap'));
    return { W, H, enter, enterInside: inside(enter), enterVisiblePx: Math.max(0, Math.min(H, enter[3]) - Math.max(0, enter[1])), top, dock, topDockOverlapPx: Math.max(0, top[3] - dock[1]), strip: R(strip), stripScroll: [strip.scrollWidth, strip.clientWidth], venue, venueInside: inside(venue), charStrip };
  });
  const sizes = [[1100, 720], [1024, 600], [844, 390], [740, 360], [667, 375], [568, 320], [390, 844], [320, 568]];
  const launch = {};
  for (const [w, h] of sizes) { await size(w, h); launch[`${w}x${h}`] = await launchLayout(); if ((w === 667 && h === 375) || (w === 568 && h === 320) || (w === 390 && h === 844)) await shot(`launch_${w}x${h}`); }
  log('G15_launch_layout', launch);
  await size(1100, 720);

  // ---- G11 wheel inertia on the launch screen (stage loop paused so timers are not starved)
  await page.evaluate(() => { const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false; });
  const wheelSim = (start, decay, label) => page.evaluate(async ({ start, decay }) => {
    const activeId = () => document.querySelector('[data-guitar].active').dataset.guitar;
    const seen = [activeId()]; let sent = 0, over4 = 0; let d = start; const t0 = performance.now();
    while (d >= 1) {
      window.dispatchEvent(new WheelEvent('wheel', { deltaY: d, deltaMode: 0, bubbles: true, cancelable: true })); sent++; if (d >= 4) over4++;
      const id = activeId(); if (id !== seen[seen.length - 1]) seen.push(id);
      d *= decay; await new Promise((r) => setTimeout(r, 16));
    }
    return { events: sent, eventsOver4px: over4, durationMs: Math.round(performance.now() - t0), switches: seen.length - 1, sequence: seen };
  }, { start, decay });
  const g11 = {};
  g11.single_notch_100 = await page.evaluate(() => { const a = () => document.querySelector('[data-guitar].active').dataset.guitar; const b = a(); window.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true })); return [b, a()]; });
  await page.waitForTimeout(400);
  g11.flick_start48_decay0955 = await wheelSim(48, 0.955); await page.waitForTimeout(400);
  g11.gentle_start20_decay090 = await wheelSim(20, 0.90); await page.waitForTimeout(400);
  log('G11_wheel_inertia_launch', g11);
  await page.evaluate(() => { document.querySelector('[data-guitar="strat"]').click(); window.__shredder.stageScene.start(); });

  // ---- enter the stage, HUD layout at small sizes
  await page.click('#btnEnterStage'); await page.waitForTimeout(700);
  const hudLayout = () => page.evaluate(() => {
    const R = (el) => { const r = el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; };
    const W = innerWidth, H = innerHeight; const shown = (el) => el.getClientRects().length > 0;
    const inside = (r) => r[0] >= 0 && r[1] >= 0 && r[2] <= W && r[3] <= H;
    const left = R(document.getElementById('hudChord').parentElement), right = R(document.getElementById('btnHudMode').parentElement);
    const out = { W, H, topLeft: left, topRight: right, topRowOverlapX: Math.max(0, left[2] - right[0]), topRowBottom: Math.max(left[3], right[3]) };
    const hint = document.getElementById('freeplayHint'); if (shown(hint)) { out.hint = R(hint); out.hintInside = inside(out.hint); out.hintLines = Math.round(hint.getBoundingClientRect().height / 18); }
    const panel = document.getElementById('rhythmPanel'); if (shown(panel)) { out.panel = R(panel); out.panelInside = inside(out.panel); out.lanes = R(document.querySelector('[data-lane="0"]').parentElement); out.lanesInside = inside(out.lanes); out.canvas = R(document.getElementById('rhythmCanvas')); out.songRow = R(document.getElementById('songSelect').parentElement); out.songRowInside = inside(out.songRow); out.panelOverTopRowPx = Math.max(0, out.topRowBottom - out.panel[1]); }
    return out;
  });
  const hud = {};
  for (const [w, h] of [[1100, 720], [844, 390], [667, 375], [568, 320], [390, 844], [320, 568]]) { await size(w, h); hud[`freeplay_${w}x${h}`] = await hudLayout(); if (w === 390) await shot(`hud_freeplay_${w}x${h}`); }
  await page.evaluate(() => window.__shredder.controller.setMode('rhythm')); await page.waitForTimeout(400);
  for (const [w, h] of [[1100, 720], [844, 390], [667, 375], [568, 320], [390, 844], [320, 568]]) { await size(w, h, 600); hud[`rhythm_${w}x${h}`] = await hudLayout(); if ((w === 568 && h === 320) || (w === 667 && h === 375) || (w === 320 && h === 568)) await shot(`hud_rhythm_${w}x${h}`); }
  log('G15_hud_layout', hud);
  await page.close();

  // ---- G9 WebGL1-only device: fatal message
  const fatal = async (blockAll) => {
    const p = await browser.newPage({ viewport: { width: 900, height: 600 } });
    await p.addInitScript((blockAll) => { const orig = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...rest) { if (type === 'webgl2' || (blockAll && (type === 'webgl' || type === 'experimental-webgl'))) return null; return orig.call(this, type, ...rest); }; }, blockAll);
    const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
    await p.goto('http://localhost:5173/');
    await p.waitForFunction(() => !document.getElementById('fatalError').classList.contains('hidden'), null, { timeout: 60000 }).catch(() => {});
    const out = await p.evaluate(() => ({ shown: !document.getElementById('fatalError').classList.contains('hidden'), detail: document.getElementById('fatalErrorDetail').textContent, webgl1Works: !!document.createElement('canvas').getContext('webgl'), activeElement: document.activeElement.id || document.activeElement.tagName }));
    out.errors = errs.slice(0, 3);
    await p.close();
    return out;
  };
  log('G9_fatal_webgl1_only', await fatal(false));
  log('G9_fatal_no_webgl', await fatal(true));

  log('errors', errors);
  fs.writeFileSync(`${OUT}/runB.json`, JSON.stringify(res, null, 1));
  await browser.close();
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });
