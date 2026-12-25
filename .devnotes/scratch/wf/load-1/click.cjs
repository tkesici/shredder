// click.cjs <url> <out.json> — a player who clicks Enter the moment the launch screen shows: ms from navigation start to the
// reveal and to standing on the stage. Works on any build (reads the DOM only). Boot spinner dropped by the audit's probe.
const { chromium } = require('playwright');
const fs = require('fs');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const [url, outFile] = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript('window.__probeOpts = { noSpinner: true };');
  await page.addInitScript(fs.readFileSync('/tmp/claude-0/s/767637191183/scratchpad/wf/loadaudit/probe.js', 'utf8'));
  // Clicks in the same task that reveals the launch screen and stamps the moment the HUD shows
  await page.addInitScript(`(() => { const t = {}; window.__click = t; const arm = () => { const l = document.getElementById('launchScreen'); const hud = document.getElementById('hudRoot'); if (!l || !hud) return setTimeout(arm, 5);
    new MutationObserver(() => { if (t.reveal === undefined && !l.classList.contains('hidden')) { t.reveal = performance.now(); setTimeout(() => document.getElementById('btnEnterStage').click(), 0); } else if (t.reveal !== undefined && t.stage === undefined && l.classList.contains('hidden')) { t.stage = performance.now(); } }).observe(l, { attributes: true, attributeFilter: ['class'] }); }; arm(); })();`);
  const load0 = require('os').loadavg()[0];
  const profile = process.argv[4] === 'profile';
  const cdp = await page.context().newCDPSession(page);
  if (profile) { await cdp.send('Performance.enable'); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  await page.goto(url);
  await page.waitForFunction(() => window.__click && window.__click.stage !== undefined, null, { timeout: 400000, polling: 100 });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const res = await page.evaluate(() => ({ ...window.__click, firstFrames: performance.now(), programs: window.__probe.programs.length, long: window.__probe.long }));
  res.url = url; res.load = [load0, require('os').loadavg()[0]]; res.errors = errors;
  const between = res.long.filter((l) => l[0] >= res.reveal && l[0] <= res.stage).map((l) => Math.round(l[1]));
  const before = res.long.filter((l) => l[0] < res.reveal).map((l) => Math.round(l[1]));
  res.longBefore = { n: before.length, max: Math.max(0, ...before), over250: before.filter((d) => d > 250).length };
  res.longBetween = { n: between.length, max: Math.max(0, ...between), over250: between.filter((d) => d > 250).length };
  if (profile) {
    const { profile: prof } = await cdp.send('Profiler.stop');
    const nav = (await cdp.send('Performance.getMetrics')).metrics.find((x) => x.name === 'NavigationStart').value;
    const nodes = new Map(prof.nodes.map((n) => [n.id, n])); const parent = new Map(); for (const n of prof.nodes) for (const c of n.children || []) parent.set(c, n.id);
    const times = []; let t = prof.startTime; for (const d of prof.timeDeltas) { t += d; times.push((t / 1e6 - nav) * 1000); }
    const label = (id) => { const f = nodes.get(id).callFrame; return (f.functionName || '(anon)') + '@' + (f.url || '').split('/').pop().split('?')[0] + ':' + f.lineNumber; };
    res.attribution = [];
    for (const [start, dur] of res.long.filter((l) => l[1] > 250 && l[0] <= res.stage + 50)) {
      const self = new Map(); const stacks = new Map(); let n = 0;
      for (let i = 0; i < prof.samples.length; i++) { if (times[i] < start || times[i] > start + dur) continue; n++; const id = prof.samples[i]; self.set(label(id), (self.get(label(id)) || 0) + 1);
        // the game's own frame nearest the leaf
        let a = id; let own = null; while (a !== undefined) { const u = nodes.get(a).callFrame.url || ''; if (/assets\/index-|\/src\//.test(u)) { own = label(a); break; } a = parent.get(a); } stacks.set(own, (stacks.get(own) || 0) + 1); }
      const top = (m) => [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, v]) => `${k} ${Math.round(100 * v / Math.max(1, n))}%`);
      res.attribution.push({ start, dur, when: start < res.reveal ? 'before reveal' : 'reveal..stage', self: top(self), own: top(stacks) });
    }
    for (const a of res.attribution) console.log('LONG', a.start, a.dur, a.when, '\n   self:', a.self.join(' | '), '\n   own :', a.own.join(' | '));
  }
  delete res.long;
  fs.writeFileSync(outFile, JSON.stringify(res));
  console.log(JSON.stringify(res));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
