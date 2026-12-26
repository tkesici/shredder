// node boot5.cjs URL distDir out.json hold|spin  — one cold boot, Enter clicked at the reveal.
const { chromium } = require('playwright'); const fs = require('fs'); const os = require('os'); const zlib = require('zlib'); const path = require('path');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
(async () => {
  const [url, dist, out, mode] = process.argv.slice(2);
  const b = await chromium.launch({ args: GL }); const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }); const p = await ctx.newPage();
  const errs = []; const reqs = [];
  p.on('pageerror', (e) => errs.push('page ' + e.message)); p.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errs.push(m.type() + ' ' + m.text().slice(0, 200)));
  p.on('response', (r) => r.status() >= 400 && errs.push(r.status() + ' ' + r.url()));
  const t0 = Date.now(); let nav = 0;
  p.on('request', (r) => reqs.push([r.url().replace(/^https?:\/\/[^/]+/, '').split('?')[0], Date.now() - t0]));
  await p.addInitScript(`window.__o = ${JSON.stringify({ hold: mode === 'hold', enter: true })};`); await p.addInitScript({ path: __dirname + '/probe6.js' });
  const l0 = os.loadavg()[0];
  await p.goto(url, { waitUntil: 'commit' }); nav = Date.now() - t0;
  await p.waitForFunction(() => window.__G && window.__G.painted !== null, null, { timeout: 300000, polling: 100 });
  await p.screenshot({ path: out.replace('.json', '.jpg'), type: 'jpeg', quality: 70, timeout: 120000 });
  await p.waitForTimeout(4000);
  const P = await p.evaluate(() => { const G = window.__G; const o = { ...G }; delete o.tex; delete o.texMiB; return o; });
  const before = reqs.filter((r) => r[1] - nav < P.reveal + 50);
  let raw = 0, gz = 0; const sizes = [];
  for (const [u] of before) { const f = path.join(dist, u === '/' ? 'index.html' : decodeURIComponent(u)); let s = 0, g = 0; try { const buf = fs.readFileSync(f); s = buf.length; g = /\.(js|css|html|json|gltf|svg)$/.test(f) ? zlib.gzipSync(buf, { level: 6 }).length : s; } catch (e) { s = -1; } raw += Math.max(0, s); gz += Math.max(0, g); sizes.push([u, s, g]); }
  const cnt = {}; for (const [u] of reqs) cnt[u] = (cnt[u] || 0) + 1; const dup = Object.entries(cnt).filter(([, n]) => n > 1);
  const lb = P.long.filter((l) => l[0] < P.reveal), lm = P.long.filter((l) => l[0] >= P.reveal && l[0] < P.painted);
  const mx = (a) => Math.max(0, ...a.map((l) => l[1]));
  const sum = { url, mode, load: [+l0.toFixed(2), +os.loadavg()[0].toFixed(2)], reveal: Math.round(P.reveal), click: Math.round(P.click), stage: Math.round(P.stage), painted: Math.round(P.painted), progReveal: P.atReveal.live, progStage: P.atStage.live, texReveal: [P.atReveal.texLive, P.atReveal.texMiB, P.atReveal.texUnk], texStage: [P.atStage.texLive, P.atStage.texMiB], linkReveal: P.atReveal.n.linkProgram,
    glAfterStage4s: P.after.length, reqBefore: before.length, rawMB: +(raw / 1e6).toFixed(2), gzMB: +(gz / 1e6).toFixed(2), dup, longBefore: { n: lb.length, sum: lb.reduce((s, l) => s + l[1], 0), max: mx(lb), over250: lb.filter((l) => l[1] > 250).length }, longBetween: { n: lm.length, max: mx(lm), over250: lm.filter((l) => l[1] > 250) }, errs: errs.slice(0, 5) };
  fs.writeFileSync(out, JSON.stringify({ sum, P, reqs, sizes }));
  console.log(JSON.stringify(sum));
  await b.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
