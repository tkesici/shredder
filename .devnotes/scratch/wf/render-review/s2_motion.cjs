// s2_motion.cjs <outdir> [parts]  — trunk only (5192). Parts: w = walking shown-vs-fresh (F3), s = shadow swim under follow-spot motion,
// p = peter-panning close-ups, b = beam behind the lead, j = jump lag, v = venue switch on the live loop.
const { R, det, freezeAll, save } = require('./s2_lib.cjs');
const fs = require('fs');
const [out, parts = 'wspbjv'] = [process.argv[2], process.argv[3]];
const Y = 1.25;
(async () => {
  const { browser, page, errors, bootMs } = await R.open(5192, { spy: false });
  const log = { bootMs };
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 2, settleMs: 300 });
  await page.evaluate(() => {
    const { stageScene: s, THREE } = window.__shredder;
    // Helpers living in the page: grab the canvas as RGBA, diff two grabs.
    const c = document.createElement('canvas'); const ctx = c.getContext('2d', { willReadFrequently: true });
    window.__grab = () => { const src = s.engine.renderer.domElement; c.width = src.width; c.height = src.height; ctx.drawImage(src, 0, 0); return ctx.getImageData(0, 0, c.width, c.height); };
    window.__diff = (a, b, box) => { let max = 0, over8 = 0, over16 = 0, sum = 0, n = 0; const [x0, y0, x1, y1] = box || [0, 0, a.width, a.height];
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * a.width + x) * 4; const d = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2])); if (d > max) max = d; if (d > 8) over8++; if (d > 16) over16++; sum += d; n++; }
      return { max, over8, over16, mean: +(sum / n).toFixed(3), n }; };
    window.__diffImage = (a, b, gain) => { const o = ctx.createImageData(a.width, a.height); for (let i = 0; i < a.data.length; i += 4) { o.data[i] = Math.min(255, Math.abs(a.data[i] - b.data[i]) * gain); o.data[i + 1] = Math.min(255, Math.abs(a.data[i + 1] - b.data[i + 1]) * gain); o.data[i + 2] = Math.min(255, Math.abs(a.data[i + 2] - b.data[i + 2]) * gain); o.data[i + 3] = 255; } c.width = a.width; c.height = a.height; ctx.putImageData(o, 0, 0); return c.toDataURL('image/jpeg', 0.92); };
    window.__url = (img) => { c.width = img.width; c.height = img.height; ctx.putImageData(img, 0, 0); return c.toDataURL('image/png'); };
    window.__freeCam = (spec) => { const r = s.engine.renderer; const cam = new THREE.PerspectiveCamera(spec.fov, r.domElement.width / r.domElement.height, 0.05, 120); cam.position.set(...spec.pos); cam.lookAt(...spec.target); cam.updateMatrixWorld(true); return cam; };
    window.__noGrain = () => { const look = s.engine.post.look; s.engine.setFilmLook({ ...look, grain: 0 }); return look; };
  });
  await freezeAll(page);
  await page.evaluate(() => { const s = window.__shredder.stageScene; s.elapsed = 40; });
  const settle = (steps = 60) => det(page, null, { elapsed: 40, steps, noImage: true, stats: false, palette: 0 });

  if (parts.includes('w')) {
    // F3 spot-check: walk, render what the loop would show, then the same state with both maps forced fresh.
    log.walk = {};
    for (const tier of ['full', 'minimal']) {
      for (const sprint of [false, true]) {
        await settle(30);
        const r = await page.evaluate(({ tier, sprint }) => {
          const s = window.__shredder.stageScene; const rig = s.lightRig; const e = s.engine;
          e.setQualityTier(tier); const look = window.__noGrain();
          s.playerX = -1.5; s.setMoveInput(0, 0, false); for (let i = 0; i < 4; i++) { s.hype = 0.3; s.beatPulse = 0; s.update(1 / 30); s.cullCrowd(); e.render(s.camera, performance.now()); }
          const res = []; let pair = null;
          for (let i = 0; i < 8; i++) {
            s.setMoveInput(1, 0, sprint); s.hype = 0.3; s.beatPulse = 0; const x0 = s.playerX; s.update(1 / 30);
            s.cullCrowd(); e.render(s.camera, performance.now()); const shown = window.__grab();
            const stale = [rig.key.shadow.needsUpdate, rig.followSpot.shadow.needsUpdate];
            rig.key.shadow.needsUpdate = true; rig.followSpot.shadow.needsUpdate = true;
            e.render(s.camera, performance.now()); const fresh = window.__grab();
            const d = window.__diff(shown, fresh); res.push({ step: +(s.playerX - x0).toFixed(3), max: d.max, over8: d.over8 });
            if (i === 5) pair = [window.__url(shown), window.__diffImage(shown, fresh, 8)];
          }
          s.setMoveInput(0, 0, false); e.setFilmLook(look); e.setQualityTier('full');
          return { res, pair };
        }, { tier, sprint });
        const key = `${tier}_${sprint ? 'sprint' : 'walk'}`;
        log.walk[key] = r.res;
        save(`${out}/walk_${key}.png`, r.pair[0]); save(`${out}/walk_${key}_diff_x8.jpg`, r.pair[1]);
        console.log('walk', key, JSON.stringify(r.res));
      }
    }
  }

  if (parts.includes('s')) {
    // Shadow swim: everything static, only the follow spot's aim moves in 1.5 cm steps (as when the lead walks). Edges of
    // shadows cast into the lead's map must not crawl.
    log.swim = {};
    for (const tier of ['full', 'reduced', 'minimal']) {
      const r = await page.evaluate(({ tier, Y }) => {
        const s = window.__shredder.stageScene; const rig = s.lightRig; const e = s.engine;
        e.setQualityTier(tier); const look = window.__noGrain();
        s.playerX = -0.75; s.playerZ = 2.9; s.setMoveInput(0, 0, false);
        for (let i = 0; i < 3; i++) { s.hype = 0.3; s.beatPulse = 0; s.update(0); }
        rig.setQuality(tier);
        const cam = window.__freeCam({ pos: [-1.6, Y + 1.5, 4.9], target: [-1.2, Y, 2.7], fov: 38 });
        const frames = []; const stats = [];
        for (let i = 0; i < 10; i++) {
          rig.update(0, s.elapsed, 0, 0.3, s.playerX + i * 0.015, s.playerZ, cam);
          rig.key.shadow.needsUpdate = true; rig.followSpot.shadow.needsUpdate = true;
          e.render(cam, performance.now()); frames.push(window.__grab());
          if (i > 0) stats.push(window.__diff(frames[i - 1], frames[i]));
        }
        // Control: the same frame twice (dither only)
        e.render(cam, performance.now()); const again = window.__grab(); const control = window.__diff(frames[9], again);
        const pic = [window.__url(frames[4]), window.__diffImage(frames[4], frames[5], 8), window.__diffImage(frames[0], frames[9], 4)];
        e.setFilmLook(look);
        return { stats, control, pic, hero: rig.followSpot.shadow.mapSize.x };
      }, { tier, Y });
      log.swim[tier] = { hero: r.hero, control: r.control, steps: r.stats };
      save(`${out}/swim_${tier}.png`, r.pic[0]); save(`${out}/swim_${tier}_step_diff_x8.jpg`, r.pic[1]); save(`${out}/swim_${tier}_total_diff_x4.jpg`, r.pic[2]);
      console.log('swim', tier, 'hero', r.hero, 'control', JSON.stringify(r.control), 'steps', r.stats.map((x) => `${x.max}/${x.over8}/${x.over16}`).join(' '));
    }
    await page.evaluate(() => { const s = window.__shredder.stageScene; s.engine.setQualityTier('full'); s.playerX = 0; s.playerZ = 1.85; });
  }

  if (parts.includes('p')) {
    // Peter-panning / contact: low, close cameras on feet and bases; full and minimal tier.
    await settle(30);
    const SHOTS = {
      lead_shoes: { rel: true, pos: [0.55, 0.16, 0.95], target: [0.05, 0.03, 0.05], fov: 30 },
      lead_shoes_side: { rel: true, pos: [1.1, 0.12, 0.1], target: [0, 0.04, 0.05], fov: 24 },
      bass_feet: { pos: [-3.6, Y + 0.22, -0.4], target: [-4.6, Y + 0.03, -1.6], fov: 30 },
      mic_base: { pos: [-0.7, Y + 0.3, 4.3], target: [-1.35, Y + 0.02, 3.45], fov: 30 },
      amp_base: { pos: [-3.9, Y + 0.2, -1.2], target: [-4.8, Y + 0.05, -2.85], fov: 30 },
      drum_stands: { pos: [1.2, Y + 0.75, -1.6], target: [0.1, Y + 0.4, -3.3], fov: 32 },
      pedals: { pos: [0.9, Y + 0.35, 4.1], target: [0.0, Y + 0.03, 3.3], fov: 34 },
    };
    for (const tier of ['full', 'minimal']) {
      for (const [name, spec] of Object.entries(SHOTS)) await det(page, `${out}/peter_${name}_${tier}.jpg`, { elapsed: 40, steps: 0, palette: 0, cam: spec, stats: false, pre: `s.engine.setQualityTier('${tier}'); s.lightRig.setQuality('${tier}');` });
    }
    await page.evaluate(() => { const s = window.__shredder.stageScene; s.engine.setQualityTier('full'); s.lightRig.setQuality('full'); });
  }

  if (parts.includes('b')) {
    // A moving-head shaft right behind the lead, seen from the house: does shaft light leak over the silhouette?
    await settle(10);
    const r = await page.evaluate(({ Y }) => {
      const { stageScene: s, THREE } = window.__shredder; const rig = s.lightRig; const e = s.engine; const look = window.__noGrain();
      s.playerX = 0; s.playerZ = 1.85; s.hype = 1; s.beatPulse = 1; s.update(0);
      // Aim mover 2 (origin x = -1.25) by hand so its shaft passes just behind the lead's head and shoulders
      const cam = window.__freeCam({ pos: [0.35, Y + 1.55, 4.4], target: [0, Y + 1.5, 1.85], fov: 22 });
      rig.update(0, s.elapsed, 1, 1, s.playerX, s.playerZ, cam);
      const beams = rig.beams; const m = new THREE.Matrix4(); const origin = rig.beamOrigins[2].clone();
      const target = new THREE.Vector3(0.15, Y, 0.6); const dir = target.clone().sub(origin); const len = dir.length(); dir.normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir); const rad = len * 0.07 * 1.04;
      m.compose(origin, q, new THREE.Vector3(rad, len, rad)); beams.setMatrixAt(2, m); beams.setColorAt(2, new THREE.Color(1, 1, 1).multiplyScalar(12)); beams.instanceMatrix.needsUpdate = true; beams.instanceColor.needsUpdate = true;
      rig.key.shadow.needsUpdate = true; rig.followSpot.shadow.needsUpdate = true;
      e.render(cam, performance.now()); const withBeam = window.__grab();
      rig.haze.visible = false; e.render(cam, performance.now()); const without = window.__grab(); rig.haze.visible = true;
      e.setFilmLook(look);
      return { a: window.__url(withBeam), b: window.__url(without), d: window.__diffImage(withBeam, without, 2) };
    }, { Y });
    save(`${out}/beam_behind.png`, r.a); save(`${out}/beam_behind_nohaze.png`, r.b); save(`${out}/beam_behind_diff_x2.jpg`, r.d);
  }

  if (parts.includes('j')) {
    // Jump: the lead leaves the floor without changing x/z. Does the stage-wide map (redrawn every 2nd/4th frame) trail?
    log.jump = {};
    for (const tier of ['full', 'minimal']) {
      await settle(20);
      const r = await page.evaluate(({ tier }) => {
        const { stageScene: s, controller } = window.__shredder; const rig = s.lightRig; const e = s.engine;
        e.setQualityTier(tier); const look = window.__noGrain();
        for (let i = 0; i < 4; i++) { s.hype = 0.3; s.beatPulse = 0; s.update(1 / 60); s.cullCrowd(); e.render(s.camera, performance.now()); }
        const started = s.triggerRockJump([0, 0, 0, 2, 2, 0]);
        const res = []; let pair = null; let worst = -1;
        for (let i = 0; i < 24; i++) {
          s.hype = 0.3; s.beatPulse = 0; s.update(1 / 60);
          s.cullCrowd(); e.render(s.camera, performance.now()); const shown = window.__grab();
          rig.key.shadow.needsUpdate = true; rig.followSpot.shadow.needsUpdate = true;
          e.render(s.camera, performance.now()); const fresh = window.__grab();
          const d = window.__diff(shown, fresh); const y = s.guitarist.root.position.y;
          res.push({ y: +y.toFixed(3), max: d.max, over8: d.over8 });
          if (d.over8 > worst) { worst = d.over8; pair = [window.__url(shown), window.__diffImage(shown, fresh, 8)]; }
        }
        e.setFilmLook(look); e.setQualityTier('full');
        return { started, res, pair };
      }, { tier });
      log.jump[tier] = { started: r.started, res: r.res };
      if (r.pair) { save(`${out}/jump_${tier}.png`, r.pair[0]); save(`${out}/jump_${tier}_diff_x8.jpg`, r.pair[1]); }
      console.log('jump', tier, r.started, r.res.map((x) => `${x.y}:${x.max}/${x.over8}`).join(' '));
    }
  }

  if (parts.includes('v')) {
    // Venue switches and camera switches on the LIVE loop: every frame's mean luma and interval, to catch a blank or half-built frame.
    await page.evaluate(() => {
      const s = window.__shredder.stageScene; const e = s.engine; const src = e.renderer.domElement;
      const c = document.createElement('canvas'); c.width = 48; c.height = 30; const ctx = c.getContext('2d', { willReadFrequently: true });
      const log = (window.__frames = []); const orig = e.render.bind(e);
      e.render = (cam, now) => { orig(cam, now); ctx.drawImage(src, 0, 0, 48, 30); const d = ctx.getImageData(0, 0, 48, 30).data; let sum = 0, black = 0; for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; sum += l; if (l < 3) black++; } log.push({ t: Math.round(now), venue: s.activeVenueId, cam: s.cameraMode, luma: +(sum / (48 * 30)).toFixed(1), black, err: e.renderer.getContext().getError() }); };
      s.__frozen = false; s.lastTimeMs = performance.now(); s.animFrameId = requestAnimationFrame(s.renderFrame);
    });
    await page.waitForTimeout(2500);
    for (const v of ['club', 'festival', 'hall', 'festival', 'club', 'hall']) { await page.evaluate((x) => document.querySelector(`[data-stage-venue="${x}"]`).click(), v); await page.waitForTimeout(2200); }
    for (const cam of [1, 2, 3, 0, 1, 0]) { await page.evaluate((x) => document.querySelector(`[data-cam="${x}"]`).click(), cam); await page.waitForTimeout(1500); }
    log.live = await page.evaluate(() => window.__frames);
    const f = log.live; const min = Math.min(...f.map((x) => x.luma)); const blank = f.filter((x) => x.luma < 6 || x.black > 48 * 30 * 0.9);
    console.log('live frames', f.length, 'min luma', min, 'blank', blank.length, 'errs', f.filter((x) => x.err).length, 'max interval', Math.max(...f.slice(1).map((x, i) => x.t - f[i].t)));
    console.log(f.map((x) => `${x.venue[0]}${x.cam}:${x.luma}`).join(' '));
  }

  log.errors = errors;
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(`${out}/log_${parts}.json`, JSON.stringify(log, null, 1));
  console.log('errors', JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
