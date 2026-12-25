// Boot / stage-entry measurement run for Shredder under software GL.
//   node run.cjs --url http://localhost:5173/ --out out/dev_async [--sync] [--profile] [--three]
//                [--steps boot,settle,frames,chars,enter,cams,guitars,venues] [--w 1280 --h 720] [--mbit 10 --rtt 40]
// Always go through tools/gpu-run.sh. Writes <out>.json (+ <out>.boot.cpuprofile / <out>.settle.cpuprofile with --profile).
//   --sync    every program link, texture upload and draw is followed by a blocking GPU round trip (per-item cost)
//   --three   also dump three.js-level materials/programs/textures through window.__shredder (dev server only)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');

const argv = process.argv.slice(2);
const flag = (n) => argv.includes('--' + n);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const url = opt('url', 'http://localhost:5173/');
const out = opt('out', 'out/run');
const steps = new Set(opt('steps', 'boot,settle,enter').split(','));
const W = +opt('w', 1280), H = +opt('h', 720);
const mbit = +opt('mbit', 0), rtt = +opt('rtt', 0);
const here = __dirname;

// Runs in the page: three.js-level inventory joined to the probe's GL records.
function dumpThree() {
  const S = window.__shredder; const s = S.stageScene; const r = s.engine.renderer; const props = r.properties; const P = window.__probe;
  const programs = (r.info.programs || []).map((p) => ({ id: p.id, gl: P.progIdOf(p.program), name: p.name, type: p.type, used: p.usedTimes, key: p.cacheKey }));
  const mats = new Map(); const texs = new Map(); const geos = new Map(); const rows = [];
  const pathOf = (o) => { const a = []; for (let n = o; n && a.length < 7; n = n.parent) a.push(n.name || n.type); return a.reverse().join('/'); };
  const shown = (o) => { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; };
  const SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'lightMap', 'envMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'specularMap', 'specularColorMap', 'specularIntensityMap', 'sheenColorMap', 'transmissionMap', 'displacementMap', 'gradientMap', 'matcap'];
  const defaultKey = new S.THREE.Material().customProgramCacheKey();
  const noteTex = (t, user) => {
    let e = texs.get(t.uuid);
    if (!e) {
      const im = t.image || {}; const tp = props.get(t);
      e = { uuid: t.uuid.slice(0, 8), name: t.name, w: im.width || 0, h: im.height || 0, img: im.constructor ? im.constructor.name : typeof im, data: im.data ? im.data.constructor.name : undefined, format: t.format, type: t.type, colorSpace: t.colorSpace, genMips: t.generateMipmaps, min: t.minFilter, mag: t.magFilter, aniso: t.anisotropy, wrap: [t.wrapS, t.wrapT], repeat: [t.repeat.x, t.repeat.y], flipY: t.flipY, rt: !!t.isRenderTargetTexture, cls: t.constructor.name, gl: P.texIdOf(tp && tp.__webglTexture), users: [] };
      texs.set(t.uuid, e);
    }
    if (e.users.length < 12 && !e.users.includes(user)) e.users.push(user);
  };
  const noteMat = (m) => {
    let e = mats.get(m.uuid);
    if (e) return e;
    const mp = props.get(m); const maps = {};
    for (const k of SLOTS) if (m[k]) { maps[k] = m[k].uuid.slice(0, 8); noteTex(m[k], (m.name || m.type) + '.' + k); }
    if (m.uniforms) for (const [k, u] of Object.entries(m.uniforms)) if (u && u.value && u.value.isTexture) { maps['u:' + k] = u.value.uuid.slice(0, 8); noteTex(u.value, (m.name || m.type) + '.u:' + k); }
    const ck = m.customProgramCacheKey();
    e = { uuid: m.uuid.slice(0, 8), type: m.type, name: m.name, side: m.side, shadowSide: m.shadowSide, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, alphaHash: m.alphaHash, vertexColors: m.vertexColors, fog: m.fog, flatShading: !!m.flatShading, toneMapped: m.toneMapped, depthWrite: m.depthWrite, depthTest: m.depthTest, blending: m.blending, premultipliedAlpha: m.premultipliedAlpha, dithering: m.dithering, polygonOffset: m.polygonOffset, wireframe: !!m.wireframe,
      rough: m.roughness, metal: m.metalness, envMapIntensity: m.envMapIntensity, clearcoat: m.clearcoat, clearcoatRoughness: m.clearcoatRoughness, sheen: m.sheen, transmission: m.transmission, iridescence: m.iridescence, anisotropy: m.anisotropy, specularIntensity: m.specularIntensity, ior: m.ior, emissive: m.emissive ? m.emissive.getHex() : undefined, emissiveIntensity: m.emissiveIntensity, color: m.color ? m.color.getHex() : undefined,
      normalScale: m.normalScale ? [m.normalScale.x, m.normalScale.y] : undefined, defines: m.defines, customKey: ck === defaultKey ? '' : String(ck).slice(0, 60), hasOBC: m.onBeforeCompile !== S.THREE.Material.prototype.onBeforeCompile, maps,
      programs: mp && mp.programs ? [...mp.programs.values()].map((p) => p.id) : [], current: mp && mp.currentProgram ? mp.currentProgram.id : null, objs: 0 };
    mats.set(m.uuid, e);
    return e;
  };
  const noteGeo = (g) => {
    let e = geos.get(g.uuid);
    if (!e) { let bytes = 0; const attrs = {}; for (const [k, a] of Object.entries(g.attributes)) { attrs[k] = a.itemSize + (a.normalized ? 'n' : '') + ':' + (a.array ? a.array.constructor.name.replace('Array', '') : a.data ? 'il' : '?'); bytes += a.array ? a.array.byteLength : 0; } if (g.index) bytes += g.index.array.byteLength; e = { uuid: g.uuid.slice(0, 8), attrs, verts: g.attributes.position ? g.attributes.position.count : 0, index: g.index ? g.index.count : 0, bytes, morph: Object.keys(g.morphAttributes || {}).length, users: 0 }; geos.set(g.uuid, e); }
    e.users++; return e;
  };
  const visit = (root, where) => root && root.traverse((o) => {
    if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
    const g = o.geometry ? noteGeo(o.geometry) : null;
    for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
      if (!m) continue; const me = noteMat(m); me.objs++;
      rows.push({ where, path: pathOf(o), kind: o.type, skinned: !!o.isSkinnedMesh, bones: o.skeleton ? o.skeleton.bones.length : 0, instanced: !!o.isInstancedMesh, count: o.count, instColor: !!o.instanceColor, cast: o.castShadow, recv: o.receiveShadow, shown: shown(o), culled: o.frustumCulled, order: o.renderOrder, mat: me.uuid, geo: g ? g.uuid : null });
    }
  });
  visit(s.scene, 'stage'); visit(s.thumbScene, 'thumbs');
  for (const [id, g] of S.assets.allGuitars) visit(g.root, 'tpl:guitar:' + id);
  for (const [id, c] of S.assets.allCharacters) visit(c.template, 'tpl:char:' + id);
  for (const [id, v] of s.venueCache) if (v.root.parent !== s.venueRoot) visit(v.root, 'venue:' + id);
  const sec = S.assets.secondary; visit(sec.bassistTemplate, 'tpl:bassist'); visit(sec.drummerTemplate, 'tpl:drummer'); (sec.crowdTemplates || []).forEach((t, i) => visit(t, 'tpl:crowd' + i));
  const lights = []; s.scene.traverse((o) => { if (o.isLight) lights.push({ type: o.type, cast: !!o.castShadow, shown: shown(o), map: o.shadow && o.shadow.mapSize ? [o.shadow.mapSize.x, o.shadow.mapSize.y] : undefined }); });
  const env = s.scene.environment; if (env) noteTex(env, 'scene.environment');
  return { memory: { ...r.info.memory }, render: { ...r.info.render }, programs, materials: [...mats.values()], textures: [...texs.values()], geometries: [...geos.values()], rows, lights, pixelRatio: r.getPixelRatio(), size: [r.domElement.width, r.domElement.height], shadowType: r.shadowMap.type, toneMapping: r.toneMapping, fog: s.scene.fog ? s.scene.fog.constructor.name : null };
}

// Runs in the page: average frame cost over n animation frames.
function frameStats(n) {
  return new Promise((resolve) => { const P = window.__probe; let i = 0; let d0 = 0; let t0 = 0; const f = (t) => { if (i === 0) { d0 = P.draws.count; t0 = t; } if (i++ === n) resolve({ frames: n, drawsPerFrame: (P.draws.count - d0) / n, msPerFrame: +((t - t0) / n).toFixed(1) }); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
}

(async () => {
  const res = { args: argv, url, viewport: [W, H], startedAt: new Date().toISOString(), loadAvgStart: require('os').loadavg(), snapshots: [], three: {}, frames: {}, errors: [], stepMs: {} };
  const save = () => { fs.mkdirSync(path.dirname(path.resolve(here, out)), { recursive: true }); fs.writeFileSync(path.resolve(here, out + '.json'), JSON.stringify(res)); };
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => res.errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') res.errors.push('console.error ' + m.text().slice(0, 300)); });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  if (mbit) { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: rtt, downloadThroughput: (mbit * 1e6) / 8, uploadThroughput: (mbit * 1e6) / 8 }); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); }
  await page.addInitScript(`window.__probeOpts = ${JSON.stringify({ sync: flag('sync'), syncBootOnly: flag('sync'), ...JSON.parse(opt('opts', '{}')) })};`);
  await page.addInitScript(fs.readFileSync('/tmp/claude-0/s/767637191183/scratchpad/wf/loadaudit/probe.js', 'utf8'));
  const snap = async (label) => { const s = await page.evaluate((l) => window.__probe.snapshot(l), label); res.snapshots.push(s); console.log(label, JSON.stringify(s)); return s; };
  const three = async (label) => { if (!flag('three')) return; try { res.three[label] = await page.evaluate(dumpThree); } catch (e) { res.errors.push('three ' + label + ' ' + e.message); } };
  const frames = async (label, n = 4) => { try { res.frames[label] = await page.evaluate(frameStats, n); console.log('frames', label, JSON.stringify(res.frames[label])); } catch (e) { res.errors.push('frames ' + label + ' ' + e.message); } };
  const stopProfile = async (name) => { if (!flag('profile')) return; const { profile } = await cdp.send('Profiler.stop'); fs.writeFileSync(path.resolve(here, `${out}.${name}.cpuprofile`), JSON.stringify(profile)); };
  const startProfile = async () => { if (!flag('profile')) return; await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); };
  const collect = async () => Object.assign(res, await page.evaluate(() => { const P = window.__probe; return { glInfo: P.glInfo(), marks: P.marks, phases: P.phases, long: P.long, gaps: P.gaps, programs: P.programs, textures: P.textures, uploads: P.uploads, slowDraws: P.slowDraws, drawSync: P.drawSync, texSync: P.texSync, skipped: P.skipped, renderbuffers: P.renderbuffers, bitmaps: P.bitmaps, buffers: P.buffers, draws: P.draws, mipmaps: P.mipmaps, resources: P.resources(), probeErrors: P.errors, timeOrigin: performance.timeOrigin, nowAtCollect: performance.now() }; }));
  const waitFrames = (n) => page.evaluate((k) => new Promise((resolve) => { const f = () => (k-- <= 0 ? resolve() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const step = async (name, fn) => { if (!steps.has(name)) return; const t = Date.now(); try { await fn(); } catch (e) { res.errors.push(`step ${name}: ${e.message}`); console.log('STEP FAILED', name, e.message); } res.stepMs[name] = Date.now() - t; await collect().catch(() => {}); save(); };

  try {
    await startProfile();
    const t0 = Date.now();
    await step('boot', async () => {
      await page.goto(url);
      await page.waitForFunction(() => window.__probe && window.__probe.marks.some((m) => m[1] === 'launch-painted'), null, { timeout: 420000, polling: 50 });
      res.bootWallMs = Date.now() - t0;
      res.atLaunch = await page.evaluate(() => window.__probe.atLaunch); res.snapshots.push(res.atLaunch); console.log('launch-dom', JSON.stringify(res.atLaunch));
      await snap('launch-painted');
      const m = await cdp.send('Performance.getMetrics'); res.navStartSec = (m.metrics.find((x) => x.name === 'NavigationStart') || {}).value;
      await stopProfile('boot');
      await three('launch');
    });
    await step('settle', async () => {
      await startProfile();
      await page.waitForFunction(() => window.__probe.marks.some((m) => m[1] === 'buttons-enabled'), null, { timeout: 420000, polling: 100 });
      await page.waitForTimeout(1500);
      await snap('settled');
      await stopProfile('settle');
      await three('settled');
    });
    await step('frames', async () => {
      await frames('launch_look');
      if (flag('three')) { // dev only: the same frame without the seven dock thumbnails (issue #6)
        await page.evaluate(() => { const s = window.__shredder.stageScene; s.__savedSlots = s.thumbSlots; s.thumbSlots = []; });
        await frames('launch_look_nothumbs');
        await page.evaluate(() => { const s = window.__shredder.stageScene; s.thumbSlots = s.__savedSlots; });
      }
    });
    await step('chars', async () => {
      for (const c of ['devon', 'chloe', 'maya', 'alex']) { await page.click(`[data-char="${c}"]`); await waitFrames(3); await snap('char_' + c); }
      await page.click('#btnPreviewGuitar'); await waitFrames(3); await snap('preview_guitar'); await frames('launch_guitar');
      await page.click('#btnPreviewLook'); await waitFrames(2);
    });
    await step('enter', async () => {
      await page.click('#btnEnterStage');
      await waitFrames(4);
      await snap('stage');
      await frames('stage_tps');
      await three('stage');
    });
    await step('cams', async () => {
      for (const c of [1, 2, 3, 0]) { await page.evaluate((k) => document.querySelector(`[data-cam="${k}"]`).click(), c); await waitFrames(3); await snap('cam' + c); if (c === 1) await frames('stage_pov'); }
    });
    await step('guitars', async () => {
      for (const g of ['sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass', 'strat']) { await page.evaluate((k) => document.querySelector(`[data-stage-guitar="${k}"]`).click(), g); await waitFrames(3); await snap('guitar_' + g); }
    });
    await step('venues', async () => {
      for (const v of ['club', 'festival', 'hall']) { await page.evaluate((k) => document.querySelector(`[data-stage-venue="${k}"]`).click(), v); await waitFrames(3); await snap('venue_' + v); }
      await three('end');
    });
  } finally {
    await collect().catch((e) => res.errors.push('collect ' + e.message));
    res.loadAvgEnd = require('os').loadavg();
    save();
    await browser.close();
    console.log('errors', JSON.stringify(res.errors));
    console.log('stepMs', JSON.stringify(res.stepMs), 'bootWallMs', res.bootWallMs);
  }
})().catch((e) => { console.error(e); process.exit(1); });
