// B1 check: placements must not depend on what the body does when a fingering is first asked for,
// and the hand must stay on its place while walking / running / jumping.
// usage: node b1.cjs PORT "alex/strat,alex/ibanez,..."
const { openHarness } = require('./h.cjs');
(async () => {
  const port = +process.argv[2] || 5184; const pairs = (process.argv[3] || 'alex/strat,alex/ibanez,alex/bass,maya/strat,maya/classical,maya/bass,devon/bass,chloe/strat').split(',').map((p) => p.split('/'));
  const chars = [...new Set(pairs.map((p) => p[0]))];
  const { browser, page, errors } = await openHarness(port, { chars });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  for (const [ch, g] of pairs) {
    const out = await page.evaluate(({ ch, g }) => {
      const H = window.H, M = window.M, T = H.THREE; const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power];
      const wristErr = (ctx) => { const fh = M.fh(ctx); return new T.Vector3().copy(fh.current.wrist).applyMatrix4(ctx.gc.guitarMount.matrixWorld).distanceTo(fh.arm.hand.getWorldPosition(new T.Vector3())); };
      const run = (mode) => {
        const ctx = M.make(ch, g); const rec = [];
        const speed = mode === 'walk' ? 0.5 : mode === 'run' ? 1 : 0; const sprint = mode === 'run';
        M.step(ctx, 30, speed, sprint);
        for (const c of chords) {
          if (mode === 'jump') { ctx.gc.triggerRockJump(c.frets); M.step(ctx, 4); } else ctx.gc.triggerStrum('down', c.frets);
          M.step(ctx, 20, speed, sprint);
          const sh = M.shown(ctx, H.FH.fingeringOn(ctx.spec, c.frets));
          if (mode === 'jump') M.step(ctx, 60);
          rec.push({ name: c.name, wrist: sh.placement.wrist.toArray(), fellBack: sh.fellBack, idle: sh.shown === null });
        }
        // then hold each chord through standing, walking and running and see where the hand is
        let worst = { stand: 0, walk: 0, run: 0 }, reach = { stand: 0, walk: 0, run: 0 }, worstWho = {};
        for (const c of chords) {
          ctx.gc.triggerStrum('down', c.frets); M.step(ctx, 20);
          for (const [k, sp, spr] of [['stand', 0, false], ['walk', 0.5, false], ['run', 1, true]]) {
            for (let i = 0; i < 70; i++) { M.step(ctx, 1, sp, spr); if (i < 12) continue; const e = wristErr(ctx); if (e > worst[k]) { worst[k] = e; worstWho[k] = c.name; } reach[k] = Math.max(reach[k], M.wrist(ctx).reachShare); }
          }
          M.step(ctx, 20);
        }
        return { rec, worst, reach, worstWho };
      };
      const still = run('still'), walk = run('walk'), runn = run('run'), jump = run('jump');
      const diff = (a, b) => Math.max(...a.rec.map((r, i) => Math.hypot(r.wrist[0] - b.rec[i].wrist[0], r.wrist[1] - b.rec[i].wrist[1], r.wrist[2] - b.rec[i].wrist[2])));
      const fb = (a) => a.rec.filter((r) => r.fellBack).map((r) => r.name + (r.idle ? '(idle)' : '')).join(' ');
      const mm = (v) => +(v * 1000).toFixed(2);
      return { fellBack: { still: fb(still), walk: fb(walk), run: fb(runn), jump: fb(jump) }, placementDiffMm: { walk: mm(diff(still, walk)), run: mm(diff(still, runn)), jump: mm(diff(still, jump)) },
        handOffMm: { stand: mm(still.worst.stand), walk: mm(still.worst.walk), run: mm(still.worst.run), who: still.worstWho }, reach: { stand: +still.reach.stand.toFixed(3), walk: +still.reach.walk.toFixed(3), run: +still.reach.run.toFixed(3) },
        afterJumpSolve: { handOffWalk: mm(jump.worst.walk), handOffRun: mm(jump.worst.run), reachWalk: +jump.reach.walk.toFixed(3) } };
    }, { ch, g });
    console.log(`${ch}/${g}: ${JSON.stringify(out)}`);
  }
  if (errors.length) console.log('ERRORS', errors.filter((e) => !/404/.test(e)).slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
