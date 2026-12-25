// Dev-server experiment (uses window.__shredder): which programs each view actually draws with, whether the crowd is
// really culled on the launch screen, and what the crowd / thumbnails cost per frame.  node e1.cjs [port=5173] [out=out/e1]
const fs = require('fs'); const path = require('path'); const os = require('os');
const { chromium } = require('playwright');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const port = +(process.argv[2] || 5173); const out = process.argv[3] || 'out/e1';
(async () => {
  const res = { loadAvgStart: os.loadavg(), used: {}, frames: {}, crowdVisible: {}, errors: [] };
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => res.errors.push('PAGEERROR ' + e.message));
  await page.addInitScript('window.__probeOpts = {};');
  await page.addInitScript(fs.readFileSync(path.join(__dirname, 'probe.js'), 'utf8'));
  await page.goto(`http://localhost:${port}/`);
  await page.waitForFunction(() => window.__probe && window.__probe.marks.some((m) => m[1] === 'launch-painted') && window.__shredder, null, { timeout: 420000, polling: 50 });
  // n frames of the current view: programs used, crowd visibility per frame, draws and ms per frame
  const view = (label, n = 3) => page.evaluate(({ label, n }) => new Promise((resolve) => {
    const P = window.__probe; const s = window.__shredder.stageScene; const vis = []; let i = 0; let d0 = 0; let t0 = 0;
    const f = (t) => {
      if (i === 1) { P.usedStart(); d0 = P.draws.count; t0 = t; }   // frame 0 lets the mode switch settle
      if (i > 1) vis.push(s.crowd.root.visible);
      if (i++ === n + 1) resolve({ label, used: P.usedStop(), crowdVisible: vis, drawsPerFrame: (P.draws.count - d0) / n, msPerFrame: +((t - t0) / n).toFixed(1), programs: P.programs.filter((p) => p.tLink !== undefined).length });
      else requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }), { label, n });
  const run = async (label, setup) => { try { if (setup) await page.evaluate(setup); const v = await view(label); res.used[label] = v.used; res.frames[label] = { drawsPerFrame: v.drawsPerFrame, msPerFrame: v.msPerFrame, programs: v.programs }; res.crowdVisible[label] = v.crowdVisible; console.log(label, JSON.stringify(res.frames[label]), 'crowdVisible', JSON.stringify(v.crowdVisible), 'programs used', v.used.length); } catch (e) { res.errors.push(label + ' ' + e.message); } };
  await run('launch_look');
  await run('launch_look_nocrowd', () => { const s = window.__shredder.stageScene; s.__cull = s.cullCrowd; s.cullCrowd = () => { s.crowd.root.visible = false; }; });
  await run('launch_look_nocrowd_nothumbs', () => { const s = window.__shredder.stageScene; s.__slots = s.thumbSlots; s.thumbSlots = []; });
  await page.evaluate(() => { const s = window.__shredder.stageScene; s.cullCrowd = s.__cull; s.thumbSlots = s.__slots; });
  await run('launch_guitar', () => window.__shredder.stageScene.setPreviewMode('guitar'));
  await run('stage_tps', () => { const s = window.__shredder.stageScene; s.setPreviewMode('off'); s.setCameraMode(0); });
  await run('stage_pov', () => window.__shredder.stageScene.setCameraMode(1));
  await run('stage_front', () => window.__shredder.stageScene.setCameraMode(2));
  await run('stage_arena', () => window.__shredder.stageScene.setCameraMode(3));
  Object.assign(res, await page.evaluate(() => { const P = window.__probe; return { marks: P.marks, programs: P.programs.map((p) => ({ id: p.id, type: p.type, name: p.name, lights: p.lights, tLink: p.tLink, defines: p.defines })) }; }));
  res.loadAvgEnd = os.loadavg();
  fs.writeFileSync(path.resolve(__dirname, out + '.json'), JSON.stringify(res));
  await browser.close();
  console.log('errors', JSON.stringify(res.errors), 'marks', JSON.stringify(res.marks));
})().catch((e) => { console.error(e); process.exit(1); });
