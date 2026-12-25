// First-person update cost: per-frame time series of StageScene.update() after switching to POV, a steady-state
// figure, and a CPU profile of the steady state.  usage: node prof_pov.cjs PORT out.json [guitar]
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs');
(async () => {
  const port = +process.argv[2]; const outFile = process.argv[3]; const guitar = process.argv[4] || 'strat';
  const { browser, page, errors, bootMs } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar, cam: 0, settleMs: 1500 });
  const client = await page.context().newCDPSession(page);
  await client.send('Profiler.enable'); await client.send('Profiler.setSamplingInterval', { interval: 100 });
  await page.evaluate(() => {
    const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false;
    window.__sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    window.__frames = async (n, waitMs) => { const out = []; for (let i = 0; i < n; i++) { s.hype = 0.3; s.beatPulse = 0; const a = performance.now(); s.update(1 / 60); out.push(+(performance.now() - a).toFixed(2)); if (waitMs) await window.__sleep(waitMs); } return out; };
    window.__chords = async () => (await import('/src/theory/chords.ts').catch(() => null));
  });
  const stat = (a) => { const s = [...a].sort((x, y) => x - y); return { mean: +(a.reduce((p, c) => p + c, 0) / a.length).toFixed(2), med: s[s.length >> 1], p95: s[Math.floor(s.length * 0.95)], max: s[s.length - 1], n: a.length }; };
  const res = { port, guitar, bootMs };
  // third person first: drain whatever is queued, then steady state
  res.tpsFirst = await page.evaluate(() => window.__frames(40, 35));
  res.tpsSteady = stat(await page.evaluate(() => window.__frames(300, 0)));
  // switch to first person; the first frames in real time (35 ms apart, as a 30 fps game would run them)
  await page.evaluate(() => document.querySelector('[data-cam="1"]').click());
  res.povFirst = await page.evaluate(() => window.__frames(60, 35));
  res.povSteadyBefore = stat(await page.evaluate(() => window.__frames(300, 0)));
  // steady state with chord changes every 20 frames (all 20 chords were announced; play them to be sure)
  const play = async (frames) => page.evaluate(async (frames) => {
    const sh = window.__shredder; const s = sh.stageScene; const out = [];
    const mod = await window.__chords(); const chords = mod ? [...mod.CHORD_BANKS.open, ...mod.CHORD_BANKS.power] : null;
    for (let i = 0; i < frames; i++) {
      if (i % 20 === 0) { const k = (i / 20) % 20; if (chords && s.triggerGuitarHit.length >= 2) s.triggerGuitarHit('down', chords[k].frets); else s.triggerGuitarHit('down', undefined, ((k % 10) + 1) / 12, k % 5); }
      s.hype = 0.3; s.beatPulse = 0; const a = performance.now(); s.update(1 / 60); out.push(+(performance.now() - a).toFixed(2));
    }
    return out;
  }, frames);
  res.povPlayWarm = await play(400);
  await client.send('Profiler.start');
  const series = await play(1200);
  const { profile } = await client.send('Profiler.stop');
  res.povPlay = stat(series);
  res.povIdle = stat(await page.evaluate(() => window.__frames(600, 0)));
  // aggregate self time by function
  const byId = new Map(profile.nodes.map((n) => [n.id, n])); const self = new Map(); let total = 0;
  for (let i = 0; i < profile.samples.length; i++) { const n = byId.get(profile.samples[i]); const dt = profile.timeDeltas[i] / 1000; total += dt; const cf = n.callFrame; const key = `${cf.functionName || '(anon)'} ${cf.url.replace(/^.*\/src\//, 'src/').replace(/\?.*$/, '').replace(/^.*node_modules\//, 'nm/')}:${cf.lineNumber + 1}`; self.set(key, (self.get(key) || 0) + dt); }
  const top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => [k, +v.toFixed(1), +(100 * v / total).toFixed(1)]);
  // inclusive time under PovViewmodel.update / FrettingHand.update etc.
  const parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const incl = new Map(); for (let i = 0; i < profile.samples.length; i++) { const dt = profile.timeDeltas[i] / 1000; let id = profile.samples[i]; const seen = new Set(); while (id !== undefined) { const cf = byId.get(id).callFrame; const key = `${cf.functionName || '(anon)'} ${cf.url.replace(/^.*\/src\//, 'src/').replace(/\?.*$/, '').replace(/^.*node_modules\//, 'nm/')}`; if (!seen.has(key)) { seen.add(key); incl.set(key, (incl.get(key) || 0) + dt); } id = parent.get(id); } }
  const inclTop = [...incl.entries()].filter(([k]) => /src\//.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => [k, +v.toFixed(1), +(100 * v / total).toFixed(1)]);
  res.profile = { totalMs: +total.toFixed(1), frames: 1200, top, inclTop };
  res.errors = errors.filter((e) => !/404/.test(e)).slice(0, 5);
  fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
  console.log(port, 'boot', bootMs, 'tpsSteady', JSON.stringify(res.tpsSteady), 'povSteadyBefore', JSON.stringify(res.povSteadyBefore), 'povPlay', JSON.stringify(res.povPlay), 'povIdle', JSON.stringify(res.povIdle));
  console.log('tpsFirst', res.tpsFirst.join(' ')); console.log('povFirst', res.povFirst.join(' '));
  console.log('povPlayWarm(first 100)', res.povPlayWarm.slice(0, 100).join(' '));
  console.log('PROFILE self top:'); for (const t of top.slice(0, 25)) console.log('  ', t[1], 'ms', t[2] + '%', t[0]);
  console.log('PROFILE inclusive (src only):'); for (const t of inclTop.slice(0, 30)) console.log('  ', t[1], 'ms', t[2] + '%', t[0]);
  if (res.errors.length) console.log('errors', res.errors);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
