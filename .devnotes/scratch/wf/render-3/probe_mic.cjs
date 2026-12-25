// probe_mic.cjs <port> <outdir> — what the mic stand's own cast shadow adds: the same frame with and without the stand
// as a shadow caster, from three cameras, plus the difference (x8) and its size in numbers.
const { R, L, det, save } = require('./rl.cjs');
const fs = require('fs');
const [port, out] = [+process.argv[2], process.argv[3]];
const Y = 1.25;
const CAMS = {
  front_zoom: { pos: [1.25, 2.93, 6.0], target: [-1.45, Y, 3.0], fov: 22 },
  stage_side: { pos: [0.6, Y + 1.5, 1.0], target: [-1.5, Y, 3.2], fov: 40 },
  top: { pos: [-1.6, Y + 3.2, 2.9], target: [-1.6, Y, 2.8], fov: 38 },
};
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port);
  const log = { port, bootMs, diff: {} };
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 2, settleMs: 300 });
  await R.freeze(page);
  await det(page, null, { steps: 100, elapsed: 40, stats: false });
  // The stand: nine parts under a group at its place (before they were merged) or three merged meshes, one of them the chrome pole
  const setCast = (on) => `s.scene.traverse((o) => { if (!o.isMesh || !o.parent) return; const p = o.parent; const nine = p.children.length >= 9 && Math.abs(p.position.x + 1.35) < 0.01 && Math.abs(p.position.z - 3.45) < 0.01; const merged = p.children.length === 3 && p.children.some((c) => c.material && c.material.color && c.material.color.getHex() === 0xd8dce3 && c.material.metalness > 0.9); if (nine || merged) o.castShadow = ${on}; });`;
  for (const [name, cam] of Object.entries(CAMS)) {
    await det(page, `${out}/${name}_cast.png`, { cam, stats: false, pre: setCast(true) + `s.engine.setFilmLook({ ...s.engine.post.look, grain: 0 });` });
    await det(page, `${out}/${name}_nocast.png`, { cam, stats: false, pre: setCast(false) });
    await page.evaluate(setCast(true).replace(/^/, 'const s = window.__shredder.stageScene;'));
  }
  log.errors = errors;
  fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log(JSON.stringify(log));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
