// walk.cjs <port> <outdir> — F3: a walking and a sprinting lead in each tier. Per frame: which shadow maps are redrawn, how
// far the lead has moved since each map was last drawn (the lag a player sees), and, with the grain off, the difference
// between the frame as shown and the same frame with both maps forced fresh (0 = every shadow is under its caster).
const { R, L, save } = require('./rl.cjs');
const fs = require('fs');
const [port, out] = [+process.argv[2], process.argv[3]];
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port);
  const log = { port, bootMs, runs: {} };
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  for (const tier of ['full', 'reduced', 'minimal']) {
    for (const sprint of [false, true]) {
      const res = await page.evaluate(({ tier, sprint }) => {
        const { stageScene: s, THREE } = window.__shredder; const rig = s.lightRig; const r = s.engine.renderer;
        s.engine.setQualityTier(tier);
        const look = s.engine.post.look; s.engine.setFilmLook({ ...look, grain: 0 });
        s.elapsed = 40; rig.paletteStep = 0; rig.lastBeatPulse = 0;
        s.playerX = 3; s.playerZ = 1.6; s.velocityX = 0; s.velocityZ = 0;
        s.setMoveInput(0, 0, false);
        for (let i = 0; i < 4; i++) { s.hype = 0.3; s.beatPulse = 0; s.update(1 / 30); s.cullCrowd(); s.engine.render(s.camera, performance.now()); }
        s.setMoveInput(-1, 0, sprint);
        const cam = new THREE.PerspectiveCamera(30, r.domElement.width / r.domElement.height, 0.1, 80);
        const grab = () => { const c = document.createElement('canvas'); c.width = r.domElement.width; c.height = r.domElement.height; const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(r.domElement, 0, 0); return ctx.getImageData(0, 0, c.width, c.height).data; };
        const drawn = { hero: [s.playerX, s.playerZ], stage: [s.playerX, s.playerZ] };
        const frames = []; let pair = null; let worst = { diff: -1 };
        for (let i = 0; i < 14; i++) {
          s.hype = 0.3; s.beatPulse = 0; s.update(1 / 30);
          const upd = [rig.followSpot.shadow.needsUpdate, rig.key.shadow.needsUpdate];
          if (upd[0]) drawn.hero = [s.playerX, s.playerZ];
          if (upd[1]) drawn.stage = [s.playerX, s.playerZ];
          const lagHero = Math.hypot(s.playerX - drawn.hero[0], s.playerZ - drawn.hero[1]);
          const lagStage = Math.hypot(s.playerX - drawn.stage[0], s.playerZ - drawn.stage[1]);
          cam.position.set(s.playerX + 0.5, 1.25 + 3.2, s.playerZ + 4.2); cam.lookAt(s.playerX, 1.25 + 0.2, s.playerZ - 0.6); cam.updateMatrixWorld(true);
          s.cullCrowd(); s.engine.render(cam, performance.now());
          const calls = r.info.render.calls;
          let diff = null;
          if (i >= 5) {
            const shown = grab(); const shownUrl = r.domElement.toDataURL('image/jpeg', 0.92);
            rig.key.shadow.needsUpdate = true; rig.followSpot.shadow.needsUpdate = true;
            s.engine.render(cam, performance.now());
            const fresh = grab();
            let mx = 0, n = 0; for (let k = 0; k < shown.length; k += 4) { const d = Math.max(Math.abs(shown[k] - fresh[k]), Math.abs(shown[k + 1] - fresh[k + 1]), Math.abs(shown[k + 2] - fresh[k + 2])); if (d > mx) mx = d; if (d > 8) n++; }
            diff = [mx, n];
            if (n > worst.diff) worst = { diff: n, frame: i, shown: shownUrl, fresh: r.domElement.toDataURL('image/jpeg', 0.92) };
            // the forced refresh must not help the next frame: put the maps back to what the game would hold
            drawn.hero = [s.playerX, s.playerZ]; drawn.stage = [s.playerX, s.playerZ];
          }
          frames.push({ i, upd: (upd[0] ? 'H' : '-') + (upd[1] ? 'S' : '-'), calls, lagHero: +lagHero.toFixed(4), lagStage: +lagStage.toFixed(4), diff, x: +s.playerX.toFixed(3) });
        }
        s.setMoveInput(0, 0, false);
        s.engine.setFilmLook(look);
        return { frames, worst, speed: Math.hypot(s.velocityX, s.velocityZ) };
      }, { tier, sprint });
      const key = `${tier}_${sprint ? 'sprint' : 'walk'}`;
      const fr = res.frames;
      log.runs[key] = {
        speed: +res.speed.toFixed(2),
        pattern: fr.map((f) => f.upd).join(' '),
        calls: fr.map((f) => f.calls).join(' '),
        maxLagHeroM: Math.max(...fr.slice(2).map((f) => f.lagHero)),
        maxLagStageM: Math.max(...fr.slice(2).map((f) => f.lagStage)),
        maxPixelDiff: Math.max(...fr.filter((f) => f.diff).map((f) => f.diff[0])),
        maxPixelsOver8: Math.max(...fr.filter((f) => f.diff).map((f) => f.diff[1])),
        worstFrame: res.worst.frame,
      };
      if (res.worst.shown) { save(`${out}/w_${key}_shown.jpg`, res.worst.shown); save(`${out}/w_${key}_fresh.jpg`, res.worst.fresh); }
    }
  }
  log.errors = errors;
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log(JSON.stringify(log, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
