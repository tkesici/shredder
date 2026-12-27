// tourprod.cjs URL tier out.json — production build at a fixed tier: prepare club + Les Paul on the launch screen, enter, four cameras, guitar and venue changes of prepared items; GL create/compile/link after stage entry.
const { chromium } = require('playwright'); const fs = require('fs');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
(async () => {
  const [url, tier, out] = process.argv.slice(2);
  const b = await chromium.launch({ args: GL }); const p = await b.newPage({ viewport: { width: 960, height: 600 } });
  const errs = []; const reqs = []; p.on('pageerror', (e) => errs.push('page ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('con ' + m.text().slice(0, 200)));
  p.on('request', (r) => { if (!r.url().startsWith('blob:')) reqs.push(r.url().replace(/^https?:\/\/[^/]+/, '')); });
  await p.addInitScript(`window.__o = {};`); await p.addInitScript({ path: __dirname + '/probe6.js' });
  await p.goto(`${url}?quality=${tier}`);
  await p.waitForFunction(() => window.__G && window.__G.reveal !== null, null, { timeout: 300000, polling: 100 });
  const idle = async () => { await p.waitForTimeout(150); await p.waitForFunction(() => !document.querySelector('.is-loading'), null, { timeout: 400000, polling: 100 }); };
  const waits = {}; const timed = async (name, f) => { const a = Date.now(); await f(); await idle(); waits[name] = Date.now() - a; };
  await timed('launch club', () => p.click('[data-venue="club"]'));
  await timed('launch sunburst', () => p.click('[data-guitar="sunburst"]'));
  await timed('launch hall', () => p.click('[data-venue="hall"]'));
  await timed('launch strat', () => p.click('[data-guitar="strat"]'));
  await timed('enter', async () => { await p.click('#btnEnterStage'); await p.waitForFunction(() => window.__G.painted !== null, null, { timeout: 300000, polling: 100 }); });
  const reqAtStage = reqs.length;
  const lab = (l) => p.evaluate((l) => { window.__label = l; }, l);
  const cams = async (tag) => { for (const c of [1, 2, 3, 0]) { await lab(`${tag} cam ${c}`); await p.evaluate((c) => document.querySelector(`[data-cam="${c}"]`).click(), c); await p.waitForTimeout(1600); } };
  await p.waitForTimeout(1500); await cams('hall/strat');
  await lab('guitar sunburst'); await timed('stage sunburst', () => p.evaluate(() => document.querySelector('[data-stage-guitar="sunburst"]').click())); await p.waitForTimeout(1500);
  await lab('venue club'); await timed('stage club', () => p.evaluate(() => document.querySelector('[data-stage-venue="club"]').click())); await p.waitForTimeout(1500);
  await cams('club/sunburst');
  await p.keyboard.press('KeyK'); await p.keyboard.press('Space'); await p.waitForTimeout(1200);
  await lab('back'); await timed('stage strat', () => p.evaluate(() => document.querySelector('[data-stage-guitar="strat"]').click())); await timed('stage hall', () => p.evaluate(() => document.querySelector('[data-stage-venue="hall"]').click())); await p.waitForTimeout(1500);
  await p.screenshot({ path: out.replace('.json', '.jpg'), type: 'jpeg', quality: 80, timeout: 120000 });
  const P = await p.evaluate(() => { const G = window.__G; const o = { ...G }; delete o.tex; delete o.texMiB; return o; });
  const by = {}; for (const a of P.after) { const k = `${a[4]} | ${a[1]} | inFrame=${a[2]} busy=${a[3]}`; by[k] = (by[k] || 0) + 1; }
  const sum = { url, tier, progReveal: P.atReveal.live, progStage: P.atStage.live, progEnd: P.n.createProgram - P.n.deleteProgram, glAfterStage: P.after.length, by, waits, requestsAfterStage: reqs.slice(reqAtStage), errs };
  fs.writeFileSync(out, JSON.stringify(sum, null, 1)); console.log(JSON.stringify(sum));
  await b.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
