// viewsC.cjs <port> <outdir> — gate-4b: fretting hand close-ups (ten open chords, alex/strat), and walking/running phases from the side
// for alex and maya with the move input held in every step; same pins as viewsA.
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/rv.cjs');
const S2 = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/s2_lib.cjs');
const fs = require('fs');
const [port, out] = [+process.argv[2], process.argv[3]];
const PIN = 'if (s.engine.post) s.engine.post.frame = 0; ';
const BASE = { elapsed: 40, palette: 1, hype: 0.3, beat: 0, quality: 0.92, stats: false };
const CHORDS = { E: [0, 0, 1, 2, 2, 0], Em: [0, 0, 0, 2, 2, 0], A: [0, 2, 2, 2, 0, -1], Am: [0, 1, 2, 2, 0, -1], D: [2, 3, 2, 0, -1, -1], Dm: [1, 3, 2, 0, -1, -1], G: [3, 0, 0, 0, 2, 3], C: [0, 1, 0, 2, 3, -1], F: [1, 1, 2, 3, 3, 1], B7: [2, 0, 2, 1, 2, -1] };
(async () => {
  const { browser, page, errors, bootMs } = await R.open(port, { spy: false });
  const log = { port, bootMs, nums: {} };
  fs.mkdirSync(out, { recursive: true });
  await R.L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 300 });
  await R.freeze(page);
  const nums = (name) => page.evaluate(() => {
    const { stageScene: s, THREE } = window.__shredder; const g = s.guitarist; const root = g.root; root.updateMatrixWorld(true);
    const L = (o) => { const v = o.getWorldPosition(new THREE.Vector3()); root.worldToLocal(v); return v.toArray().map((x) => +(x * 1000).toFixed(1)); };
    const bone = (n) => { let b = null; g.model.traverse((o) => { if (o.name === n) b = o; }); return b ? L(b) : null; };
    const f = g.holdState.fingering; const fh = g.hold.frettingHand; let shown = null;
    try { const st = [...g.hold.stances.get(g.guitarSpec).values()][0]; const mem = fh.memories.get(st); let k = f, hops = 0; while (k && !(k.wrist) && hops < 6) { const nx = mem.held.get(k); if (nx === undefined) { shown = 'unsolved'; break; } if (nx && nx.wrist) { shown = hops === 0 ? 'own' : 'simpler x' + hops; break; } if (!nx || !nx.placements || !nx.placements.length) { shown = 'idle'; break; } k = nx; hops++; } } catch (e) { shown = 'err ' + e.message; }
    return { lhand: bone('LeftHand'), rhand: bone('RightHand'), hips: bone('Hips'), rknee: bone('RightLeg'), lknee: bone('LeftLeg'), mount: L(g.guitarMount), want: f ? f.placements.map((p) => `f${p.finger}:s${p.string || (p.strings && p.strings.join('-'))}@${p.fret}`).join(' ') : null, shown };
  }).then((n) => { log.nums[name] = n; });
  const rel = (pos, target, fov) => ({ pos, target, fov, rel: true, near: 0.05 });
  const strum = (f) => `s.triggerGuitarHit('down', ${JSON.stringify(f)}); `;
  const pinAnim = 's.guitarist.mixer.setTime(1.0); ';
  for (const [n, f] of Object.entries(CHORDS)) { await S2.det(page, `${out}/lh_${n}.jpg`, { ...BASE, steps: 30, pre: PIN + pinAnim + strum(f), cam: rel([0.5, 1.3, 0.92], [0.4, 1.1, 0.24], 17) }); await nums(`lh_${n}`); }

  // bass: the poses whose finger overlap differs most between the builds (alex)
  await page.evaluate(() => document.querySelector('[data-stage-guitar="bass"]').click()); await page.waitForTimeout(700);
  for (const n of ['Am']) {
    await S2.det(page, null, { ...BASE, steps: 30, pre: PIN + pinAnim + strum(CHORDS[n]), noImage: true }); await nums(`bass_${n}`);
    const h = log.nums[`bass_${n}`].lhand.map((x) => x / 1000);
    await S2.det(page, `${out}/bass_${n}.jpg`, { ...BASE, steps: 0, pre: PIN, cam: rel([h[0] + 0.08, h[1] + 0.18, h[2] + 0.6], [h[0] - 0.02, h[1], h[2]], 15) });
  }
  await page.evaluate(() => document.querySelector('[data-stage-guitar="strat"]').click()); await page.waitForTimeout(700);
  const SIDE = rel([-2.2, 1.1, 0.25], [0, 1.0, 0.1], 34); const FRONT = rel([0.0, 1.15, 2.3], [0, 1.0, 0], 36);
  for (const ch of ['alex', 'maya']) {
    if (ch !== 'alex') { await page.evaluate(async (id) => { const { stageScene: s, assets } = window.__shredder; await assets.getCharacter(id); s.setCharacter(assets.getCharacterSync(id), { charId: id, hairColor: 'default', outfitColor: 'default', headwear: 'none', eyewear: 'none' }); }, ch); }
    for (const [mode, sprint] of (ch === 'alex' ? [['run', true]] : [['walk', false], ['run', true]])) {
      for (let ph = 0; ph < 3; ph++) {
        const pre = PIN + (ph === 0 ? pinAnim + strum(CHORDS.E) + 's.playerX = 0; s.playerZ = 1.85; s.lookYaw = 0; ' : '') + `s.setMoveInput(0, 1, ${sprint}); if (s.playerZ > 4.5) s.playerZ = 1.85; `;
        await S2.det(page, `${out}/${ch}_${mode}_${ph}.jpg`, { ...BASE, steps: ph === 0 ? 36 : 6, pre, cam: SIDE }); await nums(`${ch}_${mode}_${ph}`);
        if (ph === 1) await S2.det(page, `${out}/${ch}_${mode}_front_${ph}.jpg`, { ...BASE, steps: 0, pre: PIN, cam: FRONT });
      }
      await S2.det(page, null, { ...BASE, steps: 40, pre: PIN + 's.setMoveInput(0, 0, false); s.playerX = 0; s.playerZ = 1.85; ', noImage: true });
    }
  }
  log.errors = errors;
  fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
  console.log('done', JSON.stringify(log.errors));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
