// Time spent posing the lead's arms per frame (StandingGuitarHold.poseArms), renderer-free, on any port.
// node perf_pose.cjs PORT  -> works on the baseline (5173) and on this worktree (5181)
const { openHarness } = require('./h.cjs');
(async () => {
  const port = +process.argv[2] || 5181;
  const { browser, page, errors } = await openHarness(port, { chars: ['alex'] });
  const out = await page.evaluate(() => {
    const H = window.H; const assets = Object.assign({}, H.assets, { initialGuitar: H.assets.allGuitars.get('strat'), initialCharacter: H.assets.getCharacterSync('alex') });
    const gc = new H.GC.GuitaristCharacter(assets); gc.root.position.set(0, 1.25, 0); gc.root.updateMatrixWorld(true);
    const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const isNew = !!H.FH;
    const strum = (i) => { const c = chords[i % chords.length]; if (isNew) gc.triggerStrum('down', c.frets); else gc.triggerStrum('down', Math.min(1, (c.frets.find((f) => f > 0) || 2) / 10), i % 5); };
    const hold = gc.hold; const orig = hold.poseArms.bind(hold); let acc = 0; const times = []; hold.poseArms = (...a) => { const t = performance.now(); orig(...a); acc = performance.now() - t; };
    // fretting part alone (new code only)
    let fretAcc = 0; if (isNew && hold.frettingHand) { const fo = hold.frettingHand.update.bind(hold.frettingHand); hold.frettingHand.update = (...a) => { const t = performance.now(); fo(...a); fretAcc = performance.now() - t; }; }
    const fretTimes = [];
    // warm-up: every chord once (new code: includes every solve) + JIT
    const warm = []; for (let i = 0; i < chords.length * 2; i++) { strum(i); for (let k = 0; k < 12; k++) { gc.update(1 / 60, 0, false, 0, 0.3); warm.push(acc); } }
    for (let rep = 0; rep < 3; rep++) for (let f = 0; f < 600; f++) { if (f % 20 === 0) strum(f / 20); gc.update(1 / 60, f % 200 < 100 ? 0 : 0.5, false, 0, 0.3); if (rep > 0) { times.push(acc); fretTimes.push(fretAcc); } }
    const stat = (v) => { const s = v.slice().sort((a, b) => a - b); return { mean: +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(4), median: +s[s.length >> 1].toFixed(4), p95: +s[Math.floor(s.length * 0.95)].toFixed(4), max: +s[s.length - 1].toFixed(3), n: s.length }; };
    return { isNew, poseArmsMs: stat(times), frettingHandMs: isNew ? stat(fretTimes) : null, warmupMs: stat(warm) };
  });
  console.log(port, JSON.stringify(out));
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)).slice(0, 3));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
