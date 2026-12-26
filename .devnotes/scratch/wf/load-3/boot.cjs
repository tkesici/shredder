// node boot.cjs <url> <out.json> [json opts]  — one cold boot of a build in a fresh profile.
// opts: noSpinner, autoEnter, autoEnterDelay, throttle:{down,up,latency} (bit/s, ms), waitAfterStageMs, shots:[ms...], shotPrefix
const { chromium } = require('playwright');
const fs = require('fs'); const os = require('os');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const [url, out, optsJson] = process.argv.slice(2);
  const opts = optsJson ? JSON.parse(optsJson) : {};
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = []; const reqs = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ' ' + m.text().slice(0, 300)); });
  page.on('request', (r) => reqs.push(r.url().replace(/^https?:\/\/[^/]+/, '')));
  await page.addInitScript(`window.__probeOpts = ${JSON.stringify({ noSpinner: !!opts.noSpinner, autoEnter: !!opts.autoEnter, autoEnterDelay: opts.autoEnterDelay || 0 })};`);
  await page.addInitScript({ path: __dirname + '/probe.js' });
  if (opts.throttle) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: opts.throttle.latency || 40, downloadThroughput: opts.throttle.down / 8, uploadThroughput: (opts.throttle.up || opts.throttle.down) / 8 });
  }
  const load0 = os.loadavg()[0];
  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'commit' });
  const shots = (opts.shots || []).slice();
  const shotLoop = (async () => { for (const ms of shots) { const wait = ms - (Date.now() - t0); if (wait > 0) await page.waitForTimeout(wait); try { await page.screenshot({ path: `${opts.shotPrefix}_${ms}.jpg`, type: 'jpeg', quality: 80, timeout: 20000 }); } catch (e) { errors.push('shot ' + ms + ' ' + e.message.slice(0, 80)); } } })();
  await page.waitForFunction(() => window.__P && window.__P.reveal !== null, null, { timeout: 400000, polling: 100 });
  if (opts.autoEnter) await page.waitForFunction(() => window.__P.stagePainted !== null, null, { timeout: 200000, polling: 100 });
  if (opts.waitAfterMs) await page.waitForTimeout(opts.waitAfterMs);
  await shotLoop;
  const P = await page.evaluate(() => { const P = window.__P; return { reveal: P.reveal, stage: P.stage, stagePainted: P.stagePainted, clickAt: P.clickAt, atReveal: P.atReveal, atStage: P.atStage ? { ...P.atStage, res: undefined } : null, counts: P.counts, long: P.long, firstPaint: P.firstPaint, marks: performance.getEntriesByType('mark').map((m) => [m.name, Math.round(m.startTime)]), glAfterStage: P.gl.filter((g) => g[4]).length, frames: P.frames.slice(-30) }; });
  const res = { url, opts, load0, load1: os.loadavg()[0], errors, P, reqs };
  fs.writeFileSync(out, JSON.stringify(res));
  // summary
  const a = P.atReveal; const lt = a.long.filter((l) => l[0] < P.reveal); const sum = (x) => x.reduce((s, v) => s + v, 0);
  const between = P.stage ? P.long.filter((l) => l[0] >= P.reveal && l[0] < P.stagePainted) : [];
  const same = a.res.filter((r) => !/^https?:/.test(r[0]));
  const dup = Object.entries(reqs.reduce((m, u) => { m[u] = (m[u] || 0) + 1; return m; }, {})).filter(([, n]) => n > 1);
  console.log(JSON.stringify({ url, load: [load0.toFixed(2), res.load1.toFixed(2)], revealMs: Math.round(P.reveal), stageMs: P.stage && Math.round(P.stage), stagePaintedMs: P.stagePainted && Math.round(P.stagePainted), clickAt: P.clickAt && Math.round(P.clickAt), programs: a.programs, linked: a.linked, texLive: a.texLive, texMiB: a.texMiB, rbMiB: a.rbMiB, reqAtReveal: a.res.length, bytesAtReveal: +(sum(a.res.map((r) => r[1])) / 1e6).toFixed(2), sameOriginBytes: +(sum(same.map((r) => r[1])) / 1e6).toFixed(2), longBefore: { n: lt.length, sum: sum(lt.map((l) => l[1])), max: Math.max(0, ...lt.map((l) => l[1])), over250: lt.filter((l) => l[1] > 250).length }, longBetween: { n: between.length, max: Math.max(0, ...between.map((l) => l[1])), list: between.filter((l) => l[1] > 200) }, programsAtStage: P.atStage && P.atStage.programs, glAfterStage: P.glAfterStage, firstPaint: P.firstPaint, dup, errors: errors.slice(0, 6) }));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
