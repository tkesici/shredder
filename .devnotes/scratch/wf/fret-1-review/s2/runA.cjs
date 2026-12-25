// Sampled heap allocations per frame in THIRD person (the release stage measured first person only), incl. bass notes. node runA.cjs PORT
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const port = +process.argv[2];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 2, settleMs: 1500 });
  const cdp = await page.context().newCDPSession(page);
  await page.evaluate(async () => {
    const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const mod = await import('/src/theory/chords.ts'); const chords = [...mod.CHORD_BANKS.open, ...mod.CHORD_BANKS.power];
    for (let i = 0; i < 300; i++) { s.update(1 / 60); if (i % 6 === 0) await sleep(130); }           // queues drain in real time
    for (const c of chords) { s.triggerGuitarHit('down', c.frets); for (let i = 0; i < 12; i++) s.update(1 / 60); }
    for (let m = 28; m < 40; m++) { s.triggerBassNote(m); for (let i = 0; i < 10; i++) s.update(1 / 60); }
    for (let i = 0; i < 2000; i++) s.update(1 / 60);                                                    // warm the JIT
    window.__go = (frames, every) => { for (let i = 0; i < frames; i++) { if (every && i % every === 0) { s.triggerGuitarHit('down', chords[(i / every) % 20].frets); s.triggerBassNote(28 + ((i / every) % 12)); } s.update(1 / 60); } };
    window.__go(600, 20);
  });
  for (const [label, frames, every] of [['third person, chord held', 3000, 0], ['third person, chord + bass note change every 20 frames', 3000, 20], ['third person, change every 6 frames (interrupted changes)', 3000, 6]]) {
    await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 128 });
    await page.evaluate(({ frames, every }) => window.__go(frames, every), { frames, every });
    const { profile } = await cdp.send('HeapProfiler.stopSampling');
    const by = new Map(); let total = 0, ours = 0;
    const walk = (n, inside) => { const cf = n.callFrame; const file = cf.url.replace(/^.*\/src\//, 'src/').replace(/\?.*$/, '').replace(/^.*deps\//, 'three:'); const now = inside || (cf.functionName === 'update' && /StageScene/.test(cf.url)); if (now && n.selfSize) { by.set(`${cf.functionName || '(anon)'} ${file}:${cf.lineNumber + 1}`, (by.get(`${cf.functionName || '(anon)'} ${file}:${cf.lineNumber + 1}`) || 0) + n.selfSize); total += n.selfSize; if (/FrettingHand|GuitarHoldPose|GuitaristCharacter|PovViewmodel|HumanIK|fingering|FretboardGeometry/.test(file)) ours += n.selfSize; } for (const c of n.children || []) walk(c, now); };
    walk(profile.head, false);
    console.log(`${label}: ${frames} frames, ${total} bytes sampled under StageScene.update (${(total / frames).toFixed(1)}/frame); in the fretting-hand files: ${ours}`);
    for (const [k, v] of [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)) console.log('     ', v, k);
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
