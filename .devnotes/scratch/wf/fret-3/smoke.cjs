// Real game loop, real keys: the reviewer's B1 scenario, then first person. usage: node smoke.cjs PORT outDir
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const port = +process.argv[2]; const out = process.argv[3];
  const { browser, page, errors, bootMs } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 2 });
  const state = () => page.evaluate(() => {
    const { stageScene: s, THREE } = window.__shredder; const g = s.guitarist; const fh = g.hold.frettingHand; const stance = [...g.hold.stances.get(g.guitarSpec).values()][0]; const mem = fh.memories.get(stance);
    let f = g.holdState.fingering; let hops = 0; let shown = 'own'; while (f && f.placements.length) { const k = mem.held.get(f); if (k === undefined) { shown = 'unknown'; break; } if (k && k.wrist) break; f = k; hops++; shown = f && f.placements.length ? 'simpler' : 'IDLE'; }
    const w = new THREE.Vector3().copy(fh.current.wrist).applyMatrix4(g.guitarMount.matrixWorld); const hand = fh.arm.hand.getWorldPosition(new THREE.Vector3()); const sh = fh.arm.upper.getWorldPosition(new THREE.Vector3()); const el = fh.arm.fore.getWorldPosition(new THREE.Vector3());
    return { shown, offMm: +(w.distanceTo(hand) * 1000).toFixed(2), reach: +(sh.distanceTo(hand) / (sh.distanceTo(el) + el.distanceTo(hand))).toFixed(3), known: mem.held.size };
  });
  const key = async (k, ms = 60) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); };
  await key('KeyL'); await page.waitForTimeout(600); console.log('F standing, before', JSON.stringify(await state()));
  await page.keyboard.down('KeyD'); await page.waitForTimeout(300); await key('PageDown'); await page.waitForTimeout(400); await key('PageUp');
  await page.waitForTimeout(9000); console.log('walking, queue worked out while walking', JSON.stringify(await state()));
  await key('KeyY'); await page.waitForTimeout(700); console.log('E while walking', JSON.stringify(await state()));
  await key('KeyL'); await page.waitForTimeout(700); console.log('F while walking', JSON.stringify(await state()));
  await page.keyboard.up('KeyD'); await page.waitForTimeout(800); console.log('F standing after', JSON.stringify(await state()));
  await L.renderFrom(page, out + '/F_after_walk.jpg', { pos: [0.25, 0.25, 0.55], bone: 'LeftHand', fov: 26 });
  for (const k of ['Enter', 'KeyP', 'Enter']) { await key(k); await page.waitForTimeout(1400); }
  await page.keyboard.down('KeyD'); await page.waitForTimeout(1500); console.log('Am walking after jumps', JSON.stringify(await state())); await page.keyboard.up('KeyD');
  await L.setCam(page, 1, 1500); await key('KeyK'); await page.waitForTimeout(900); await L.shot(page, out + '/pov_C.jpg');
  await key('KeyL'); await page.waitForTimeout(900); await L.shot(page, out + '/pov_F.jpg');
  await L.setCam(page, 0, 1200); await L.shot(page, out + '/tps.jpg');
  console.log('boot ms', bootMs, 'errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
