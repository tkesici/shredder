// gate-7a: a chord strummed right after a guitar change (grip not prepared). 60 fps paced update-only loop.
// Movement = largest fingertip-bone step in guitar-mount space per frame (mm). usage: node gbefore.cjs PORT tag
process.env.LIB5_CHARS = 'alex';
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs');
(async () => {
  const port = +process.argv[2], tag = process.argv[3];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 800 });
  for (const cam of [0, 1]) {
    await L.setCam(page, cam, 800);
    const res = await page.evaluate(async (cam) => {
      const sh = window.__shredder, s = sh.stageScene, T = sh.THREE; cancelAnimationFrame(s.animFrameId); s.running = false;
      const chords = (await import('/src/theory/chords.ts')).CHORD_BANKS; const all = [...chords.open, ...chords.power];
      const fh = () => s.guitarist.hold.frettingHand;
      const names = ['Index', 'Middle', 'Ring', 'Pinky']; const bones = {}; s.guitarist.model.traverse((o) => { for (const n of names) if (o.name.endsWith('LeftHand' + n + '4') || o.name.endsWith('LeftHand' + n + '3')) bones[o.name] = o; });
      const tipBones = names.map((n) => Object.values(bones).find((b) => b.name.endsWith('LeftHand' + n + '4')) || Object.values(bones).find((b) => b.name.endsWith('LeftHand' + n + '3')));
      const inv = new T.Matrix4(); const tips = () => { s.guitarist.guitarMount.updateMatrixWorld(true); inv.copy(s.guitarist.guitarMount.matrixWorld).invert(); return tipBones.map((b) => b.getWorldPosition(new T.Vector3()).applyMatrix4(inv)); };
      const sleepTo = (t) => new Promise((r) => setTimeout(r, Math.max(0, t - performance.now())));
      const run = async (n) => { const rows = []; let next = performance.now(); let prev = tips(); for (let i = 0; i < n; i++) { const t = performance.now(); s.update(1 / 60); const ms = performance.now() - t; const now = tips(); const step = Math.max(...now.map((v, k) => v.distanceTo(prev[k]))) * 1000; prev = now; rows.push([+ms.toFixed(1), +step.toFixed(2), +(fh().changeProgress ?? -1).toFixed(2)]); next += 1000 / 60; await sleepTo(next); } return rows; };
      const trials = [['sunburst', 'G5 (High)'], ['ibanez', 'C5'], ['acoustic', 'A5'], ['12string', 'E5'], ['classical', 'C'], ['strat', 'D5'], ['bass', 'F'], ['acoustic', 'B7'], ['classical', 'F'], ['ibanez', 'Dm']];
      const out = [];
      for (const [g, cn] of trials) {
        document.querySelector(`[data-stage-guitar="${g}"]`).click(); await new Promise((r) => setTimeout(r, 100));
        const applied = s.guitarist.guitarSpec === sh.assets.allGuitars.get(g).spec;
        const pre = await run(2);
        const c = all.find((x) => x.name === cn); s.guitarist.triggerStrum('down', c.frets);
        const rows = await run(75);
        const idle = Math.max(...pre.map((r) => r[1]));
        const moveAt = rows.findIndex((r) => r[1] > Math.max(0.6, idle * 2)); const progAt = rows.findIndex((r) => r[2] > 0 && r[2] < 1);
        const endAt = rows.findIndex((r, i) => i > 3 && r[2] >= 1 && rows.slice(i, i + 5).every((q) => q[1] < 0.3));
        out.push({ cam, g, chord: cn, applied, idleStepMm: idle, firstMoveFrame: moveAt, firstProgressFrame: progAt, settledFrame: endAt, maxStepMm: Math.max(...rows.map((r) => r[1])), maxUpdateMs: Math.max(...pre.map((r) => r[0]), ...rows.map((r) => r[0])), first10ms: rows.slice(0, 10).map((r) => r[0]), first10step: rows.slice(0, 10).map((r) => r[1]) });
        await run(20);
      }
      s.start();
      return out;
    }, cam);
    for (const r of res) console.log(tag, JSON.stringify(r));
    await page.waitForTimeout(500);
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
