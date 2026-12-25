// Real game loop, real keys: change guitar (PageDown/PageUp) while walking or jumping, then play. usage: node runH.cjs PORT char outDir
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs'); const path = require('path');
(async () => {
  const port = +process.argv[2]; const char = process.argv[3] || 'alex'; const outDir = process.argv[4]; fs.mkdirSync(outDir, { recursive: true });
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char, guitar: 'strat', cam: 2, settleMs: 1500 }); await page.addScriptTag({ path: '/tmp/claude-0/s/767637191183/scratchpad/wf/gate-2/t/compat.js' });
  const state = () => page.evaluate(() => {
    const s = window.__shredder.stageScene; const g = s.guitarist; const fh = window.__compatFH(g.hold.frettingHand); const f = g.holdState.fingering;
    const p = f && f.placements.length ? fh.placements.get(f) : null; const rest = fh.restPlacements.get(3);
    const T = window.__shredder.THREE; const bones = {}; g.model.traverse((o) => { if (o.isBone && ['LeftArm', 'LeftForeArm', 'LeftHand'].includes(o.name) && !bones[o.name]) bones[o.name] = o; });
    g.model.updateWorldMatrix(true, true); const inv = g.guitarMount.matrixWorld.clone().invert();
    const Sh = bones.LeftArm.getWorldPosition(new T.Vector3()), E = bones.LeftForeArm.getWorldPosition(new T.Vector3()), W = bones.LeftHand.getWorldPosition(new T.Vector3());
    const reach = Sh.distanceTo(W) / (Sh.distanceTo(E) + E.distanceTo(W)); W.applyMatrix4(inv);
    return { queue: window.__q(fh), cached: fh.placements.size, shown: !f || !f.placements.length ? 'idle(asked)' : p === rest ? 'IDLE(gave up)' : p ? 'own' : 'not solved', reach: +reach.toFixed(3), offMm: +(fh.current.wrist.distanceTo(W) * 1000).toFixed(2), frets: g.heldShape ? g.heldShape.join(',') : null, guitar: window.__shredder.controller.guitarId ?? null };
  });
  const waitQueue = async (label, maxMs = 40000) => { const t0 = Date.now(); let s; do { await page.waitForTimeout(400); s = await state(); } while (s.queue > 0 && Date.now() - t0 < maxMs); console.log(`${label}: queue ${s.queue} after ${((Date.now() - t0) / 1000).toFixed(1)} s, cached ${s.cached}`); return s; };
  const KEYS = { E: 'KeyY', Em: 'KeyU', A: 'KeyI', Am: 'KeyP', D: 'KeyR', Dm: 'KeyT', G: 'KeyJ', C: 'KeyK', F: 'KeyL', B7: 'KeyN' };
  const play = async (name) => { await page.keyboard.press(KEYS[name]); await page.waitForTimeout(1300); const s = await state(); return s; };
  const closeup = (file) => L.renderFrom(page, path.join(outDir, file), { bone: 'LeftHand', pos: [0.05, 0.16, 0.42], fov: 20 });

  await waitQueue('initial');
  let s = await play('F'); console.log('standing, everything worked out standing: F ->', JSON.stringify(s)); await closeup(`${char}_F_before.jpg`);
  await play('Em');

  // (a) walking while the guitar is changed and the fingerings are worked out
  await page.keyboard.down('KeyD'); await page.waitForTimeout(900);
  await page.keyboard.press('PageDown'); await page.waitForTimeout(300); await page.keyboard.press('PageUp');
  const t0 = Date.now(); let dir = 'KeyD'; let q;
  do { await page.waitForTimeout(1500); await page.keyboard.up(dir); dir = dir === 'KeyD' ? 'KeyA' : 'KeyD'; await page.keyboard.down(dir); q = await state(); } while (q.queue > 0 && Date.now() - t0 < 60000);
  await page.keyboard.up(dir); console.log(`walked ${((Date.now() - t0) / 1000).toFixed(1)} s while the queue drained (left ${q.queue}); guitar ${q.guitar}`);
  await page.waitForTimeout(2500);
  const afterWalk = {}; for (const name of ['F', 'E', 'Am', 'C', 'G']) { afterWalk[name] = await play(name); if (name === 'F') await closeup(`${char}_F_after_walk.jpg`); }
  console.log('after walking during the change (standing now):', JSON.stringify(afterWalk));

  // (b) jumping while the guitar is changed and the fingerings are worked out
  await play('Em');
  await page.keyboard.press('PageDown'); await page.waitForTimeout(200); await page.keyboard.press('PageUp');
  const t1 = Date.now(); do { await page.keyboard.press('Enter'); await page.waitForTimeout(1200); q = await state(); } while (q.queue > 0 && Date.now() - t1 < 60000);
  console.log(`jumped for ${((Date.now() - t1) / 1000).toFixed(1)} s while the queue drained (left ${q.queue})`);
  await page.waitForTimeout(3000);
  const afterJump = {};
  for (const name of ['E', 'Am', 'A', 'F']) {
    const stand = await play(name); await page.keyboard.down('KeyD'); let worst = { offMm: 0, reach: 0 };
    for (let i = 0; i < 8; i++) { await page.waitForTimeout(350); if (i === 4) { await page.keyboard.up('KeyD'); await page.keyboard.down('KeyA'); } const w = await state(); if (w.offMm > worst.offMm) { worst = w; if (name === 'E' && w.offMm > 3) await closeup(`${char}_E_walking_after_jump.jpg`); } worst.reach = Math.max(worst.reach, w.reach); }
    await page.keyboard.up('KeyD'); await page.keyboard.up('KeyA'); await page.waitForTimeout(800);
    afterJump[name] = { shown: stand.shown, standingReach: stand.reach, standingOffMm: stand.offMm, walkingReach: worst.reach, walkingOffMm: worst.offMm };
  }
  console.log('after jumping during the change:', JSON.stringify(afterJump));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
