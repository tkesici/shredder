// gate-7a: a chord strummed right after a guitar change for a body that has not held that guitar yet (grip not prepared).
// 60 fps paced update-only loop. usage: node gbefore2.cjs PORT tag
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs');
const TRIALS = [
  [0, 'devon', 'sunburst', 'G5 (High)'], [0, 'devon', 'ibanez', 'C'], [0, 'chloe', 'acoustic', 'B7'], [0, 'chloe', 'classical', 'F'], [0, 'maya', '12string', 'E5'], [0, 'maya', 'bass', 'F'],
  [1, 'devon', 'acoustic', 'C'], [1, 'devon', '12string', 'F'], [1, 'chloe', 'sunburst', 'G5 (High)'], [1, 'chloe', 'ibanez', 'Dm'], [1, 'maya', 'classical', 'B7'], [1, 'maya', 'acoustic', 'A5'],
];
(async () => {
  const port = +process.argv[2], tag = process.argv[3];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 800 });
  let curChar = 'alex';
  for (const [cam, char, g, cn] of TRIALS) {
    await L.setCam(page, cam, 300);
    if (char !== curChar) { await L.pickChar(page, char); curChar = char; await page.waitForTimeout(1500); }
    const r = await page.evaluate(async ([g, cn]) => {
      const sh = window.__shredder, s = sh.stageScene, T = sh.THREE; cancelAnimationFrame(s.animFrameId); s.running = false;
      const ch = (await import('/src/theory/chords.ts')).CHORD_BANKS; const c = [...ch.open, ...ch.power].find((x) => x.name === cn);
      const fh = s.guitarist.hold.frettingHand; const proto = Object.getPrototypeOf(fh);
      let spent = 0; if (!window.__wrapped) { window.__wrapped = true; for (const n of ['searchFor', 'solve']) { if (!proto[n]) continue; const o = proto[n]; proto[n] = function (...a) { const t = performance.now(); this.__d = (this.__d || 0) + 1; try { return o.apply(this, a); } finally { if (--this.__d === 0) window.__spent = (window.__spent || 0) + performance.now() - t; } }; } }
      const names = ['Index', 'Middle', 'Ring', 'Pinky']; const tipB = []; s.guitarist.model.traverse((o) => { for (const n of names) if (o.name.endsWith('LeftHand' + n + '3')) tipB.push(o); });
      const inv = new T.Matrix4(); const tips = () => { s.guitarist.guitarMount.updateMatrixWorld(true); inv.copy(s.guitarist.guitarMount.matrixWorld).invert(); return tipB.map((b) => b.getWorldPosition(new T.Vector3()).applyMatrix4(inv)); };
      const sleepTo = (t) => new Promise((r) => setTimeout(r, Math.max(0, t - performance.now())));
      const run = async (n) => { const rows = []; let next = performance.now(); let prev = tips(); for (let i = 0; i < n; i++) { window.__spent = 0; const t = performance.now(); s.update(1 / 60); const ms = performance.now() - t; const now = tips(); const step = Math.max(...now.map((v, k) => v.distanceTo(prev[k]))) * 1000; prev = now; rows.push([+ms.toFixed(1), +window.__spent.toFixed(1), +step.toFixed(1), +(fh.changeProgress ?? -1).toFixed(2)]); next += 1000 / 60; await sleepTo(next); } return rows; };
      await run(30); // settle the new body on the old guitar
      document.querySelector(`[data-stage-guitar="${g}"]`).click(); await new Promise((r) => setTimeout(r, 30));
      const applied = s.guitarist.guitarSpec === sh.assets.allGuitars.get(g).spec;
      const pre = await run(1);
      const sameFh = s.guitarist.hold.frettingHand === fh;
      s.guitarist.triggerStrum('down', c.frets);
      const rows = await run(70);
      const startAt = rows.findIndex((q) => q[3] > 0 && q[3] < 1);
      const doneAt = rows.findIndex((q, i) => i >= startAt && startAt >= 0 && q[3] >= 1 && rows.slice(i, i + 4).every((z) => z[2] < 0.5));
      s.start();
      return { applied, sameFh, preMs: pre[0][0], preSearch: pre[0][1], startAt, doneAt, searchFrames: rows.filter((q) => q[1] > 0.05).length, searchMax: Math.max(...rows.map((q) => q[1])), updateMax: Math.max(...rows.map((q) => q[0])), updateMaxAt: rows.findIndex((q) => q[0] === Math.max(...rows.map((z) => z[0]))), slowFrames: rows.filter((q) => q[0] > 12).length, stepMax: Math.max(...rows.map((q) => q[2])), first14: rows.slice(0, 14).map((q) => q.join('/')).join(' ') };
    }, [g, cn]);
    console.log(tag, JSON.stringify({ cam, char, g, chord: cn, ...r }));
    await page.waitForTimeout(800);
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
