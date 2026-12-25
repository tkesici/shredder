const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const port = +process.argv[2] || 5182; const char = process.argv[3] || 'alex'; const guitar = process.argv[4] || 'strat';
  const { browser, page, errors, bootMs } = await L.open(port);
  await L.enterStage(page, { char, guitar, cam: 2, settleMs: 1500 });
  const info = await page.evaluate(async () => {
    const { stageScene: s, THREE, assets, controller } = window.__shredder;
    cancelAnimationFrame(s.animFrameId);
    const out = {};
    const g = s.guitarist;
    out.assetsKeys = Object.keys(assets);
    out.assetFns = Object.getOwnPropertyNames(Object.getPrototypeOf(assets)).concat(Object.keys(assets).filter((k) => typeof assets[k] === 'function'));
    out.fh = Object.keys(g.hold.frettingHand);
    out.holdKeys = Object.keys(g.hold);
    out.pov = Object.keys(s.povViewmodel);
    out.controllerKeys = Object.keys(controller).slice(0, 80);
    out.allGuitars = assets.allGuitars ? [...assets.allGuitars.keys()] : null;
    const t0 = performance.now(); for (let i = 0; i < 60; i++) s.update(1 / 60); out.updateMs60 = performance.now() - t0;
    // per-bone vertex counts on the left hand
    const counts = {};
    g.model.traverse((o) => { if (!o.isSkinnedMesh) return; const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight; for (let i = 0; i < si.count; i++) { let best = -1, bw = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } } const name = o.skeleton.bones[best].name; if (/^LeftHand|^LeftForeArm/.test(name)) counts[o.name + ':' + name] = (counts[o.name + ':' + name] || 0) + 1; } });
    out.counts = counts;
    out.cameraMode = s.cameraMode;
    out.stageY = g.root.position.toArray();
    // main.ts helpers for character switching
    out.windowKeys = Object.keys(window.__shredder);
    out.charBtns = [...document.querySelectorAll('[data-char]')].map((b) => b.dataset.char + ':' + b.closest('[id]')?.id);
    out.stageCharBtns = [...document.querySelectorAll('[data-stage-char],[data-stage-guitar]')].map((b) => b.dataset.stageChar || b.dataset.stageGuitar);
    return out;
  });
  console.log(JSON.stringify(info));
  if (errors.length) console.log('ERRORS', errors.slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
