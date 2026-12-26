// gate-7a: chord changes frame by frame from a fixed square-on camera (60 fps steps, paced by rendering).
// usage: node gstrip.cjs PORT tag char guitar FROM>TO,FROM>TO...
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/gate-7a/out/st';
// jobs: char:guitar:FROM>TO,FROM>TO;char:guitar:...
const jobs = process.argv[4].split(';').map((j) => { const [c, g, p] = j.split(':'); return { c, g, pairs: p.split(',').map((x) => x.split('>')) }; });
process.env.LIB5_GUITARS = [...new Set(jobs.map((j) => j.g))].join(','); process.env.LIB5_CHARS = [...new Set(jobs.map((j) => j.c))].join(',');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs'); const fs = require('fs');
(async () => {
  const port = +process.argv[2], tag = process.argv[3];
  const { browser, page, errors } = await L.open(port, { width: 560, height: 420 });
  await L.enterStage(page, { char: jobs[0].c, guitar: jobs[0].g, cam: 0 });
  fs.mkdirSync(OUT, { recursive: true });
  for (const { c: char, g: guitar, pairs } of jobs) { await L.pickChar(page, char); await L.pickGuitar(page, guitar); await page.waitForTimeout(1500);
  for (const [a, b] of pairs) {
    const res = await page.evaluate(async ([a, b]) => {
      const sh = window.__shredder, s = sh.stageScene, T = sh.THREE; cancelAnimationFrame(s.animFrameId); s.running = false;
      const ch = (await import('/src/theory/chords.ts')).CHORD_BANKS; const all = [...ch.open, ...ch.power]; const A = all.find((x) => x.name === a), B = all.find((x) => x.name === b);
      const fh = s.guitarist.hold.frettingHand; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      s.guitarist.triggerStrum('down', A.frets); for (let i = 0; i < 120; i++) { s.update(1 / 60); await sleep(16); if (i > 40 && fh.changeProgress >= 1 && !fh.searching) break; }
      let hand = null; s.guitarist.model.traverse((o) => { if (o.name.endsWith('LeftHand')) hand = o; });
      const root = s.guitarist.root; const r = s.engine.renderer; const cam = new T.PerspectiveCamera(36, r.domElement.width / r.domElement.height, 0.02, 50);
      const P0 = hand.getWorldPosition(new T.Vector3()); const off = new T.Vector3(0.02, 0.04, 0.45).applyQuaternion(root.getWorldQuaternion(new T.Quaternion())); cam.position.copy(P0).add(off); cam.lookAt(P0); cam.updateMatrixWorld(true);
      const frames = []; const shoot = () => { s.engine.render(cam, performance.now()); frames.push(r.domElement.toDataURL('image/jpeg', 0.85)); };
      shoot(); s.guitarist.triggerStrum('down', B.frets); let n = 0;
      for (; n < 40; n++) { s.update(1 / 60); shoot(); if (n > 3 && fh.changeProgress >= 1 && !fh.searching) break; }
      s.update(1 / 60); shoot(); s.start();
      return { frames, n };
    }, [a, b]);
    const names = res.frames.map((d, i) => { const f = `${OUT}/${tag}_${char}_${guitar}_${a}-${b}_${String(i).padStart(2, '0')}.jpg`; fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); return f; });
    console.log(tag, char, guitar, `${a}>${b}`, 'frames', res.n, names.length);
    await page.waitForTimeout(300);
  }
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
