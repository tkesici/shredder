// sc6.cjs <port> <label>: thumb 404 + abandoned character pick + failed Enter pill + picks as a player meets them.
const H = require('/tmp/claude-0/s/767637191183/scratchpad/wf/gate-5a/h.cjs');
const fs = require('fs'); const [port, label] = process.argv.slice(2); const URL = `http://localhost:${port}/`;
const OUT = `/tmp/claude-0/s/767637191183/scratchpad/wf/gate-6a/out/sc_${label}`; fs.mkdirSync(OUT, { recursive: true });
const R = { steps: [] }; const step = (k, v) => { R.steps.push([k, v]); console.log(k, typeof v === 'string' ? v : JSON.stringify(v)); };
const brief = (s) => s && `E[${s.enter}${s.enterBusy ? '*' : ''}] L[${s.loading}] N[${s.notices}] R[${s.ready}] sel=${s.g}/${s.v}/${s.c} stage=${s.sg}/${s.sv} rig=${s.rig} hud=${+s.hud}`;
const dockClip = (page) => page.evaluate(() => { const r = document.getElementById('guitarChoiceRow').getBoundingClientRect(); return { x: Math.max(0, r.x - 4), y: Math.max(0, r.y - 4), width: Math.min(r.width + 8, innerWidth), height: r.height + 8 }; });
(async () => {
  // 1. abandoned character pick
  {
    const o = await H.launch({ name: `../../gate-6a/out/sc_${label}/a` }); const { page } = o;
    await page.goto(URL, { waitUntil: 'commit' }); await H.waitReveal(page);
    await page.waitForTimeout(500);
    await page.click('[data-char="maya"]'); await page.waitForTimeout(250);
    step('after maya', brief(await H.snap(page)));
    const t0 = Date.now(); await page.click('[data-char="alex"]');
    let stop = -1; try { await page.waitForFunction(() => !document.querySelector('[data-char="maya"].is-loading'), null, { timeout: 60000, polling: 50 }); stop = Date.now() - t0; } catch (e) {}
    step('maya pulse stopped after ms', stop);
    step('after alex', brief(await H.snap(page)));
    await H.waitIdle(page, 120000); await page.waitForTimeout(500);
    step('idle', brief(await H.snap(page)));
    await H.shot(page, `${OUT}/char_after.jpg`);
    R.timelineA = H.compact(await H.timeline(page)); R.errorsA = o.errors; await o.browser.close();
  }
  // 2. thumb 404 + failing crowd + failed Enter + retry + picks
  {
    const o = await H.launch({ name: `../../gate-6a/out/sc_${label}/b` }); const { page } = o;
    let failing = true; let k = 0;
    await page.route('**/thumbs/bass.webp', (route) => route.fulfill({ status: 404, body: 'not found' }));
    await page.route('**/crowd_woman.glb', (route) => { k++; return failing ? route.abort('failed') : route.continue(); });
    await page.goto(URL, { waitUntil: 'commit' }); await H.waitReveal(page);
    await page.waitForTimeout(1500);
    const th = await page.evaluate(() => [...document.querySelectorAll('img[data-guitar-thumb]')].map((im) => [im.dataset.guitarThumb, im.complete, im.naturalWidth, getComputedStyle(im).visibility].join(':')));
    step('thumbs', th);
    await H.shot(page, `${OUT}/dock_404.jpg`, await dockClip(page));
    await page.click('[data-guitar="ibanez"]'); await page.click('[data-venue="club"]');
    step('idle picks ms', await H.waitIdle(page, 200000)); await page.waitForTimeout(500);
    step('before enter', brief(await H.snap(page)));
    await H.shot(page, `${OUT}/launch_picked.jpg`);
    await page.click('#btnEnterStage');
    const r = await Promise.race([H.waitStage(page, 120000).then(() => 'stage'), page.waitForFunction(() => /Could not/.test(document.getElementById('btnEnterStage').textContent), null, { timeout: 120000, polling: 50 }).then(() => 'failed')]).catch(() => 'timeout');
    step('enter 1', [r, k, brief(await H.snap(page))]);
    await H.shot(page, `${OUT}/enter_failed.jpg`);
    failing = false; const tR = await page.evaluate(() => performance.now());
    await page.click('#btnEnterStage');
    await page.waitForTimeout(400); step('retry +0.4s', brief(await H.snap(page)));
    await H.shot(page, `${OUT}/retry_pill.jpg`);
    const r2 = await H.waitStage(page, 200000).then(() => 'stage').catch(() => 'timeout');
    step('enter 2', [r2, brief(await H.snap(page))]);
    R.retryT0 = tR;
    await page.waitForTimeout(2500);
    await H.camTo(page, 'Front'); await page.waitForTimeout(1500); await H.shot(page, `${OUT}/stage1_front.jpg`);
    await H.stagePick(page, ['[data-stage-guitar="classical"]', '[data-stage-venue="festival"]']);
    step('idle stage picks', await H.waitIdle(page, 240000)); await page.waitForTimeout(2500);
    step('after stage picks', brief(await H.snap(page)));
    await H.shot(page, `${OUT}/stage2_front.jpg`);
    const spec = await page.evaluate(() => { const sh = window.__shredder; if (!sh) return 'nohandle'; const s = sh.stageScene; let g = null; for (const [id, a] of sh.assets.allGuitars) if (a.spec === s.guitarist.guitarSpec) g = id; return { guitar: g, venue: s.activeVenueId }; });
    step('stage truth', spec);
    R.timelineB = H.compact(await H.timeline(page)); R.errorsB = o.errors; R.failedB = o.failed.slice(0, 20); await o.browser.close();
  }
  fs.writeFileSync(`${OUT}/result.json`, JSON.stringify(R, null, 1)); console.log('done');
})().catch((e) => { console.log('FAIL', e.message); fs.writeFileSync(`${OUT}/result.json`, JSON.stringify(R, null, 1)); process.exit(1); });
