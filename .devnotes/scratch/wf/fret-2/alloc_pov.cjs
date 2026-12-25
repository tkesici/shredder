// Sampled heap allocations during first-person frames (steady state, with chord changes).  node alloc_pov.cjs PORT
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const port = +process.argv[2];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 1, settleMs: 1500 });
  const client = await page.context().newCDPSession(page);
  await page.evaluate(async () => {
    const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const mod = await import('/src/theory/chords.ts'); const chords = [...mod.CHORD_BANKS.open, ...mod.CHORD_BANKS.power];
    // let every queue drain, and play every chord once
    for (let i = 0; i < 400; i++) { s.update(1 / 60); await sleep(15); }
    for (let k = 0; k < chords.length; k++) { s.triggerGuitarHit('down', chords[k].frets); for (let i = 0; i < 12; i++) s.update(1 / 60); }
    window.__run = (frames, hitEvery) => { for (let i = 0; i < frames; i++) { if (hitEvery && i % hitEvery === 0) s.triggerGuitarHit('down', chords[(i / hitEvery) % chords.length].frets); s.hype = 0.3; s.beatPulse = 0; s.update(1 / 60); } };
  });
  const sample = async (label, frames, hitEvery) => {
    await client.send('HeapProfiler.enable'); await client.send('HeapProfiler.collectGarbage');
    await client.send('HeapProfiler.startSampling', { samplingInterval: 256 });
    await page.evaluate(({ frames, hitEvery }) => window.__run(frames, hitEvery), { frames, hitEvery });
    const { profile } = await client.send('HeapProfiler.stopSampling');
    const by = new Map(); let total = 0;
    const walk = (n, inUpdate) => { const cf = n.callFrame; const isUpdate = inUpdate || (cf.functionName === 'update' && /StageScene/.test(cf.url)); if (isUpdate && n.selfSize) { const key = `${cf.functionName || '(anon)'} ${cf.url.replace(/^.*\/src\//, 'src/').replace(/\?.*$/, '').replace(/^.*deps\//, 'three:')}`; by.set(key, (by.get(key) || 0) + n.selfSize); total += n.selfSize; } for (const c of n.children || []) walk(c, isUpdate); };
    walk(profile.head, false);
    const top = [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
    console.log(`${port} ${label}: ${frames} frames, sampled bytes allocated under StageScene.update: ${total} (${(total / frames).toFixed(1)} per frame)`);
    for (const [k, v] of top) console.log('    ', v, k);
  };
  await sample('first person, idle', 3000, 0);
  await sample('first person, a chord change every 20 frames', 3000, 20);
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)).slice(0, 3));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
