// s2_cand.cjs <outdir> — run-time try-outs of cheap changes (nothing in the product is edited): follow-spot flare size, a tower under
// the festival follow spot, neutral-albedo floor pools, a tamer AO near field, clearcoat on the guitar body; plus the picture a
// frame-capped device is left with when G3 hits (0.55 scale + minimal tier).
const { R, det, freezeAll, save } = require('./s2_lib.cjs');
const fs = require('fs');
const out = process.argv[2];
const Y = 1.25;
(async () => {
  const { browser, page, errors, bootMs } = await R.open(5192, { spy: false });
  const log = { bootMs, stats: {} };
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await freezeAll(page);
  const base = { elapsed: 40, beat: 0, hype: 0.3, palette: 0 };
  const shoot = async (name, opts = {}) => { const r = await det(page, `${out}/${name}.jpg`, { ...base, steps: 0, ...opts }); log.stats[name] = r.stats; return r; };
  const cam = (c) => R.clickCam(page, c);
  const settle = (steps = 90) => det(page, null, { ...base, steps, noImage: true, stats: false });

  // 0. Guitar materials (what a clearcoat would have to be applied to)
  log.guitarMaterials = await page.evaluate(() => {
    const s = window.__shredder.stageScene; const res = {};
    const scan = (root, tag) => { const seen = new Map(); root.traverse((o) => { if (!o.isMesh) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (!seen.has(m.uuid)) seen.set(m.uuid, { name: m.name, type: m.type, map: !!m.map, rough: m.roughness, metal: m.metalness, roughMap: !!m.roughnessMap, color: m.color ? m.color.getHexString() : null, meshes: 0, tris: 0 }); const e = seen.get(m.uuid); e.meshes++; e.tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } }); res[tag] = [...seen.values()]; };
    scan(s.guitarist.guitarMount || s.guitarist.root, 'lead');
    return res;
  });

  // 1. Reference frames
  await cam(0); await settle(); await shoot('ref_hall_tps');
  await cam(1); await settle(); await shoot('ref_hall_pov');
  await cam(2); await settle(); await shoot('ref_hall_front');

  // 2. Follow-spot flare: smaller sprite, lower level (run-time wrap of writeGlow for the follow spot's lens only)
  await page.evaluate(() => {
    const rig = window.__shredder.stageScene.lightRig; const orig = rig.writeGlow.bind(rig);
    rig.__flare = null;
    rig.writeGlow = (index, origin, dir, color, level) => {
      orig(index, origin, dir, color, level);
      if (index !== 8 || !rig.__flare) return;
      // Same construction as the product's, with other numbers
      rig.tmpPos.copy(origin).addScaledVector(dir, 0.2);
      const facing = Math.max(0, rig.tmpToEye.copy(rig.tmpEye).sub(rig.tmpPos).normalize().dot(dir)); const direct = facing ** 4;
      const size = 0.16 + direct * rig.__flare.size; rig.tmpScale.set(size, size, 1); rig.tmpMat.compose(rig.tmpPos, rig.tmpEyeQuat, rig.tmpScale);
      rig.glows.setMatrixAt(index, rig.tmpMat); rig.glows.setColorAt(index, rig.tmpColor.copy(color).multiplyScalar(level * (0.25 + direct * rig.__flare.gain)));
    };
  });
  for (const [tag, flare] of [['flareA', { size: 0.5, gain: 0.9 }], ['flareB', { size: 0.35, gain: 0.5 }]]) {
    await page.evaluate((f) => { window.__shredder.stageScene.lightRig.__flare = f; }, flare);
    await cam(0); await settle(30); await shoot(`${tag}_hall_tps`);
    await cam(1); await settle(30); await shoot(`${tag}_hall_pov`);
  }
  // Festival: current, then smaller flare + a truss tower under the lamp
  await page.evaluate(() => { window.__shredder.stageScene.lightRig.__flare = null; });
  await R.setVenue(page, 'festival'); await cam(0); await settle(); await shoot('ref_festival_tps');
  await page.evaluate(({ Y }) => {
    const { stageScene: s, THREE } = window.__shredder; const rig = s.lightRig; rig.__flare = { size: 0.5, gain: 0.9 };
    const p = rig.followSpot.position; const mat = new THREE.MeshStandardMaterial({ color: 0x8c9097, metalness: 0.85, roughness: 0.36 });
    const g = new THREE.Group(); g.name = '__tower';
    for (const [dx, dz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, p.y - 0.3, 0.12), mat); leg.position.set(p.x + dx, (p.y - 0.3) / 2, p.z + dz + 0.9); g.add(leg); }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 1.8), mat); deck.position.set(p.x, p.y - 0.45, p.z + 0.9); g.add(deck);
    for (const h of [0.3, 0.55, 0.8]) { const ring = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 1.52), mat); ring.position.set(p.x, (p.y - 0.3) * h, p.z + 0.9); g.add(ring); }
    s.scene.add(g);
  }, { Y });
  await settle(10); await shoot('tower_festival_tps');
  await cam(1); await settle(60); await shoot('tower_festival_pov');
  await page.evaluate(() => { const s = window.__shredder.stageScene; const g = s.scene.getObjectByName('__tower'); s.scene.remove(g); s.lightRig.__flare = null; });
  await R.setVenue(page, 'hall');

  // 3. Floor pools: the moving heads' DIFFUSE light on the deck with a neutral albedo (the wood's brightest channel), plain and doubled
  const deckVariant = (variant, extra) => page.evaluate(({ variant, extra }) => {
    const s = window.__shredder.stageScene; let n = 0;
    s.venueRoot.traverse((o) => {
      const m = o.material; if (!m || !m.customProgramCacheKey || !String(m.customProgramCacheKey()).startsWith('floor-spots')) return;
      if (!m.__orig) m.__orig = m.onBeforeCompile;
      m.onBeforeCompile = (shader, renderer) => { m.__orig(shader, renderer); if (extra) { const call = 'RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);'; if (!shader.fragmentShader.includes(call)) throw new Error('floor spot call not found'); shader.fragmentShader = shader.fragmentShader.replace(call, call + extra); } };
      m.customProgramCacheKey = () => 'floor-spots' + variant; m.needsUpdate = true; n++;
    });
    return n;
  }, { variant, extra });
  const NEUTRAL = (k) => ` { float nl = saturate(dot(geometryNormal, directLight.direction)); vec3 d = material.diffuseColor; float top = max(d.r, max(d.g, d.b)); reflectedLight.directDiffuse += directLight.color * nl * RECIPROCAL_PI * (vec3(top) * ${k.toFixed(1)} - d); }`;
  for (const [tag, k] of [['poolN1', 1], ['poolN2', 2]]) {
    log[`deck_${tag}`] = await deckVariant('-' + tag, NEUTRAL(k));
    await cam(0); await settle(30); await shoot(`${tag}_hall_tps`);
    await cam(1); await settle(30); await shoot(`${tag}_hall_pov`);
    await cam(2); await settle(30); await shoot(`${tag}_hall_front`);
    await cam(3); await settle(30); await shoot(`${tag}_hall_arena`);
  }
  await R.setVenue(page, 'festival'); await deckVariant('-poolN2', NEUTRAL(2)); await cam(0); await settle(); await shoot('poolN2_festival_tps');
  await R.setVenue(page, 'club'); await deckVariant('-poolN2', NEUTRAL(2)); await settle(); await shoot('poolN2_club_tps');
  await deckVariant('', null); await R.setVenue(page, 'festival'); await deckVariant('', null); await R.setVenue(page, 'hall'); await deckVariant('', null);

  // 4. AO near field: larger epsilon in the estimator's denominator
  const MIC = { pos: [-1.6, Y + 1.5, 4.9], target: [-1.2, Y, 2.7], fov: 38 };
  const FEET = { rel: true, pos: [1.0, 0.4, 1.5], target: [0, 0.05, -0.2], fov: 34 };
  await cam(2); await settle(60);
  await shoot('ao_ref_mic', { cam: MIC }); await shoot('ao_ref_feet', { cam: FEET });
  await cam(1); await settle(60); await shoot('ao_ref_pov');
  for (const [tag, eps] of [['aoE2', '0.020'], ['aoE4', '0.040']]) {
    await page.evaluate((eps) => { const m = window.__shredder.stageScene.engine.post.occlusionMaterial; if (!m.__src) m.__src = m.fragmentShader; if (!m.__src.includes('(vv + 0.004)')) throw new Error('AO epsilon not found'); m.fragmentShader = m.__src.replace('(vv + 0.004)', `(vv + ${eps})`); m.needsUpdate = true; }, eps);
    await cam(2); await settle(30);
    await shoot(`${tag}_mic`, { cam: MIC }); await shoot(`${tag}_feet`, { cam: FEET });
    await cam(1); await settle(60); await shoot(`${tag}_pov`);
  }
  await page.evaluate(() => { const m = window.__shredder.stageScene.engine.post.occlusionMaterial; m.fragmentShader = m.__src; m.needsUpdate = true; });

  // 5. What G3 leaves a capped device with: 0.55 scale + minimal tier, against the normal frame (CSS size unchanged)
  await cam(0); await settle(60);
  await page.evaluate(() => { const e = window.__shredder.stageScene.engine; e.setQualityTier('minimal'); e.renderer.setPixelRatio(0.55); });
  await settle(3); await shoot('g3_pinned_hall_tps');
  await page.evaluate(() => { const e = window.__shredder.stageScene.engine; e.setQualityTier('full'); e.renderer.setPixelRatio(1); });
  await settle(3);

  log.errors = errors;
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log(JSON.stringify(log.guitarMaterials)); console.log('deck', log.deck_poolN1, log.deck_poolN2);
  for (const [k, v] of Object.entries(log.stats)) console.log(k.padEnd(24), JSON.stringify(v));
  console.log('errors', JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
