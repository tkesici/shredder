// node sc.cjs <port> <scenario> [arg]   (production build served statically)
const H = require('./h.cjs');
const fs = require('fs'); const path = require('path');
const [port, scenario, arg] = process.argv.slice(2);
const tag = `${scenario}${arg ? '_' + arg : ''}_${port}`;
const URL = `http://localhost:${port}/`;
const R = { tag, steps: [] };
const step = (k, v) => { R.steps.push([k, v]); console.log(k, typeof v === 'string' ? v : JSON.stringify(v)); };
const brief = (s) => s && `E[${s.enter}${s.enterBusy ? '*' : ''}] L[${s.loading}] N[${s.notices}] R[${s.ready}] rev=${+s.revealed} hud=${+s.hud} sel=${s.g}/${s.v}/${s.c}/${s.hw} stage=${s.sg}/${s.sv} rig=${s.rig} chord=${s.chord} view=${s.view}${s.fatal ? ' FATAL ' + s.fatal : ''}`;

async function finish(o) {
  try { R.timeline = H.compact(await H.timeline(o.page)); } catch (e) { R.timeline = ['ERR ' + e.message]; }
  R.errors = o.errors; R.failed = o.failed;
  H.save(o.dir, 'result.json', R);
  console.log('ERRORS', JSON.stringify(o.errors)); console.log('FAILED', JSON.stringify(o.failed.slice(0, 20)));
  console.log('TIMELINE\n' + R.timeline.join('\n'));
  await o.browser.close();
}
/** Stage check: front and third-person pictures with the HUD, a chord, HUD state. */
async function stageCheck(o, label) {
  const { page, dir } = o;
  await page.waitForTimeout(1500);
  await H.camTo(page, 'Front'); await page.waitForTimeout(1200);
  await H.shot(page, `${dir}/${label}_front.jpg`);
  await page.keyboard.press('KeyK'); await page.waitForTimeout(900);
  const s1 = await H.snap(page);
  await H.camTo(page, 'TPS'); await page.waitForTimeout(1200);
  await H.shot(page, `${dir}/${label}_tps.jpg`);
  step(label, brief(s1));
  return s1;
}

const S = {};

// First visit from a fresh profile, a picture every second; then a second visit from the warm cache.
S.first = async () => {
  const prof = path.join(H.OUT, 'prof_' + tag); fs.rmSync(prof, { recursive: true, force: true });
  const o = await H.launch({ name: tag, profile: prof });
  const { page, dir } = o;
  for (const visit of [1, 2]) {
    const t0 = Date.now(); let stop = false; const shots = [];
    const loop = (async () => { let i = 0; while (!stop) { const t = Date.now() - t0; const f = `${dir}/v${visit}_${String(i).padStart(2, '0')}_${(t / 1000).toFixed(1)}.jpg`; await H.shot(page, f); shots.push([t, path.basename(f)]); i++; const next = i * 1000 - (Date.now() - t0); if (next > 0) await new Promise((r) => setTimeout(r, next)); } })();
    await page.goto(URL, { waitUntil: 'commit' });
    await H.waitReveal(page);
    const tReveal = Date.now() - t0; step(`v${visit} reveal ms`, tReveal);
    if (visit === 1) {
      // look at the dock, both preview modes, then Enter with a real click
      const th = await page.evaluate(() => [...document.querySelectorAll('img[data-guitar-thumb]')].map((im) => ({ id: im.dataset.guitarThumb, complete: im.complete, nw: im.naturalWidth, nh: im.naturalHeight, cw: im.getBoundingClientRect().width, ch: im.getBoundingClientRect().height })));
      step('thumbs at reveal', th);
      await page.waitForTimeout(2500);
      stop = true; await loop;
      await H.shot(page, `${dir}/launch_look.jpg`);
      const dock = await page.evaluate(() => { const r = document.getElementById('guitarChoiceRow').getBoundingClientRect(); return { x: Math.max(0, r.x - 4), y: Math.max(0, r.y - 4), width: Math.min(r.width + 8, innerWidth), height: r.height + 8 }; });
      await H.shot(page, `${dir}/dock.jpg`, dock);
      if (await page.$('#btnPreviewGuitar')) { await page.click('#btnPreviewGuitar'); await page.waitForTimeout(2500); await H.shot(page, `${dir}/launch_guitar.jpg`); await page.click('#btnPreviewLook'); await page.waitForTimeout(1200); }
      step('before enter', brief(await H.snap(page)));
      stop = false; const t1 = Date.now(); let j = 0;
      const loop2 = (async () => { while (!stop) { await H.shot(page, `${dir}/v1_enter_${String(j).padStart(2, '0')}_${((Date.now() - t1) / 1000).toFixed(1)}.jpg`); j++; const next = j * 1000 - (Date.now() - t1); if (next > 0) await new Promise((r) => setTimeout(r, next)); } })();
      await page.click('#btnEnterStage');
      await H.waitStage(page); step('v1 stage after click ms', Date.now() - t1);
      await page.waitForTimeout(2500); stop = true; await loop2;
      await stageCheck(o, 'v1_stage');
      R.timeline1 = H.compact(await H.timeline(page));
    } else {
      // warm cache: keyboard Enter the instant the launch screen is there, twice
      const t1 = Date.now();
      await page.focus('#btnEnterStage'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
      step('v2 after key', brief(await H.snap(page)));
      await H.waitStage(page); step('v2 stage after key ms', Date.now() - t1);
      await page.waitForTimeout(2500); stop = true; await loop;
      await stageCheck(o, 'v2_stage');
    }
    R['shots' + visit] = shots;
    R['reqs' + visit] = o.reqs.splice(0).length;
  }
  await finish(o);
};

// Everything picked quickly at the reveal, A-B-A, then keyboard Enter.
S.rapid = async () => {
  const o = await H.launch({ name: tag }); const { page, dir } = o;
  await page.goto(URL, { waitUntil: 'commit' }); await H.waitReveal(page);
  const t0 = Date.now();
  for (const g of ['sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass', 'strat']) await page.click(`[data-guitar="${g}"]`);
  for (const c of ['devon', 'chloe', 'maya', 'alex']) await page.click(`[data-char="${c}"]`);
  for (const hw of ['swept', 'beanie', 'cap', 'none']) await page.click(`[data-headwear="${hw}"]`);
  await page.click('#btnToggleShades');
  for (const v of ['club', 'festival', 'hall']) await page.click(`[data-venue="${v}"]`);
  step('after sweep', brief(await H.snap(page)));
  // A, B, A
  for (const g of ['ibanez', 'bass', 'ibanez']) await page.click(`[data-guitar="${g}"]`);
  for (const c of ['devon', 'maya', 'devon']) await page.click(`[data-char="${c}"]`);
  await page.click('[data-headwear="cap"]');
  for (const v of ['club', 'festival', 'club']) await page.click(`[data-venue="${v}"]`);
  step('after ABA', brief(await H.snap(page)));
  step('idle after ms', await H.waitIdle(page, 150000));
  step('clicks+idle total ms', Date.now() - t0);
  await page.waitForTimeout(1500);
  step('settled', brief(await H.snap(page)));
  await H.shot(page, `${dir}/launch_final_look.jpg`);
  await page.click('#btnPreviewGuitar'); await page.waitForTimeout(2000); await H.shot(page, `${dir}/launch_final_guitar.jpg`);
  await page.click('#btnPreviewLook');
  const t1 = Date.now();
  await page.focus('#btnEnterStage'); await page.keyboard.press('Enter');
  await H.waitStage(page); step('stage after key ms', Date.now() - t1);
  await stageCheck(o, 'stage');
  step('idle on stage', await H.waitIdle(page, 60000));
  step('notices gone', await H.waitNoNotice(page));
  step('final', brief(await H.snap(page)));
  await finish(o);
};

// Double-click Enter at the reveal, picks during the wait, then picks on the stage while a load is busy.
S.enterfast = async () => {
  const o = await H.launch({ name: tag }); const { page, dir } = o;
  await page.goto(URL, { waitUntil: 'commit' }); await H.waitReveal(page);
  const t0 = Date.now();
  await page.dblclick('#btnEnterStage');
  await page.waitForTimeout(300);
  step('after dblclick', brief(await H.snap(page)));
  await H.shot(page, `${dir}/enter_wait.jpg`);
  // picks during the Enter wait (the launch screen is still up)
  const tryClick = async (sel) => { try { await page.click(sel, { timeout: 1500 }); return true; } catch (e) { return false; } };
  step('pick during wait', [await tryClick('[data-guitar="sunburst"]'), await tryClick('[data-venue="festival"]'), await tryClick('[data-char="chloe"]')]);
  step('after picks', brief(await H.snap(page)));
  await H.shot(page, `${dir}/enter_wait2.jpg`);
  await H.waitStage(page, 240000); step('stage after dblclick ms', Date.now() - t0);
  const s = await stageCheck(o, 'stage1');
  // on the stage: a pick of something not prepared, another in the middle, the wheel, cameras, chords
  await H.stagePick(page, ['[data-stage-guitar="acoustic"]', '[data-stage-venue="club"]', '[data-stage-guitar="bass"]']);
  step('stage picks made', brief(await H.snap(page)));
  await page.mouse.move(640, 360);
  for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(250); }
  step('after wheel', brief(await H.snap(page)));
  for (const k of ['KeyV', 'KeyY', 'KeyV', 'KeyU', 'Space', 'KeyV', 'KeyJ', 'KeyV']) { await page.keyboard.press(k); await page.waitForTimeout(400); }
  step('after cams+chords', brief(await H.snap(page)));
  await H.shot(page, `${dir}/stage_busy.jpg`);
  step('idle after ms', await H.waitIdle(page, 200000));
  await page.waitForTimeout(2500);
  step('notices gone', await H.waitNoNotice(page));
  await stageCheck(o, 'stage2');
  step('final', brief(await H.snap(page)));
  await finish(o);
};

// Failing requests: `arg` = n aborts. guitar ibanez, venue club, character devon picked at the reveal.
S.fail = async () => {
  const n = arg === 'hard' ? 1e9 : Number(arg || 1); let failing = true;
  const o = await H.launch({ name: tag }); const { page, dir } = o;
  const count = {};
  for (const f of ['guitar_ibanez.glb', 'club_512.hdr', 'char_rocker.glb']) { count[f] = 0; await page.route('**/' + f, (route) => { count[f]++; return failing && count[f] <= n ? route.abort('failed') : route.continue(); }); }
  await page.goto(URL, { waitUntil: 'commit' }); await H.waitReveal(page);
  await page.click('[data-guitar="ibanez"]'); await page.click('[data-venue="club"]'); await page.click('[data-char="devon"]');
  step('picked', brief(await H.snap(page)));
  step('idle after ms', await H.waitIdle(page, 120000));
  await page.waitForTimeout(400);
  step('after first round', brief(await H.snap(page)));
  await H.shot(page, `${dir}/after_fail.jpg`);
  step('requests', count);
  step('notices gone', await H.waitNoNotice(page, 12000));
  step('after notices', brief(await H.snap(page)));
  failing = false;
  // retry by picking again (network is back)
  await page.click('[data-guitar="ibanez"]'); await page.click('[data-venue="club"]'); await page.click('[data-char="devon"]');
  step('retry idle ms', await H.waitIdle(page, 120000));
  await page.waitForTimeout(1000);
  step('after retry', brief(await H.snap(page)));
  await H.shot(page, `${dir}/after_retry.jpg`);
  await page.click('#btnEnterStage'); await H.waitStage(page);
  await stageCheck(o, 'stage');
  step('requests end', count);
  await finish(o);
};

// Failing crowd: one crowd file aborted n times; Enter clicked at the reveal.
S.crowd = async () => {
  const n = arg === 'hard' ? 1e9 : Number(arg || 1); let failing = true;
  const o = await H.launch({ name: tag }); const { page, dir } = o;
  let k = 0; await page.route('**/crowd_woman.glb', (route) => { k++; return failing && k <= n ? route.abort('failed') : route.continue(); });
  await page.goto(URL, { waitUntil: 'commit' }); await H.waitReveal(page);
  const t0 = Date.now(); await page.click('#btnEnterStage');
  let clicks = 1;
  for (;;) {
    const r = await Promise.race([H.waitStage(page, 120000).then(() => 'stage'), page.waitForFunction(() => /Could not/.test(document.getElementById('btnEnterStage').textContent), null, { timeout: 120000, polling: 50 }).then(() => 'failed')]).catch(() => 'timeout');
    step('outcome', [r, Date.now() - t0, brief(await H.snap(page)), 'crowd requests ' + k]);
    if (r !== 'failed' || clicks > 4) break;
    await H.shot(page, `${dir}/enter_failed_${clicks}.jpg`);
    // the launch screen must still answer after a failed Enter: a pick, then the network returns on the second failure
    if (clicks === 1) { await page.click('[data-guitar="bass"]'); await page.waitForTimeout(500); step('pick after failed enter', brief(await H.snap(page))); }
    if (clicks >= 2) failing = false;
    await page.click('#btnEnterStage'); clicks++;
  }
  step('enter clicks', clicks);
  await stageCheck(o, 'stage');
  await finish(o);
};

// Offline after the reveal, a thumbnail that is 404.
S.offline = async () => {
  const o = await H.launch({ name: tag }); const { page, dir, ctx } = o;
  await page.route('**/thumbs/ibanez.webp', (route) => route.fulfill({ status: 404, body: 'not found' }));
  await page.goto(URL, { waitUntil: 'commit' }); await H.waitReveal(page);
  await ctx.setOffline(true);
  const dock = await page.evaluate(() => { const r = document.getElementById('guitarChoiceRow').getBoundingClientRect(); return { x: Math.max(0, r.x - 4), y: Math.max(0, r.y - 4), width: Math.min(r.width + 8, innerWidth), height: r.height + 8 }; });
  await H.shot(page, `${dir}/dock_404.jpg`, dock);
  await page.click('[data-guitar="bass"]'); await page.click('[data-venue="festival"]'); await page.click('[data-char="maya"]');
  step('picked offline', brief(await H.snap(page)));
  step('idle after ms', await H.waitIdle(page, 120000));
  await page.waitForTimeout(300);
  step('after offline picks', brief(await H.snap(page)));
  await H.shot(page, `${dir}/offline_notices.jpg`);
  const t0 = Date.now(); await page.click('#btnEnterStage');
  const r = await Promise.race([H.waitStage(page, 90000).then(() => 'stage'), page.waitForFunction(() => /Could not/.test(document.getElementById('btnEnterStage').textContent), null, { timeout: 90000, polling: 50 }).then(() => 'failed')]).catch(() => 'timeout');
  step('enter offline', [r, Date.now() - t0, brief(await H.snap(page))]);
  await H.shot(page, `${dir}/offline_enter.jpg`);
  if (r === 'stage') {
    await stageCheck(o, 'stage_offline');
    await H.stagePick(page, ['[data-stage-guitar="classical"]']);
    step('stage pick offline', brief(await H.snap(page)));
    step('idle', await H.waitIdle(page, 120000)); await page.waitForTimeout(300);
    step('after stage pick offline', brief(await H.snap(page)));
    await H.shot(page, `${dir}/stage_offline_notice.jpg`);
    await ctx.setOffline(false);
    await H.waitNoNotice(page, 10000);
    await H.stagePick(page, ['[data-stage-guitar="classical"]']);
    step('idle online', await H.waitIdle(page, 150000)); await page.waitForTimeout(2000);
    await stageCheck(o, 'stage_online');
  } else {
    await ctx.setOffline(false);
    await page.click('#btnEnterStage'); await H.waitStage(page); await stageCheck(o, 'stage_online');
  }
  await finish(o);
};

// Throttled network through CDP: arg = Mbit/s.
S.slow = async () => {
  const mbit = Number(arg || 10);
  const o = await H.launch({ name: tag }); const { page, dir, ctx } = o;
  const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: mbit >= 10 ? 40 : 80, downloadThroughput: mbit * 1e6 / 8, uploadThroughput: mbit * 1e6 / 8 });
  const t0 = Date.now(); let stop = false; const every = mbit >= 10 ? 2000 : 5000;
  const loop = (async () => { let i = 0; while (!stop) { await H.shot(page, `${dir}/s_${String(i).padStart(2, '0')}_${((Date.now() - t0) / 1000).toFixed(1)}.jpg`); i++; const next = i * every - (Date.now() - t0); if (next > 0) await new Promise((r) => setTimeout(r, next)); } })();
  await page.goto(URL, { waitUntil: 'commit' });
  await H.waitReveal(page, 300000); step('reveal ms', Date.now() - t0);
  const res = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => [e.name.replace(/^https?:\/\/[^/]+/, ''), Math.round(e.startTime), Math.round(e.responseEnd)]).sort((a, b) => a[2] - b[2]));
  step('resources by end', res);
  step('paint', await page.evaluate(() => performance.getEntriesByType('paint').map((e) => [e.name, Math.round(e.startTime)])));
  const t1 = Date.now(); await page.click('#btnEnterStage'); await H.waitStage(page, 300000); step('stage after click ms', Date.now() - t1);
  stop = true; await loop;
  const res2 = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => [e.name.replace(/^https?:\/\/[^/]+/, ''), Math.round(e.startTime), Math.round(e.responseEnd)]).sort((a, b) => a[2] - b[2]));
  step('resources at stage', res2.slice(res.length));
  step('final', brief(await H.snap(page)));
  await finish(o);
};

// Tab hidden during boot and during a background load. Tries a real minimised window first, falls back to emulation.
S.hidden = async () => {
  const o = await H.launch({ name: tag }); const { page, dir, ctx } = o;
  await ctx.addInitScript(() => {
    let forced = false; const queued = [];
    const dh = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden').get; const dv = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState').get;
    Object.defineProperty(document, 'hidden', { get() { return forced || dh.call(document); } });
    Object.defineProperty(document, 'visibilityState', { get() { return forced ? 'hidden' : dv.call(document); } });
    const raf = window.requestAnimationFrame.bind(window); const st = window.setTimeout.bind(window);
    let fake = -1; const held = new Map(); const caf = window.cancelAnimationFrame.bind(window);
    if (/faithful/.test(location.hash)) {
      window.requestAnimationFrame = (cb) => { if (!forced) return raf(cb); const id = fake--; held.set(id, cb); return id; };
      window.cancelAnimationFrame = (id) => { if (id < 0) held.delete(id); else caf(id); };
    } else
    window.requestAnimationFrame = (cb) => { if (!forced) return raf(cb); queued.push(cb); return 0; };
    window.setTimeout = (cb, ms, ...a) => st(cb, forced ? Math.max(1000, ms || 0) : ms, ...a);
    window.__hide = (h) => { forced = h; document.dispatchEvent(new Event('visibilitychange')); if (!h) { for (const cb of queued.splice(0)) raf(cb); for (const cb of [...held.values()]) raf(cb); held.clear(); } };
  });
  const cdp = await ctx.newCDPSession(page);
  await ctx.addInitScript(() => { window.__ctx = []; window.addEventListener('webglcontextlost', () => window.__ctx.push('lost ' + Math.round(performance.now())), true); window.addEventListener('resize', () => window.__ctx.push('resize ' + innerWidth + 'x' + innerHeight + ' ' + Math.round(performance.now()))); });
  const logs = []; page.on('console', (m) => logs.push(m.type() + ': ' + m.text().slice(0, 160)));
  let real = false;
  const setHidden = async (h) => {
    if (arg !== 'pure' && arg !== 'faithful') try { const { windowId } = await cdp.send('Browser.getWindowForTarget'); await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: h ? 'minimized' : 'normal' } }); await page.waitForTimeout(300); } catch (e) { /* fall through */ }
    const vis = await page.evaluate(() => document.visibilityState);
    if ((vis === 'hidden') === h) { real = true; return 'real ' + vis; }
    await page.evaluate((hh) => window.__hide(hh), h); return 'emulated';
  };
  const t0 = Date.now();
  await page.goto(URL + (arg === 'faithful' ? '#faithful' : ''), { waitUntil: 'commit' });
  await page.waitForTimeout(2500);
  step('hide during boot', [await setHidden(true), brief(await H.snap(page))]);
  await page.waitForTimeout(12000);
  step('while hidden 12 s', [Date.now() - t0, brief(await H.snap(page)), await page.evaluate(() => (document.getElementById('bootLoaderPct') || {}).textContent)]);
  step('show', await setHidden(false));
  await H.waitReveal(page, 200000); step('reveal ms', Date.now() - t0);
  await page.waitForTimeout(800); await H.shot(page, `${dir}/revealed_after_hidden.jpg`);
  // hidden during a background load, with picks made just before
  await page.click('[data-guitar="bass"]'); await page.click('[data-venue="festival"]');
  step('picked', brief(await H.snap(page)));
  if (arg === 'faithful') { await page.waitForTimeout(2500); await H.shot(page, `${dir}/picked_before_hide.jpg`); }
  step('hide during load', await setHidden(true));
  await page.waitForTimeout(10000);
  step('hidden 10 s', brief(await H.snap(page)));
  // Enter while hidden through the keyboard path is impossible for a player; show again first
  step('show', await setHidden(false));
  step('idle after ms', await H.waitIdle(page, 150000)); await page.waitForTimeout(1000);
  step('after return', brief(await H.snap(page)));
  await H.shot(page, `${dir}/launch_after_return.jpg`);
  step('ctx+logs', [await page.evaluate(() => window.__ctx), logs.filter((l) => !/GPU stall/.test(l)).slice(0, 12)]);
  await page.click('#btnEnterStage');
  await page.waitForTimeout(200); step('hide during enter wait', await setHidden(true));
  await page.waitForTimeout(8000); step('hidden in enter wait', brief(await H.snap(page)));
  step('show', await setHidden(false));
  await H.waitStage(page, 200000);
  await stageCheck(o, 'stage');
  R.real = real;
  await finish(o);
};

// Window resized during boot, ending narrow (480 px); then the stage at 480.
S.resize = async () => {
  const o = await H.launch({ name: tag }); const { page, dir } = o;
  await page.goto(URL, { waitUntil: 'commit' });
  await page.waitForTimeout(2000); await page.setViewportSize({ width: 900, height: 500 }); await H.shot(page, `${dir}/boot_900.jpg`);
  await page.waitForTimeout(2000); await page.setViewportSize({ width: 480, height: 800 }); await H.shot(page, `${dir}/boot_480.jpg`);
  await H.waitReveal(page);
  await page.waitForTimeout(1500); await H.shot(page, `${dir}/launch_480.jpg`);
  step('launch 480', brief(await H.snap(page)));
  step('layout 480', await page.evaluate(() => { const q = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }; return { enter: q('#btnEnterStage'), dock: q('#guitarChoiceRow'), ready: q('#stageReadyText'), toast: q('#toastContainer'), scrollW: document.documentElement.scrollWidth, innerW: innerWidth, innerH: innerHeight }; }));
  // a pick at 480 that needs loading, the Enter pill
  await page.click('[data-guitar="sunburst"]'); await page.click('[data-venue="club"]');
  await page.waitForTimeout(300); await H.shot(page, `${dir}/launch_480_busy.jpg`);
  await page.click('#btnEnterStage'); await page.waitForTimeout(400); await H.shot(page, `${dir}/launch_480_enter.jpg`);
  step('enter wait 480', brief(await H.snap(page)));
  await H.waitStage(page);
  await page.waitForTimeout(2000); await H.shot(page, `${dir}/stage_480.jpg`);
  await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(2500);
  await stageCheck(o, 'stage_1280');
  await finish(o);
};

// ?boot=1 readout.
S.boot1 = async () => {
  const o = await H.launch({ name: tag }); const { page, dir } = o;
  const logs = []; page.on('console', (m) => { if (m.type() !== 'error') logs.push(m.text().slice(0, 400)); });
  await page.goto(URL + '?boot=1', { waitUntil: 'commit' }); await H.waitReveal(page);
  await page.waitForTimeout(1500); await H.shot(page, `${dir}/boot1_reveal.jpg`);
  step('panel', await page.evaluate(() => { const p = document.getElementById('bootReport'); if (!p) return null; const r = p.getBoundingClientRect(); const cs = getComputedStyle(p); return { rect: [r.x, r.y, r.width, r.height].map(Math.round), pe: cs.pointerEvents, z: cs.zIndex, text: p.innerText.slice(0, 1500) }; }));
  // every control still reachable with a real click (Playwright refuses a click that another element would receive)
  const clickable = {};
  for (const sel of ['[data-guitar="strat"]', '[data-guitar="bass"]', '[data-venue="club"]', '[data-char="devon"]', '#btnPreviewGuitar', '#btnPreviewLook', '#btnToggleShades']) { try { await page.click(sel, { timeout: 3000 }); clickable[sel] = true; } catch (e) { clickable[sel] = e.message.split('\n')[0].slice(0, 120); } }
  step('clickable', clickable);
  step('idle', await H.waitIdle(page, 120000));
  await page.waitForTimeout(3000); await H.shot(page, `${dir}/boot1_idle.jpg`);
  try { await page.click('#btnEnterStage', { timeout: 5000 }); step('enter click', true); } catch (e) { step('enter click', e.message.split('\n')[0]); }
  await H.waitStage(page); await page.waitForTimeout(2500); await H.shot(page, `${dir}/boot1_stage.jpg`);
  step('panel on stage', await page.evaluate(() => { const p = document.getElementById('bootReport'); return p ? p.innerText.slice(0, 1500) : null; }));
  await stageCheck(o, 'stage');
  step('logs', logs.slice(0, 30));
  await finish(o);
};

// Dock at device pixel ratio 2.
S.dpr2 = async () => {
  const o = await H.launch({ name: tag, dpr: 2 }); const { page, dir } = o;
  await page.goto(URL, { waitUntil: 'commit' }); await H.waitReveal(page);
  await page.waitForTimeout(1000);
  const dock = await page.evaluate(() => { const r = document.getElementById('guitarChoiceRow').getBoundingClientRect(); return { x: Math.max(0, r.x - 4), y: Math.max(0, r.y - 4), width: Math.min(r.width + 8, innerWidth), height: r.height + 8 }; });
  await H.shot(page, `${dir}/dock_dpr2.jpg`, dock);
  await page.click('[data-guitar="classical"]'); await page.waitForTimeout(400);
  await H.shot(page, `${dir}/dock_dpr2_busy.jpg`, dock);
  step('state', brief(await H.snap(page)));
  await finish(o);
};

// A first-screen file fails during boot: the boot screen must say so and offer a retry.
S.bootfail = async () => {
  const o = await H.launch({ name: tag }); const { page, dir } = o;
  let k = 0; await page.route('**/music_hall_*.hdr', (route) => { k++; return k <= 1 ? route.abort('failed') : route.continue(); });
  let k2 = 0; await page.route('**/lead_guitarist.glb', (route) => { k2++; return k2 <= 2 ? route.abort('failed') : route.continue(); });
  await page.goto(URL, { waitUntil: 'commit' });
  for (let i = 0; i < 4; i++) {
    const r = await Promise.race([H.waitReveal(page, 120000).then(() => 'reveal'), page.waitForFunction(() => [...document.querySelectorAll('#bootLoaderScreen button')].some((b) => /Try again/.test(b.textContent)), null, { timeout: 120000, polling: 100 }).then(() => 'retry')]).catch(() => 'timeout');
    step('boot outcome', [r, await page.evaluate(() => { const a = document.getElementById('bootLoaderPct'); const b = document.getElementById('bootLoaderStatus'); return a ? a.textContent + ' / ' + b.textContent : ''; }), 'hdr ' + k, 'lead ' + k2]);
    if (r !== 'retry') break;
    await H.shot(page, `${dir}/boot_failed_${i}.jpg`);
    await page.click('#bootLoaderScreen button');
  }
  await page.waitForTimeout(800); await H.shot(page, `${dir}/revealed.jpg`);
  await page.click('#btnEnterStage'); await H.waitStage(page); await stageCheck(o, 'stage');
  await finish(o);
};

// Hidden and shown again on the launch screen (emulated), with and without a venue change; all console output and context loss recorded.
S.hidden2 = async () => {
  const o = await H.launch({ name: tag }); const { page, dir, ctx } = o;
  const logs = []; page.on('console', (m) => logs.push(m.type() + ': ' + m.text().slice(0, 200)));
  await ctx.addInitScript(() => {
    window.__ctx = []; window.addEventListener('webglcontextlost', () => window.__ctx.push('lost ' + Math.round(performance.now())), true); window.addEventListener('webglcontextrestored', () => window.__ctx.push('restored ' + Math.round(performance.now())), true);
    let forced = false; const queued = [];
    const dh = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden').get; const dv = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState').get;
    Object.defineProperty(document, 'hidden', { get() { return forced || dh.call(document); } });
    Object.defineProperty(document, 'visibilityState', { get() { return forced ? 'hidden' : dv.call(document); } });
    const raf = window.requestAnimationFrame.bind(window); const st = window.setTimeout.bind(window);
    window.__rafWhileHidden = 0;
    window.requestAnimationFrame = (cb) => { if (!forced) return raf(cb); window.__rafWhileHidden++; queued.push(cb); return 0; };
    if (!/plain/.test(location.search)) window.setTimeout = (cb, ms, ...a) => st(cb, forced ? Math.max(1000, ms || 0) : ms, ...a);
    window.__hide = (h) => { forced = h; document.dispatchEvent(new Event('visibilitychange')); if (!h) for (const cb of queued.splice(0)) raf(cb); };
  });
  await page.goto(URL, { waitUntil: 'commit' }); await H.waitReveal(page);
  await page.waitForFunction(() => [...document.querySelectorAll('[data-venue]')].every((x) => !x.disabled), null, { timeout: 120000 });
  await page.waitForTimeout(2500); await H.shot(page, `${dir}/a_hall_before.jpg`);
  const cycle = async (ms) => { await page.evaluate(() => window.__hide(true)); await page.waitForTimeout(ms); await page.evaluate(() => window.__hide(false)); await page.waitForTimeout(3000); };
  await cycle(6000); await H.shot(page, `${dir}/b_hall_after_hide.jpg`);
  step('after cycle 1', [brief(await H.snap(page)), await page.evaluate(() => [window.__ctx, window.__rafWhileHidden])]);
  if (arg !== 'novenue') {
    await page.click('[data-venue="festival"]'); await H.waitIdle(page, 120000); await page.waitForTimeout(2500); await H.shot(page, `${dir}/c_festival_before.jpg`);
    await cycle(6000); await H.shot(page, `${dir}/d_festival_after_hide.jpg`);
    step('after cycle 2', [brief(await H.snap(page)), await page.evaluate(() => [window.__ctx, window.__rafWhileHidden])]);
    await page.click('[data-venue="hall"]'); await H.waitIdle(page, 60000); await page.waitForTimeout(2500); await H.shot(page, `${dir}/e_hall_again.jpg`);
  }
  await page.click('#btnEnterStage'); await H.waitStage(page); await page.waitForTimeout(3000); await H.shot(page, `${dir}/f_stage.jpg`);
  step('ctx', await page.evaluate(() => [window.__ctx, window.__rafWhileHidden]));
  step('logs', logs.filter((l) => !/^log: \[vite\]/.test(l)).slice(0, 25));
  await finish(o);
};

S[scenario]().catch(async (e) => { console.log('SCENARIO ERROR', e.message); R.error = e.message; try { fs.writeFileSync(path.join(H.OUT, tag, 'result.json'), JSON.stringify(R, null, 1)); } catch (x) {} process.exit(1); });
