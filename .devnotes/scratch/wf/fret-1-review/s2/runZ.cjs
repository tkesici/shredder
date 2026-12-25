// Odds and ends: hand model build time per rig; what the hand does when a view is shown again after chords were played in the other view.
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const R = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review';
(async () => {
  const port = +process.argv[2];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 2, settleMs: 1000 });
  await page.addScriptTag({ path: R + '/rv_page.js' }); await page.evaluate(() => window.RV.init()); await page.addScriptTag({ path: R + '/s2/rv3_page.js' });
  const res = await page.evaluate(async () => {
    const RV = window.RV, X = window.X; X.instrument(); X.fakeClock(true); const out = {};
    const IK = await import('/src/engine/HumanIK.ts'); const SU = await import('/node_modules/.vite/deps/three_examples_jsm_utils_SkeletonUtils__js.js').catch(() => null);
    // hand model build time: on the live rigs' templates, via the game's own switch
    const times = {};
    for (const char of ['devon', 'chloe', 'maya', 'alex']) {
      const t0 = X.rnow(); document.querySelector(`[data-char="${char}"]`).click(); const total = X.rnow() - t0;
      const ctx = RV.ctx('lead'); const arm = ctx.fh.arm; const t1 = X.rnow(); let hm = null; try { hm = IK.createHandModel(ctx.model, arm); } catch (e) { hm = String(e); } const one = X.rnow() - t1;
      times[char] = { setCharacterMs: +total.toFixed(1), createHandModelMs: +one.toFixed(1), skinVertices: hm && hm.skin ? hm.skin.count : hm, triangles: hm && hm.skin ? hm.skin.triangles.length / 3 : null };
      X.steps(3);
    }
    out.times = times;
    // stale pose when a view comes back
    const chords = RV.chordList(); const pick = (n) => chords.find((c) => c.name === n).frets;
    RV.setCam(2); X.steps(3); X.drainAll(8000);
    RV.s.triggerGuitarHit('down', pick('E')); X.steps(40); RV.setCam(1); X.steps(40);           // first person now shows E
    RV.setCam(2); X.steps(5); RV.s.triggerGuitarHit('down', pick('G5 (High)')); X.steps(120);   // played in third person, long ago
    RV.setCam(1); X.step(); const pov = RV.ctx('pov').fh; out.povOnReveal = { changeProgressFirstFrame: +pov.changeProgress.toFixed(2), strumEnergy: +RV.s.povViewmodel.strumEnergy.toFixed(2) };
    X.steps(40); RV.s.triggerGuitarHit('down', pick('E')); X.steps(120);                           // played in first person, long ago
    RV.setCam(2); X.step(); const lead = RV.ctx('lead').fh; out.leadOnReveal = { changeProgressFirstFrame: +lead.changeProgress.toFixed(2), strumEnergy: +RV.s.guitarist.strumEnergy.toFixed(2) };
    return out;
  });
  console.log(JSON.stringify(res, null, 1));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
