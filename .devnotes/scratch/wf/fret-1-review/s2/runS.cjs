// Scheduling of searches at a simulated 60 fps (fake clock). usage: node runS.cjs PORT char out.json
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs');
const R = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review';
(async () => {
  const port = +process.argv[2]; const char = process.argv[3] || 'alex'; const outFile = process.argv[4];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char, guitar: 'strat', cam: 2, settleMs: 1000 });
  await page.addScriptTag({ path: R + '/rv_page.js' }); await page.evaluate(() => window.RV.init());
  await page.addScriptTag({ path: R + '/s2/rv3_page.js' });
  const res = await page.evaluate(() => {
    const RV = window.RV, X = window.X; X.instrument(); X.fakeClock(true); const out = {};
    // tag searches started from the prepare queue
    const proto = RV.ctx('lead').fh.constructor.prototype; const pn = proto.prepareNext; let inPrepare = 0;
    proto.prepareNext = function (...a) { inPrepare++; try { return pn.apply(this, a); } finally { inPrepare--; } };
    const solve = proto.solve; proto.solve = function (...a) { const n = X.solves.length; const r = solve.apply(this, a); X.solves[n].prepare = inPrepare > 0; X.solves[n].t = X.now; return r; };
    const chords = RV.chordList(); const TUNING = [64, 59, 55, 50, 45, 40];
    const rootMidi = (frets) => { for (let s = 5; s >= 0; s--) if (frets[s] >= 0) return TUNING[s] + frets[s] - 12; return 40; };
    const queues = () => ({ lead: RV.ctx('lead').fh.announced.length, pov: RV.ctx('pov').fh.announced.length, bassist: RV.ctx('bassist').fh.announced.length });
    const fresh = (cam) => { RV.s.guitarist.heldShape = null; RV.s.guitarist.holdState.fingering = null; RV.s.povViewmodel.heldShape = null; RV.s.povViewmodel.fingering = null; RV.setCam(cam); RV.setGuitar('ibanez'); X.steps(2); RV.setGuitar('strat'); };
    const analyse = (from, hitsFrom, frames, ms) => {
      const sol = X.solves.slice(from); const hits = X.hits.slice(hitsFrom); const hitFrames = new Set(hits.map((h) => h.frame));
      const byFrame = new Map(); for (const s of sol) byFrame.set(s.frame, (byFrame.get(s.frame) || []).concat([s]));
      const prep = sol.filter((s) => s.prepare).sort((a, b) => a.t - b.t); let minGap = Infinity; for (let i = 1; i < prep.length; i++) minGap = Math.min(minGap, prep[i].t - prep[i - 1].t);
      let prepAfterHit = Infinity; for (const s of prep) for (const h of hits) { const d = (s.frame - h.frame) * (1000 / 60); if (d >= 0) prepAfterHit = Math.min(prepAfterHit, d); }
      const worst = [...byFrame.entries()].map(([f, a]) => ({ frame: f - (sol[0] ? sol[0].frame : 0), n: a.length, ms: +a.reduce((x, s) => x + s.ms, 0).toFixed(1), who: a.map((s) => s.hand + (s.prepare ? ':queue' : ':demand')).join('+') })).sort((a, b) => b.ms - a.ms);
      return { frames, searches: sol.length, prepare: prep.length, onDemand: sol.length - prep.length, onDemandBy: sol.filter((s) => !s.prepare).reduce((m, s) => (m[s.hand] = (m[s.hand] || 0) + 1, m), {}),
        prepareOnHitFrame: prep.filter((s) => hitFrames.has(s.frame)).length, minMsBetweenPrepare: Number.isFinite(minGap) ? +minGap.toFixed(0) : null, soonestPrepareAfterHitMs: Number.isFinite(prepAfterHit) ? +prepAfterHit.toFixed(0) : null,
        demandOnHitFrame: sol.filter((s) => !s.prepare && hitFrames.has(s.frame)).length, demandOffHitFrame: sol.filter((s) => !s.prepare && !hitFrames.has(s.frame)).map((s) => s.hand + '@' + s.what),
        framesWith2: [...byFrame.values()].filter((a) => a.length > 1).length, worstFrames: worst.slice(0, 4), updateMsMedianNoSearch: ms.noSearch.sort((a, b) => a - b)[Math.floor(ms.noSearch.length / 2)], queuesLeft: queues() };
    };
    const run = (frames, perFrame) => { const from = X.solves.length, hf = X.hits.length; const ms = { noSearch: [] }; for (let i = 0; i < frames; i++) { const n = X.solves.length; perFrame(i); const t = X.step(); if (X.solves.length === n) ms.noSearch.push(+t.toFixed(2)); } return analyse(from, hf, frames, ms); };

    // 1. guitar just changed (nothing held); the player starts playing at once: a new chord every 0.5 s, the bass follows 0.2 s later
    fresh(2); out.s1_queuesAtStart = (X.step(), queues());
    out.s1_playAtOnce = run(20 * 30 + 60, (i) => { if (i % 30 === 0 && i < 600) RV.s.triggerGuitarHit('down', chords[i / 30].frets); if (i % 30 === 12 && i < 600) RV.s.triggerBassNote(rootMidi(chords[(i - 12) / 30].frets)); });
    // 2. nobody plays: how long until all three hands are ready, who goes first
    fresh(2); X.step(); { const from = X.solves.length; let n = 0; const order = []; while ((queues().lead + queues().pov + queues().bassist) > 0 && n < 6000) { const k = X.solves.length; X.step(); n++; if (X.solves.length > k) order.push(X.solves[k].hand[0]); } out.s2_idle = { frames: n, seconds: +(n / 60).toFixed(1), searches: X.solves.length - from, order: order.join('') }; }
    // 3. strumming a known chord every 0.25 s for 10 s right after a change: does the queue ever advance?
    fresh(2); X.step(); RV.s.triggerGuitarHit('down', chords[1].frets); X.step();
    out.s3_strumming = run(600, (i) => { if (i % 15 === 0) RV.s.triggerGuitarHit('down', chords[1].frets); });
    out.s3_then_new_chord = run(3, (i) => { if (i === 0) RV.s.triggerGuitarHit('down', chords[8].frets); });
    // 4. bass notes right after stage entry: the bassist's queue is cleared the way a fresh bassist has it
    { const b = RV.ctx('bassist').fh; b.placements.clear(); b.restPlacements.clear(); b.target = null; const FM = RV.FHmod; }
    X.drainAll(6000);
    { const b = RV.ctx('bassist').fh; b.placements.clear(); b.restPlacements.clear(); b.target = null; }
    out.s4_bassline_unprepared = run(12 * 20, (i) => { if (i % 20 === 0) RV.s.triggerBassNote(40 + i / 20); if (i % 20 === 10) RV.s.triggerGuitarHit('down', chords[0].frets); });
    // 5. guitar changed every 100 ms, 14 times, with a chord held, third person
    X.drainAll(6000); RV.s.triggerGuitarHit('down', chords[8].frets); X.steps(30); const ids = ['sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass', 'strat']; let maxQ = 0; let maxCache = 0;
    out.s5_rapidGuitar = run(14 * 6 + 30, (i) => { if (i % 6 === 0 && i < 84) RV.setGuitar(ids[(i / 6) % 7]); const q = queues(); maxQ = Math.max(maxQ, q.lead, q.pov, q.bassist); maxCache = Math.max(maxCache, RV.ctx('lead').fh.placements.size, RV.ctx('pov').fh.placements.size); });
    out.s5_rapidGuitar.maxQueue = maxQ; out.s5_rapidGuitar.maxCached = maxCache;
    // 6. first person: guitar changed there, then back to third person with a chord held
    X.drainAll(6000); RV.setCam(1); X.steps(5); RV.s.triggerGuitarHit('down', chords[8].frets); X.steps(30);
    out.s6_pov_change = run(400, (i) => { if (i === 0) RV.setGuitar('ibanez'); });
    out.s6_back_to_third = run(4, (i) => { if (i === 0) RV.setCam(2); });
    out.s6_queues_after = queues();
    return out;
  });
  for (const [k, v] of Object.entries(res)) console.log(k, JSON.stringify(v));
  if (outFile) fs.writeFileSync(outFile, JSON.stringify(res));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
