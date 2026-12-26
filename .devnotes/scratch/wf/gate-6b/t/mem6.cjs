// mem6.cjs <port> <label> [specOnly] — dev build: enter, guitar specs, 3 rounds of 7 guitars + 3 venues (memory), tier switches and 4 cams per tier (GL compiles).
const { chromium } = require('playwright'); const fs = require('fs');
const L5 = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const GUITARS = ['strat', 'sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass']; const VENUES = ['club', 'festival', 'hall'];
(async () => {
  const [port, label, specOnly] = process.argv.slice(2); const out = `/tmp/claude-0/s/767637191183/scratchpad/wf/gate-6b/out/mem_${label}.json`;
  const b = await chromium.launch({ args: GL }); const p = await b.newPage({ viewport: { width: 960, height: 600 } });
  const errs = []; p.on('pageerror', (e) => errs.push('page ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('con ' + m.text().slice(0, 200)));
  await p.addInitScript(`window.__o = {};`); await p.addInitScript({ path: __dirname + '/probe6.js' });
  await p.addInitScript(`(() => { const G = WebGL2RenderingContext.prototype; const C = (window.__C = {}); for (const k of ['Buffer', 'VertexArray', 'Framebuffer', 'Renderbuffer', 'Program']) { const c = G['create' + k], d = G['delete' + k]; C[k] = 0; G['create' + k] = function (...a) { C[k]++; return c.apply(this, a); }; G['delete' + k] = function (x) { if (x) C[k]--; return d.call(this, x); }; } C.compile = 0; C.link = 0; const cs = G.compileShader, lp = G.linkProgram; G.compileShader = function (...a) { C.compile++; return cs.apply(this, a); }; G.linkProgram = function (...a) { C.link++; return lp.apply(this, a); }; })();`);
  await p.goto(`http://localhost:${port}/`);
  await p.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 400000 });
  await p.waitForFunction(() => !document.querySelector('.is-loading'), null, { timeout: 400000 });
  await p.click('#btnEnterStage');
  await p.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden') && !document.querySelector('.is-loading'), null, { timeout: 400000 });
  await p.waitForTimeout(1500);
  const R = { label, specs: {}, rounds: [], tiers: [], errs };
  for (const g of GUITARS) { await L5.pickGuitar(p, g); R.specs[g] = await p.evaluate((g) => JSON.parse(JSON.stringify(window.__shredder.assets.allGuitars.get(g).spec)), g); }
  const venue = async (v) => { await p.evaluate((v) => document.querySelector(`[data-stage-venue="${v}"]`).click(), v); await p.waitForTimeout(300); await p.waitForFunction(() => !document.querySelector('.is-loading'), null, { timeout: 300000 }); await p.waitForTimeout(800); };
  const snap = (tag) => p.evaluate((tag) => { const s = window.__shredder.stageScene; const r = s.engine.renderer; const gl = r.getContext(); return { tag, geo: r.info.memory.geometries, tex: r.info.memory.textures, programs: r.info.programs.length, glTex: window.__G.tex.live, texMiB: window.__G.texMiB(), ...window.__C, heap: +(performance.memory.usedJSHeapSize / 1e6).toFixed(1), glErr: gl.getError() }; }, tag);
  if (!specOnly) {
    for (const v of VENUES) await venue(v);
    for (let round = 1; round <= 3; round++) {
      for (const g of GUITARS.slice(1).concat(['strat'])) await L5.pickGuitar(p, g);
      for (const v of VENUES) await venue(v);
      await p.evaluate(() => window.gc && window.gc()); await p.waitForTimeout(1000);
      const sn = await snap('round ' + round); R.rounds.push(sn); console.log(JSON.stringify(sn));
    }
    const c0 = await p.evaluate(() => [window.__C.compile, window.__C.link]);
    for (const t of ['minimal', 'reduced', 'full', 'minimal', 'full']) {
      await p.evaluate((t) => window.__shredder.stageScene.engine.setQualityTier(t), t); await p.waitForTimeout(2500);
      for (const c of [1, 2, 3, 0]) { await p.evaluate((c) => document.querySelector(`[data-cam="${c}"]`).click(), c); await p.waitForTimeout(1500); }
      const sn = await snap('tier ' + t); sn.tierNow = await p.evaluate(() => window.__shredder.stageScene.engine.qualityTier); sn.compileSince = sn.compile - c0[0]; sn.linkSince = sn.link - c0[1]; R.tiers.push(sn); console.log(JSON.stringify(sn));
    }
    await p.screenshot({ path: out.replace('.json', '.jpg'), type: 'jpeg', quality: 70 });
  }
  fs.writeFileSync(out, JSON.stringify(R, null, 1)); console.log('errs', JSON.stringify(errs));
  await b.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
