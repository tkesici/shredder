// s2_alloc.cjs <port> <out.json> — what the frame path allocates: sampling heap profiler (every ~128 bytes, collected objects included)
// over hand-stepped frames; bytes per frame by source file / function.
const { R } = require('./s2_lib.cjs');
const fs = require('fs');
const [port, outFile] = [+process.argv[2], process.argv[3]];
const FRAMES = 90;
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port, { spy: false });
  const cdp = await page.context().newCDPSession(page);
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  await page.evaluate(() => {
    const { stageScene: s, controller } = window.__shredder;
    // The controller's own loop would allocate into the same profile: park it
    window.requestAnimationFrame = () => 0;
    window.__frames = (n, walk) => { let dir = 1; for (let i = 0; i < n; i++) { if (walk) { if (s.playerX > 3) dir = -1; else if (s.playerX < -3) dir = 1; s.setMoveInput(dir, 0, false); } s.hype = 0.3; s.update(1 / 60); s.cullCrowd(); s.engine.render(s.camera, 1000 + i * 16.7); } s.setMoveInput(0, 0, false); };
  });
  const log = { port, bootMs, runs: {} };
  const profile = async (name, cam, walk) => {
    await page.evaluate((c) => document.querySelector(`[data-cam="${c}"]`).click(), cam);
    await page.evaluate(([w]) => window.__frames(30, w), [walk]);   // settle, warm JIT
    await cdp.send('HeapProfiler.collectGarbage');
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 128, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    await page.evaluate(([n, w]) => window.__frames(n, w), [FRAMES, walk]);
    const { profile: p } = await cdp.send('HeapProfiler.stopSampling');
    const sites = new Map(); let total = 0;
    const walkTree = (node, path) => {
      const f = node.callFrame; const file = (f.url || '').replace(/^.*\/(src|node_modules)\//, '$1/').replace(/\?.*$/, '');
      const here = `${file}:${f.functionName || '(anonymous)'}:${f.lineNumber + 1}`;
      if (node.selfSize > 0) {
        total += node.selfSize;
        // Attribute to the nearest frame in the game's own source, with the allocating frame for context
        const own = [...path, here].reverse().find((x) => x.startsWith('src/')) || here;
        const key = own === here ? here : `${own}  <-  ${here}`;
        sites.set(key, (sites.get(key) || 0) + node.selfSize);
      }
      for (const c of node.children || []) walkTree(c, [...path, here]);
    };
    walkTree(p.head, []);
    const top = [...sites.entries()].sort((a, b) => b[1] - a[1]).slice(0, 28).map(([k, v]) => [k, +(v / FRAMES).toFixed(1)]);
    log.runs[name] = { bytesPerFrame: +(total / FRAMES).toFixed(0), top };
    console.log(`\n== ${port} ${name}: ${(total / FRAMES).toFixed(0)} bytes/frame`);
    for (const [k, v] of top) console.log(`   ${String(v).padStart(8)}  ${k}`);
  };
  await profile('TPS_stand', 0, false);
  await profile('TPS_walk', 0, true);
  await profile('POV_stand', 1, false);
  await profile('Front_stand', 2, false);
  log.errors = errors;
  fs.writeFileSync(outFile, JSON.stringify(log, null, 1));
  console.log('errors', JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
