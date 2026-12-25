// s2_aopov.cjs <outdir> — the AO artefact around the first-person hand, and two run-time variants of the AO shader (product untouched).
const { R, det, freezeAll } = require('./s2_lib.cjs');
const fs = require('fs');
const out = process.argv[2];
const Y = 1.25;
(async () => {
  const { browser, page, errors } = await R.open(5192, { spy: false });
  const log = { stats: {} };
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 1, settleMs: 300 });
  await freezeAll(page);
  const base = { elapsed: 40, beat: 0, hype: 0.3, palette: 0 };
  const GUITAR = { rel: true, pos: [0.05, 1.12, 0.95], target: [-0.12, 1.02, 0.18], fov: 26 };
  const patch = (name) => page.evaluate((name) => {
    const m = window.__shredder.stageScene.engine.post.occlusionMaterial; if (!m.__src) m.__src = m.fragmentShader;
    let src = m.__src;
    const need = (s) => { if (!src.includes(s)) throw new Error('not found: ' + s); };
    if (name === 'radius') {
      // The falloff reaches zero where the clamped disk ends, instead of being cut off at full weight
      const a = 'float diskTexels = min(56.0, RADIUS * float(size.y) / (uProjection.y * -p.z * 2.0));'; need(a);
      src = src.replace(a, 'float wanted = RADIUS * float(size.y) / (uProjection.y * -p.z * 2.0); float diskTexels = min(56.0, wanted); float reach = RADIUS * diskTexels / wanted; float reach2 = reach * reach;');
      const b = 'float f = max(RADIUS * RADIUS - vv, 0.0);'; need(b); src = src.replace(b, 'float f = max(reach2 - vv, 0.0);');
      const c = src.match(/float occlusion = sum \* ([0-9.]+);/); if (!c) throw new Error('norm not found');
      src = src.replace(c[0], 'float occlusion = sum * 0.625 / (reach2 * reach2 * reach2);');
    } else if (name === 'nearfade') {
      const a = src.match(/float fade = smoothstep\(([0-9.]+), ([0-9.]+), -p\.z\);/); if (!a) throw new Error('fade not found');
      src = src.replace(a[0], a[0] + ' fade *= smoothstep(0.35, 1.2, -p.z);');
    }
    m.fragmentShader = src; m.needsUpdate = true;
    return src.match(/float diskTexels[^\n]*/)[0].slice(0, 160);
  }, name);
  for (const variant of ['ref', 'radius', 'nearfade']) {
    log[variant] = await patch(variant);
    await R.clickCam(page, 1);
    const r = await det(page, `${out}/pov_${variant}.png`, { ...base, steps: 90, fmt: 'image/png', pre: `s.engine.setFilmLook({ ...s.engine.post.look, grain: 0 })` });
    log.stats[`pov_${variant}`] = r.stats;
    await R.clickCam(page, 2);
    await det(page, null, { ...base, steps: 90, noImage: true, stats: false });
    await det(page, `${out}/guitar_${variant}.png`, { ...base, steps: 0, cam: GUITAR, fmt: 'image/png' });
    await det(page, `${out}/feet_${variant}.jpg`, { ...base, steps: 0, cam: { rel: true, pos: [1.0, 0.4, 1.5], target: [0, 0.05, -0.2], fov: 34 } });
    await det(page, `${out}/front_${variant}.jpg`, { ...base, steps: 0 });
  }
  // AO off, same POV frame, for the ratio picture
  await patch('ref'); await R.clickCam(page, 1);
  await det(page, `${out}/pov_noao.png`, { ...base, steps: 90, fmt: 'image/png', pre: `s.engine.setFilmLook({ ...s.engine.post.look, grain: 0, ambientOcclusion: 0 })` });
  log.errors = errors;
  fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log(JSON.stringify(log));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
