// viewsB.cjs <port> <outdir> — gate-4b: launch screen, both preview modes, every character and guitar once, headwear; pinned frames.
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/rv.cjs');
const S2 = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/s2_lib.cjs');
const fs = require('fs');
const [port, out] = [+process.argv[2], process.argv[3]];
const PIN = 'if (s.engine.post) s.engine.post.frame = 0; s.guitarist.mixer.setTime(1.0); ';
const BASE = { elapsed: 40, palette: 1, hype: 0.3, beat: 0, stats: false };
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port, { spy: false });
  const log = { port, bootMs, nums: {} };
  const ready = async () => { await page.waitForFunction(() => [...document.querySelectorAll('[data-venue],[data-char],[data-guitar]')].every((x) => !x.disabled), null, { timeout: 120000 }); await page.waitForTimeout(500); };
  const rel = (pos, target, fov) => ({ pos, target, fov, rel: true, near: 0.05 });
  const nums = (name) => page.evaluate(() => {
    const { stageScene: s, THREE } = window.__shredder; const g = s.guitarist; const root = g.root; root.updateMatrixWorld(true);
    const L = (o) => { const v = o.getWorldPosition(new THREE.Vector3()); root.worldToLocal(v); return v.toArray().map((x) => +(x * 1000).toFixed(1)); };
    const bone = (n) => { let b = null; g.model.traverse((o) => { if (o.name === n) b = o; }); return b ? L(b) : null; };
    const hw = g.headBone ? g.headBone.children.filter((c) => /^Custom/.test(c.name)).map((c) => [c.name, +c.rotation.x.toFixed(3)]) : [];
    return { lhand: bone('LeftHand'), rhand: bone('RightHand'), mount: L(g.guitarMount), specLength: +g.guitarSpec.length.toFixed(4), fov: s.camera.fov, near: s.camera.near, camPos: s.camera.position.toArray().map((x) => +x.toFixed(3)), preview: s.previewMode, headwear: hw, visible: g.model.visible };
  }).then((n) => { log.nums[name] = n; });
  await ready();
  await page.screenshot({ path: `${out}/page_launch_initial.jpg`, type: 'jpeg', quality: 85, timeout: 120000 }).catch(() => fs.mkdirSync(out, { recursive: true }));
  fs.mkdirSync(out, { recursive: true });
  await nums('initial');
  await S2.det(page, `${out}/launch_initial.jpg`, { ...BASE, steps: 20, pre: PIN });
  const PAIRS = [['alex', 'strat'], ['devon', 'sunburst'], ['chloe', 'acoustic'], ['maya', 'classical'], ['alex', '12string'], ['devon', 'ibanez'], ['chloe', 'bass']];
  for (const [ch, gt] of PAIRS) {
    await page.click(`[data-char="${ch}"]`); await ready();
    await page.click(`[data-guitar="${gt}"]`); await ready();
    await page.click('#btnPreviewLook'); await page.waitForTimeout(300);
    const tag = `${ch}_${gt}`;
    await S2.det(page, `${out}/look_${tag}.jpg`, { ...BASE, steps: 40, pre: PIN + `s.triggerGuitarHit('down', [0, 1, 0, 2, 3, -1]); ` }); await nums(`look_${tag}`);
    await S2.det(page, `${out}/front_${tag}.jpg`, { ...BASE, steps: 0, pre: 'if (s.engine.post) s.engine.post.frame = 0; ', cam: rel([0.0, 1.15, 2.3], [0, 1.0, 0], 36) });
    await page.click('#btnPreviewGuitar'); await page.waitForTimeout(300);
    await S2.det(page, `${out}/closeup_${gt}.jpg`, { ...BASE, steps: 40, pre: PIN }); await nums(`closeup_${gt}`);
  }
  await page.click('#btnPreviewLook'); await page.waitForTimeout(300);
  // headwear and shades in third person (the candidate tips headwear in first person only)
  for (const hw of ['cap', 'beanie', 'swept']) {
    await page.click(`[data-headwear="${hw}"]`); await page.waitForTimeout(500);
    if (hw === 'cap') { await page.click('#btnToggleShades'); await page.waitForTimeout(400); }
    await S2.det(page, `${out}/head_${hw}.jpg`, { ...BASE, steps: 20, pre: PIN, cam: rel([0.35, 1.72, 0.9], [0, 1.62, 0.02], 30) }); await nums(`head_${hw}`);
  }
  await page.screenshot({ path: `${out}/page_launch_end.jpg`, type: 'jpeg', quality: 85, timeout: 120000 });
  // enter the stage with what is selected (chloe, bass, spiky hair, shades): third person, then front
  await page.click('#btnEnterStage'); await page.waitForTimeout(1500);
  await nums('stage_entry');
  for (const [cam, name] of [[0, 'stage_tps'], [2, 'stage_front'], [3, 'stage_arena']]) { await R.clickCam(page, cam); await S2.det(page, `${out}/${name}.jpg`, { ...BASE, steps: 40, pre: PIN }); await nums(name); }
  await page.screenshot({ path: `${out}/page_stage.jpg`, type: 'jpeg', quality: 85, timeout: 120000 });
  log.info = await page.evaluate(() => { const r = window.__shredder.stageScene.engine.renderer; return { programs: r.info.programs.length, mem: { ...r.info.memory } }; });
  log.errors = errors;
  fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log('done', JSON.stringify(log.errors), JSON.stringify(log.info));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
