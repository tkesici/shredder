// shots.cjs <port> <outdir> <parts> [query]  — deterministic pictures from fixed cameras (palette pinned).
// parts (comma separated): g:<guitar> (seven views of one guitar), D deck props, K drums, R rig, V 3 venues x 4 cams, P program census, E env probes
const { chromium } = require('playwright'); const fs = require('fs');
const S2 = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/s2_lib.cjs');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const [port, OUT, partsArg, query = ''] = process.argv.slice(2);
const parts = partsArg.split(',');
fs.mkdirSync(OUT, { recursive: true });
const log = { port, parts, pics: {}, errors: [] };
const save = () => fs.writeFileSync(`${OUT}/log_${partsArg.replace(/[^a-zA-Z0-9]/g, '_')}.json`, JSON.stringify(log, null, 1));
const W = +(process.env.VW || 960), H = +(process.env.VH || 600);
(async () => {
  const browser = await chromium.launch({ args: GL });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => log.errors.push('PAGEERROR ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') log.errors.push('console.error ' + m.text().slice(0, 300)); });
  const t0 = Date.now();
  await page.goto(`http://localhost:${port}/${query}`);
  await page.waitForFunction(() => !document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder, null, { timeout: 300000 });
  log.bootMs = Date.now() - t0;
  const idle = async () => { await page.waitForTimeout(150); await page.waitForFunction(() => !document.querySelector('.is-loading'), null, { timeout: 500000, polling: 100 }); };
  await page.waitForFunction(() => [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled), null, { timeout: 120000 });
  log.progReveal = await page.evaluate(() => window.__shredder.stageScene.engine.renderer.info.programs.length);
  const firstGuitar = (parts.find((p) => p.startsWith('g:')) || 'g:strat').slice(2);
  if (firstGuitar !== 'strat') { await page.click(`[data-guitar="${firstGuitar}"]`); await idle(); }
  await page.click('#btnEnterStage');
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden') && window.__shredder.stageScene.previewMode === 'off', null, { timeout: 240000 });
  await page.waitForTimeout(2000);
  log.progStage = await page.evaluate(() => window.__shredder.stageScene.engine.renderer.info.programs.length);
  await page.evaluate(() => { const s = window.__shredder.stageScene; cancelAnimationFrame(s.animFrameId); s.__frozen = true; });
  const PIN = 'if (s.engine.post) s.engine.post.frame = 0; s.guitarist.mixer.setTime(1.0); if (s.bassistMixer) s.bassistMixer.setTime(1.0); if (s.drummerMixer) s.drummerMixer.setTime(1.0); ';
  const BASE = { elapsed: 40, palette: +(process.env.PALETTE || 1), hype: 0.3, beat: 0, quality: 0.93 };
  const cam = (c) => page.evaluate((c) => document.querySelector(`[data-cam="${c}"]`).click(), c);
  const det = async (name, o = {}) => { const r = await S2.det(page, `${OUT}/${name}.jpg`, { ...BASE, steps: 40, ...o, pre: PIN + (o.pre || '') }); log.pics[name] = { ...r.stats, ...r.info }; console.log(name, JSON.stringify(log.pics[name])); };
  const rel = (pos, target, fov) => ({ pos, target, fov, rel: true, near: 0.03 });
  const wc = (pos, target, fov) => ({ pos, target, fov, near: 0.05 });
  const Y = 1.25;
  // settle: one chord so the fretting hand is on the neck
  await S2.det(page, null, { ...BASE, steps: 30, pre: PIN + "s.triggerGuitarHit('down', [0, 1, 0, 2, 3, -1]); ", stats: false, noImage: true });
  // guitar-space camera -> world arrays
  const gcam = (pos, target, fov) => page.evaluate(({ pos, target, fov }) => {
    const { stageScene: s, THREE } = window.__shredder; s.scene.updateMatrixWorld(true);
    const g = s.guitarist.guitarModelSlot.children[0]; const sp = s.guitarist.guitarSpec;
    const R = (a) => { const v = new THREE.Vector3(a[0] === 'nut' ? sp.nutX + a[3] : a[0] === 'f12' ? sp.fret12X + a[3] : a[0] === 'pick' ? sp.pickupX + a[3] : a[0] === 'bridge' ? sp.bridgeX + a[3] : a[0], a[1], a[2] + (typeof a[0] === 'string' ? sp.frontZ : 0)); return g.localToWorld(v).toArray(); };
    return { pos: R(pos), target: R(target), fov, near: 0.03 };
  }, { pos, target, fov });
  for (const part of parts) {
    if (part.startsWith('g:')) {
      const g = part.slice(2);
      await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), g); await idle();
      await page.evaluate(() => document.querySelector('[data-stage-venue="hall"]').click()); await idle();
      await cam(1);
      await S2.det(page, null, { ...BASE, steps: 30, pre: PIN + "s.triggerGuitarHit('down', [0, 1, 0, 2, 3, -1]); ", stats: false, noImage: true });
      await det(`${g}_pov_rest`);
      const eye = await page.evaluate(() => window.__shredder.stageScene.camera.position.toArray());
      const neck = await gcam(['nut', 0, 0.01, -0.12], ['nut', 0, 0.01, -0.12], 60);
      const body = await gcam(['pick', 0, 0, 0], ['pick', 0, 0, 0], 60);
      await det(`${g}_pov_neck`, { cam: { pos: eye, target: neck.target, fov: 60, near: 0.03 } });
      await det(`${g}_pov_body`, { cam: { pos: eye, target: body.target, fov: 60, near: 0.03 } });
      await cam(2); await det(`${g}_front`);
      await cam(0);
      await det(`${g}_cu_body`, { cam: await gcam(['pick', -0.16, 0.42, 0.06], ['pick', 0, 0, 0.02], 36) });
      await det(`${g}_cu_board`, { cam: await gcam(['f12', -0.13, 0.2, 0.0], ['f12', 0, 0, 0.04], 34) });
      await det(`${g}_cu_head`, { cam: await gcam(['nut', -0.1, 0.26, 0.06], ['nut', 0, 0, 0.05], 34) });
      await det(`${g}_launch`, { pre: "s.setPreviewMode('guitar'); s.previewGuitarSpin = 0.45; s.isDraggingCam = true; " });
      await det(`${g}_launch_b`, { pre: "s.previewGuitarSpin = 2.6; " });
      await S2.det(page, null, { ...BASE, steps: 20, pre: PIN + "s.isDraggingCam = false; s.setPreviewMode('off'); ", stats: false, noImage: true });
    } else if (part === 'C') {
      // experiment only: the lead's strat with a real clear coat (MeshPhysicalMaterial) against the baked low roughness
      await cam(0);
      const views = async (tag) => {
        await det(`cc_${tag}_cu_body`, { cam: await gcam(['pick', -0.16, 0.42, 0.06], ['pick', 0, 0, 0.02], 36) });
        await det(`cc_${tag}_back`, { cam: await gcam(['pick', 0.05, -0.5, -0.2], ['pick', 0.1, 0, 0.0], 40) });
        await det(`cc_${tag}_launch`, { pre: "s.setPreviewMode('guitar'); s.previewGuitarSpin = 0.45; s.isDraggingCam = true; " });
        await S2.det(page, null, { ...BASE, steps: 20, pre: PIN + "s.isDraggingCam = false; s.setPreviewMode('off'); ", stats: false, noImage: true });
      };
      await views('std');
      log.ccPrograms0 = await page.evaluate(() => window.__shredder.stageScene.engine.renderer.info.programs.length);
      await page.evaluate(() => {
        const { stageScene: s, THREE } = window.__shredder;
        const swap = (root) => root.traverse((o) => { if (o.isMesh && o.material && o.material.metalnessMap && o.name !== 'GuitarDetailParts') { const m = o.material; const p = new THREE.MeshPhysicalMaterial({ map: m.map, normalMap: m.normalMap, roughnessMap: m.roughnessMap, metalnessMap: m.metalnessMap, roughness: 3.2, metalness: 1, envMapIntensity: m.envMapIntensity, clearcoat: 1, clearcoatRoughness: 0.05 }); p.normalScale.copy(m.normalScale); o.material = p; } });
        swap(s.guitarist.guitarModelSlot); swap(s.previewCloseUpSlot);
      });
      await views('phys');
      log.ccPrograms1 = await page.evaluate(() => window.__shredder.stageScene.engine.renderer.info.programs.length);
    } else if (part === 'D') {
      await cam(0);
      await det('d_tps');
      await det('d_amp', { cam: wc([-4.0, Y + 0.7, -1.7], [-4.8, Y + 0.38, -2.85], 36) });
      await det('d_wedge', { cam: wc([1.35, Y + 0.75, 3.75], [2.0, Y + 0.17, 4.78], 36) });
      await det('d_pedal', { cam: wc([0.55, Y + 0.6, 2.2], [0.1, Y + 0.04, 2.95], 40) });
      await det('d_mic', { cam: wc([-0.95, Y + 1.5, 2.85], [-1.35, Y + 1.42, 3.5], 36) });
      await det('d_micbase', { cam: wc([-0.75, Y + 0.6, 2.75], [-1.35, Y + 0.12, 3.45], 36) });
      await det('d_strap', { cam: rel([0.3, 1.52, 0.62], [0.08, 1.36, 0.1], 26) });
      await det('d_strapback', { cam: rel([-0.25, 1.5, -0.7], [0, 1.3, 0], 30) });
      await det('d_cable', { cam: wc([-1.3, Y + 0.5, 2.0], [-2.3, Y + 0.01, 2.4], 36) });
    } else if (part === 'K') {
      await cam(0);
      await det('k_kit', { cam: wc([1.7, Y + 1.5, -1.0], [0, Y + 0.85, -3.3], 40) });
      await det('k_kick', { cam: wc([0.5, Y + 0.85, -1.9], [0, Y + 0.75, -3.0], 36) });
      await det('k_snare', { cam: wc([-1.0, Y + 1.55, -2.5], [-0.3, Y + 1.0, -3.35], 34) });
      await det('k_cymbal', { cam: wc([0.2, Y + 2.0, -2.3], [0.75, Y + 1.5, -3.2], 34) });
      await det('k_riser', { cam: wc([2.6, Y + 0.6, -1.3], [1.2, Y + 0.25, -2.5], 36) });
    } else if (part === 'R') {
      await cam(0);
      await det('r_truss', { cam: wc([1.0, Y + 2.0, 3.2], [5.5, Y + 6.9, -0.5], 46) });
      await det('r_trussnear', { cam: wc([7.2, Y + 1.7, 2.8], [8.4, Y + 2.6, 4.4], 40) });
      await det('r_pa', { cam: wc([5.0, Y + 2.5, 7.4], [7.4, Y + 5.9, 4.5], 30) });
      await det('r_heads', { cam: wc([0.5, Y + 4.4, -1.0], [-1.2, Y + 6.7, -4.4], 40) });
      await det('r_backdrop', { cam: wc([0, Y + 1.7, 1.5], [0, Y + 2.8, -5.1], 50) });
      for (const v of ['club', 'festival']) {
        await page.evaluate((v) => document.querySelector(`[data-stage-venue="${v}"]`).click(), v); await idle();
        await det(`r_backdrop_${v}`, { cam: wc([0, Y + 1.7, 1.5], [0, Y + 2.8, -5.1], 50) });
        await det(`r_truss_${v}`, { cam: wc([1.0, Y + 2.0, 3.2], [5.5, Y + (v === 'club' ? 5.1 : 6.9), -0.5], 46) });
        if (v === 'festival') await det('r_tower', { cam: wc([2.5, 2.2, 9.0], [0, 6.5, 14.5], 46) });
      }
      await page.evaluate(() => document.querySelector('[data-stage-venue="hall"]').click()); await idle();
    } else if (part === 'V') {
      for (const v of ['hall', 'club', 'festival']) {
        await page.evaluate((v) => document.querySelector(`[data-stage-venue="${v}"]`).click(), v); await idle();
        for (const c of [0, 1, 2, 3]) { await cam(c); await det(`v_${v}_${c}`); }
      }
      await page.evaluate(() => document.querySelector('[data-stage-venue="hall"]').click()); await idle(); await cam(0);
    } else if (part === 'E') {
      // what polished metal has to reflect: a mirror ball, a satin one and a lacquered black one beside the lead, per venue
      await cam(0);
      await page.evaluate(() => { const { stageScene: s, THREE } = window.__shredder; const g = new THREE.Group(); g.name = '__probe';
        const mk = (x, m) => { const o = new THREE.Mesh(new THREE.SphereGeometry(0.11, 48, 32), m); o.position.set(x, 1.25 + 1.15, 2.3); g.add(o); };
        mk(-0.6, new THREE.MeshStandardMaterial({ color: 0xe0e2e6, metalness: 1, roughness: 0.05 })); mk(-0.3, new THREE.MeshStandardMaterial({ color: 0xe0e2e6, metalness: 1, roughness: 0.3 })); mk(0.9, new THREE.MeshStandardMaterial({ color: 0x050505, metalness: 0, roughness: 0.08 }));
        s.scene.add(g); });
      for (const v of ['hall', 'club', 'festival']) {
        await page.evaluate((v) => document.querySelector(`[data-stage-venue="${v}"]`).click(), v); await idle();
        await det(`e_${v}`, { cam: wc([0.1, Y + 1.35, 3.6], [0.05, Y + 1.15, 2.3], 40) });
      }
      await page.evaluate(() => { const s = window.__shredder.stageScene; const g = s.scene.getObjectByName('__probe'); s.scene.remove(g); document.querySelector('[data-stage-venue="hall"]').click(); }); await idle();
    } else if (part === 'P') {
      log.census = await page.evaluate(() => {
        const { stageScene: s } = window.__shredder; const r = s.engine.renderer; const props = r.properties;
        const byProg = new Map();
        s.scene.traverse((o) => { if (!o.isMesh && !o.isPoints && !o.isLine) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { const p = props.get(m); const progs = p.programs ? [...p.programs.values()] : (p.currentProgram ? [p.currentProgram] : []); for (const pr of progs) { const k = pr.id; if (!byProg.has(k)) byProg.set(k, { id: pr.id, name: pr.name, type: m.type, users: new Set() }); let n = o.name || o.parent?.name || o.type; byProg.get(k).users.add(`${n}${o.isInstancedMesh ? '[inst]' : ''}${o.isSkinnedMesh ? '[skin]' : ''}:${m.name || m.type}${m.map ? '+map' : ''}${m.normalMap ? '+n' : ''}${m.roughnessMap ? '+r' : ''}${m.metalnessMap ? '+m' : ''}${m.aoMap ? '+ao' : ''}${m.emissiveMap ? '+e' : ''}${m.vertexColors ? '+vc' : ''}${m.side === 2 ? '+DS' : ''}${m.transparent ? '+T' : ''}`); } } });
        return { total: r.info.programs.length, all: r.info.programs.map((p) => `${p.id}:${p.name}:${p.usedTimes}`), scene: [...byProg.values()].map((x) => ({ id: x.id, name: x.name, users: [...x.users].slice(0, 14) })) };
      });
    }
    save();
  }
  log.progEnd = await page.evaluate(() => window.__shredder.stageScene.engine.renderer.info.programs.length);
  save(); console.log('errors', JSON.stringify(log.errors.slice(0, 6)), 'boot', log.bootMs, 'programs', log.progReveal, log.progStage, log.progEnd);
  await browser.close();
})().catch((e) => { console.error('FAILED', e); save(); process.exit(1); });
