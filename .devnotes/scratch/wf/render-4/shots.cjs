// shots.cjs <port> <outdir> <parts> [query] — deterministic pictures and numbers from identical cameras on any build.
// parts: A = ambient occlusion set (first-person hand, 0.8 m guitar close-up, feet, mic base, lead front, amp, drums) with AO on/off ratios
//        P = play views (3 venues x third/first person) + deck chroma share; W = wide views (hall front/arena, club front, festival arena)
//        F = follow-spot disc size; C = close-ups
const { R, det, freezeAll, save } = require('../render-review/s2_lib.cjs');
const fs = require('fs');
const [port, out, parts = 'A', query = ''] = [+process.argv[2], process.argv[3], process.argv[4], process.argv[5]];
const Y = 1.25;
const CAMS = ['tps', 'pov', 'front', 'arena'];
const base = { elapsed: 40, beat: 0, hype: 0.3, palette: 0 };
const CLOSE = {
  guitar08: { rel: true, pos: [0.05, 1.12, 0.95], target: [-0.12, 1.02, 0.18], fov: 26 },
  feet: { rel: true, pos: [1.0, 0.4, 1.5], target: [0, 0.05, -0.2], fov: 34 },
  mic_base: { pos: [-1.6, Y + 1.5, 4.9], target: [-1.2, Y, 2.7], fov: 38 },
  mic_base_near: { pos: [-0.7, Y + 0.3, 4.3], target: [-1.35, Y + 0.02, 3.45], fov: 30 },
  lead_front: { rel: true, pos: [0.7, 1.45, 3.3], target: [0, 0.95, 0], fov: 36 },
  amp: { pos: [-3.5, Y + 0.85, -0.6], target: [-5.2, Y + 0.4, -2.75], fov: 36 },
  drums: { pos: [1.9, Y + 1.5, 0.0], target: [-0.1, Y + 0.85, -3.35], fov: 40 },
  floor_graze: { pos: [-3.2, Y + 0.28, 4.6], target: [2.2, Y, -2.2], fov: 46 },
  beams: { pos: [6.5, Y + 1.7, 7.0], target: [-0.5, Y + 4.4, -3.2], fov: 52 },
  wedge_pedals: { pos: [1.3, Y + 0.9, 2.6], target: [0.6, Y + 0.05, 4.7], fov: 42 },
  truss_pa: { pos: [-2.0, Y + 1.2, 6.5], target: [-7.5, Y + 4.2, 3.5], fov: 50 },
  tripod: { pos: [-5.4, Y + 1.25, -0.9], target: [-7.3, Y + 0.75, -3.2], fov: 40 },
  band: { pos: [-1.0, Y + 1.6, 3.2], target: [-2.6, Y + 0.9, -2.6], fov: 58 },
  fretboard: { rel: true, pos: [0.75, 1.42, 0.75], target: [0.42, 1.22, 0.2], fov: 22 },
};
(async () => {
  const VW = +(process.env.VW || 960), VH = +(process.env.VH || 600);
  const { browser, page, errors, bootMs } = await R.open(port, { spy: false, query, width: VW, height: VH });
  const log = { port, bootMs, stats: {} };
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await freezeAll(page);
  const isNew = await page.evaluate(() => typeof window.__shredder.stageScene.engine.setQualityTier === 'function');
  await page.evaluate(() => {
    const s = window.__shredder.stageScene;
    const c = document.createElement('canvas'); const ctx = c.getContext('2d', { willReadFrequently: true });
    window.__grab = () => { const src = s.engine.renderer.domElement; c.width = src.width; c.height = src.height; ctx.drawImage(src, 0, 0); return ctx.getImageData(0, 0, c.width, c.height); };
    // Share of pixels of `a` darker than `b` by more than 10 % / 25 %, and the lowest ratio, inside a box (luma, pixels above 24/255 in b)
    window.__ratio = (a, b, box) => { const [x0, y0, x1, y1] = box; let n = 0, d10 = 0, d25 = 0, min = 9; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * a.width + x) * 4; const la = 0.2126 * a.data[i] + 0.7152 * a.data[i + 1] + 0.0722 * a.data[i + 2]; const lb = 0.2126 * b.data[i] + 0.7152 * b.data[i + 1] + 0.0722 * b.data[i + 2]; if (lb < 24) continue; n++; const r = la / lb; if (r < 0.9) d10++; if (r < 0.75) d25++; if (r < min) min = r; } return { n, d10: +(100 * d10 / n).toFixed(1), d25: +(100 * d25 / n).toFixed(1), min: +min.toFixed(2) }; };
    // Deck band of a play view: share of pixels whose chroma (max - min channel) exceeds 60/255, and mean chroma
    window.__chroma = (img, y0, y1) => { let n = 0, over = 0, sum = 0; for (let y = y0; y < y1; y++) for (let x = 0; x < img.width; x++) { const i = (y * img.width + x) * 4; const c = Math.max(img.data[i], img.data[i + 1], img.data[i + 2]) - Math.min(img.data[i], img.data[i + 1], img.data[i + 2]); n++; sum += c; if (c > 60) over++; } return { share: +(100 * over / n).toFixed(1), mean: +(sum / n).toFixed(1) }; };
    // Bright disc: pixels at or above a level inside a box, and the widest row of them
    window.__disc = (img, level, box) => { const [x0, y0, x1, y1] = box; let n = 0, widest = 0; for (let y = y0; y < y1; y++) { let run = 0; for (let x = x0; x < x1; x++) { const i = (y * img.width + x) * 4; if (Math.min(img.data[i], img.data[i + 1], img.data[i + 2]) >= level) { n++; run++; } } if (run > widest) widest = run; } return { px: n, across: widest }; };
  });
  const shoot = async (name, opts = {}) => { const r = await det(page, `${out}/${name}.${opts.fmt === 'image/png' ? 'png' : 'jpg'}`, { ...base, steps: 0, ...opts }); log.stats[name] = { ...r.stats, calls: r.info.calls, err: r.info.glError }; return r; };
  const settle = (steps = 90) => det(page, null, { ...base, steps, noImage: true, stats: false });
  const cam = (c) => R.clickCam(page, c);
  const noGrain = isNew ? `s.engine.setFilmLook({ ...s.engine.post.look, grain: 0 });` : '';
  const t0 = Date.now();

  if (parts.includes('A') && isNew) {
    // First person, hall: AO on against AO off in the box round the picking hand
    await cam(1); await settle();
    const pov = await page.evaluate(({ base }) => {
      const s = window.__shredder.stageScene; const e = s.engine; const look = e.post.look;
      const frame = (ao) => { e.setFilmLook({ ...look, grain: 0, ambientOcclusion: ao }); s.hype = base.hype; s.beatPulse = 0; s.update(0); s.cullCrowd(); e.render(s.camera, performance.now()); return window.__grab(); };
      const on = frame(look.ambientOcclusion); const url = e.renderer.domElement.toDataURL('image/png'); const off = frame(0);
      e.setFilmLook(look);
      const W = on.width, H = on.height; const q = (v, n) => Math.round(v * n);
      return { hand: window.__ratio(on, off, [q(640 / 960, W), q(410 / 600, H), W, H]), whole: window.__ratio(on, off, [0, 0, W, H]), url, size: [W, H] };
    }, { base });
    save(`${out}/a_pov.png`, pov.url); log.aoPov = { hand: pov.hand, whole: pov.whole, size: pov.size };
    console.log(port, 'AO first person hand box', JSON.stringify(pov.hand), 'whole', JSON.stringify(pov.whole));
    await cam(2); await settle();
    for (const name of (process.env.AO_SHOTS || 'guitar08,feet,mic_base,mic_base_near,lead_front,amp,drums').split(',')) {
      const r = await page.evaluate(({ spec, base }) => {
        const { stageScene: s, THREE } = window.__shredder; const e = s.engine; const look = e.post.look; const r = e.renderer;
        const c = new THREE.PerspectiveCamera(spec.fov, r.domElement.width / r.domElement.height, 0.05, 120);
        const V = (a) => new THREE.Vector3(a[0], a[1], a[2]); const root = s.guitarist.root;
        c.position.copy(spec.rel ? root.localToWorld(V(spec.pos)) : V(spec.pos)); c.lookAt(spec.rel ? root.localToWorld(V(spec.target)) : V(spec.target)); c.updateMatrixWorld(true);
        s.hype = base.hype; s.beatPulse = 0; s.update(0);
        s.lightRig.update(0, s.elapsed, 0, base.hype, s.playerX, s.playerZ, c);
        const frame = (ao) => { e.setFilmLook({ ...look, grain: 0, ambientOcclusion: ao }); s.lightRig.key.shadow.needsUpdate = true; s.lightRig.followSpot.shadow.needsUpdate = true; e.render(c, performance.now()); return window.__grab(); };
        const on = frame(look.ambientOcclusion); const url = r.domElement.toDataURL('image/png'); const off = frame(0);
        e.setFilmLook(look);
        return { whole: window.__ratio(on, off, [0, 0, on.width, on.height]), url };
      }, { spec: CLOSE[name], base });
      save(`${out}/a_${name}.png`, r.url); log.stats[`a_${name}`] = r.whole;
      console.log(port, `AO ${name}`.padEnd(22), JSON.stringify(r.whole));
    }
  }

  if (parts.includes('P')) {
    // Play views: third and first person in the three venues; deck chroma (rows 430-600 of 600) over four palette steps; follow-spot disc
    const venues = (process.env.VENUES || 'hall,festival,club').split(',');
    log.play = {};
    for (const venue of venues) {
      if (venue !== 'hall' || parts.indexOf('P') > 0) await R.setVenue(page, venue);
      for (const [c, tag] of [[0, 'tps'], [1, 'pov']]) {
        await cam(c); await settle(60);
        const row = { chroma: [], disc: null, halo: null };
        for (const pal of [0, 1, 2, 3]) {
          const name = `p_${venue}_${tag}${pal ? '_pal' + pal : ''}`;
          await det(page, pal === 0 ? `${out}/${name}.jpg` : null, { ...base, steps: 30, palette: pal, noImage: pal !== 0, stats: false });
          if (pal === 0) await shoot(`p_${venue}_${tag}`, { palette: 0 });
          const m = await page.evaluate(() => { const s = window.__shredder.stageScene; s.cullCrowd(); s.engine.render(s.camera, performance.now()); const img = window.__grab(); const H = img.height, W = img.width; const q = (v) => Math.round(v * H / 600);
            return { chroma: window.__chroma(img, q(430), H), disc: window.__disc(img, 200, [0, 0, W, q(300)]), halo: window.__disc(img, 120, [0, 0, W, q(300)]) }; });
          row.chroma.push(m.chroma); if (pal === 0) { row.disc = m.disc; row.halo = m.halo; }
        }
        log.play[`${venue}_${tag}`] = row;
        console.log(port, `${venue} ${tag}`.padEnd(14), 'deck chroma share % (4 palettes)', row.chroma.map((c) => c.share).join(' '), 'mean', row.chroma.map((c) => c.mean).join(' '), 'disc', JSON.stringify(row.disc), 'halo', JSON.stringify(row.halo), 'calls', log.stats[`p_${venue}_${tag}`].calls);
      }
    }
    if (venues[venues.length - 1] !== 'hall') await R.setVenue(page, 'hall');
  }

  if (parts.includes('W')) {
    // Wide views for range: mean luma and clipped share
    for (const venue of ['hall', 'festival', 'club']) {
      if (venue !== 'hall') await R.setVenue(page, venue);
      for (const [c, tag] of [[2, 'front'], [3, 'arena']]) {
        await cam(c); await settle(60);
        const r = await shoot(`w_${venue}_${tag}`);
        console.log(port, `${venue} ${tag}`.padEnd(16), JSON.stringify(r.stats), 'calls', r.info.calls);
      }
    }
    await R.setVenue(page, 'hall');
  }

  if (parts.includes('M') && isNew) {
    // Shadow map sizes: the same frame with a map at its shipped size and at 1024 (MAPS=stage|hero, env MSHOTS)
    await cam(2); await settle();
    for (const which of (process.env.MAPS || 'stage,hero').split(',')) for (const name of (process.env.MSHOTS || 'amp,lead_front').split(',')) {
      const r = await page.evaluate(({ spec, base, which }) => {
        const { stageScene: s, THREE } = window.__shredder; const e = s.engine; const look = e.post.look; const r = e.renderer; const rig = s.lightRig;
        const c = new THREE.PerspectiveCamera(spec.fov, r.domElement.width / r.domElement.height, 0.05, 120);
        const V = (a) => new THREE.Vector3(a[0], a[1], a[2]); const root = s.guitarist.root;
        c.position.copy(spec.rel ? root.localToWorld(V(spec.pos)) : V(spec.pos)); c.lookAt(spec.rel ? root.localToWorld(V(spec.target)) : V(spec.target)); c.updateMatrixWorld(true);
        s.hype = base.hype; s.beatPulse = 0; s.update(0); rig.update(0, s.elapsed, 0, base.hype, s.playerX, s.playerZ, c);
        e.setFilmLook({ ...look, grain: 0 });
        const sh = (which === 'stage' ? rig.key : rig.followSpot).shadow; const was = sh.mapSize.x;
        const frame = (size) => { if (sh.mapSize.x !== size) { sh.mapSize.set(size, size); if (sh.map) sh.map.dispose(); sh.map = null; } rig.key.shadow.needsUpdate = true; rig.followSpot.shadow.needsUpdate = true; e.render(c, performance.now()); return { img: window.__grab(), url: r.domElement.toDataURL('image/png') }; };
        const a = frame(was); const b = frame(1024); frame(was); e.setFilmLook(look);
        let max = 0, n8 = 0, n16 = 0; for (let i = 0; i < a.img.data.length; i += 4) { const d = Math.max(Math.abs(a.img.data[i] - b.img.data[i]), Math.abs(a.img.data[i + 1] - b.img.data[i + 1]), Math.abs(a.img.data[i + 2] - b.img.data[i + 2])); if (d > max) max = d; if (d > 8) n8++; if (d > 16) n16++; }
        return { was, max, n8, n16, a: a.url, b: b.url };
      }, { spec: CLOSE[name], base, which });
      save(`${out}/m_${which}_${name}_${r.was}.png`, r.a); save(`${out}/m_${which}_${name}_1024.png`, r.b);
      log.stats[`m_${which}_${name}`] = { was: r.was, max: r.max, n8: r.n8, n16: r.n16 };
      console.log(port, `map ${which} ${name}`.padEnd(26), `${r.was} -> 1024: max diff ${r.max}/255, px > 8: ${r.n8}, px > 16: ${r.n16}`);
    }
  }

  if (parts.includes('C')) {
    // Free-camera close-ups through the engine (hall), same state on every build
    await cam(2); await settle();
    for (const name of (process.env.CSHOTS || 'tripod,band,floor_graze').split(',')) {
      const r = await shoot(`c_${name}`, { cam: CLOSE[name], fmt: 'image/png' });
      console.log(port, `close ${name}`.padEnd(20), JSON.stringify(r.stats), 'calls', r.info.calls, 'tris', r.info.tris);
    }
  }

  log.ms = Date.now() - t0; log.errors = errors;
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(`${out}/log_${parts}.json`, JSON.stringify(log, null, 1));
  console.log('boot', bootMs, 'work', log.ms, 'errors', JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
