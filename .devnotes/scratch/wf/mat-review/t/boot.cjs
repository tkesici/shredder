// boot.cjs URL distDir out.json — one cold production boot with the spinner, Enter clicked at the reveal (gate-5b probe + own spy for texture bytes).
const { chromium } = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
(async () => {
  const [url, dist, out] = process.argv.slice(2);
  const b = await chromium.launch({ args: GL }); const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }); const p = await ctx.newPage();
  const errs = []; const reqs = [];
  p.on('pageerror', (e) => errs.push('page ' + e.message)); p.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errs.push(m.type() + ' ' + m.text().slice(0, 200)));
  p.on('response', (r) => r.status() >= 400 && errs.push(r.status() + ' ' + r.url()));
  const t0 = Date.now(); let nav = 0;
  p.on('request', (r) => { if (!r.url().startsWith('blob:') && !r.url().startsWith('data:')) reqs.push([r.url().replace(/^https?:\/\/[^/]+/, '').split('?')[0], Date.now() - t0]); });
  await p.addInitScript(`window.__o = ${JSON.stringify({ hold: false, enter: true })};`);
  await p.addInitScript({ path: '/tmp/claude-0/s/767637191183/scratchpad/wf/gate-5b/t/probe5.js' }); await p.addInitScript({ path: __dirname + '/spy.js' });
  const l0 = os.loadavg()[0];
  await p.goto(url, { waitUntil: 'commit' }); nav = Date.now() - t0;
  await p.waitForFunction(() => window.__G && window.__G.painted !== null, null, { timeout: 300000, polling: 100 });
  await p.waitForTimeout(4000);
  const P = await p.evaluate(() => window.__G); const T = await p.evaluate(() => ({ atReveal: window.__spy.atReveal, atStage: window.__spy.atStage, end: window.__spy.snap(), top: window.__spy.top(8), sizes: window.__spy.atReveal.sizes }));
  const before = reqs.filter((r) => r[1] - nav < P.reveal + 50);
  let raw = 0; const sizes = [];
  for (const [u] of before) { const f = path.join(dist, u === '/' ? 'index.html' : decodeURIComponent(u)); let s = 0; try { s = fs.statSync(f).size; } catch (e) { s = -1; } raw += Math.max(0, s); sizes.push([u, s]); }
  const cnt = {}; for (const [u] of reqs) cnt[u] = (cnt[u] || 0) + 1; const dup = Object.entries(cnt).filter(([, n]) => n > 1);
  let total = 0; for (const u of Object.keys(cnt)) { try { total += fs.statSync(path.join(dist, u === '/' ? 'index.html' : decodeURIComponent(u))).size; } catch (e) {} }
  const lb = P.long.filter((l) => l[0] < P.reveal); const mx = (a) => Math.max(0, ...a.map((l) => l[1]));
  const sum = { url, load: [+l0.toFixed(2), +os.loadavg()[0].toFixed(2)], reveal: Math.round(P.reveal), stage: Math.round(P.stage), painted: Math.round(P.painted), progReveal: P.atReveal.live, progStage: P.atStage.live, glAfterStage4s: P.after.length,
    texReveal: [T.atReveal.live.tex, T.atReveal.texMiB], texStage: [T.atStage.live.tex, T.atStage.texMiB], texEnd: [T.end.live.tex, T.end.texMiB], reqBefore: before.length, rawMB: +(raw / 1e6).toFixed(3), reqAll: Object.keys(cnt).length, allMB: +(total / 1e6).toFixed(3), dup, longBefore: { n: lb.length, sum: lb.reduce((s, l) => s + l[1], 0), max: mx(lb) }, errs: errs.slice(0, 5) };
  fs.writeFileSync(out, JSON.stringify({ sum, P, T, reqs, sizes }));
  console.log(JSON.stringify(sum));
  await b.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
