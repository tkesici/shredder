// gate-7a: ten open chords, square on to the fretting hand (free camera through the engine) and from the eyes (first person page).
// usage: node gchords.cjs PORT tag chars guitars eyesChars
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/gate-7a/out/ch';
const chars = process.argv[4].split(','), guitars = process.argv[5].split(','), eyes = (process.argv[6] || '').split(',').filter(Boolean);
process.env.LIB5_GUITARS = guitars.join(','); process.env.LIB5_CHARS = chars.join(',');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs');
const CH = [['KeyI', 'A'], ['KeyN', 'B7'], ['KeyY', 'E'], ['KeyU', 'Em'], ['KeyP', 'Am'], ['KeyK', 'C'], ['KeyJ', 'G'], ['KeyR', 'D'], ['KeyT', 'Dm'], ['KeyL', 'F']];
(async () => {
  const port = +process.argv[2], tag = process.argv[3]; const t0 = Date.now();
  const { browser, page, errors } = await L.open(port, { width: 640, height: 400 });
  await L.enterStage(page, { char: chars[0], guitar: guitars[0], cam: 0 });
  const key = async (k) => { await page.keyboard.down(k); await page.waitForTimeout(50); await page.keyboard.up(k); };
  const settle = async () => { await page.waitForTimeout(350); const ok = await page.waitForFunction(() => { const g = window.__shredder.stageScene.guitarist; const fh = g.hold.frettingHand; return fh.changeProgress >= 1; }, null, { timeout: 8000 }).then(() => true).catch(() => false); await page.waitForTimeout(400); return ok; };
  const shownName = () => page.evaluate(() => { const fh = window.__shredder.stageScene.guitarist.hold.frettingHand; const t = fh.target; return t && t.placements ? t.placements.map((p) => `${p.string ?? p.course}:${p.fret}:${p.finger ?? p.digit}`).join(' ') : String(t && t.name); }).catch(() => '?');
  for (const c of chars) {
    await L.pickChar(page, c);
    for (const g of guitars) {
      await L.pickGuitar(page, g); await L.setCam(page, 0, 300);
      for (const [k, n] of CH) {
        await key(k); const ok = await settle();
        const d = await page.evaluate(() => { const { stageScene: s, THREE: T } = window.__shredder; const r = s.engine.renderer; let hand = null; s.guitarist.model.traverse((o) => { if (o.name.endsWith('LeftHand')) hand = o; }); const P0 = hand.getWorldPosition(new T.Vector3()); const cam = new T.PerspectiveCamera(34, r.domElement.width / r.domElement.height, 0.02, 50); cam.position.copy(P0).add(new T.Vector3(0.02, 0.04, 0.45).applyQuaternion(s.guitarist.root.getWorldQuaternion(new T.Quaternion()))); cam.lookAt(P0); cam.updateMatrixWorld(true); s.engine.render(cam, performance.now()); return r.domElement.toDataURL('image/jpeg', 0.85); });
        require('fs').mkdirSync(OUT, { recursive: true }); require('fs').writeFileSync(`${OUT}/${tag}_${c}_${g}_${n}_sq.jpg`, Buffer.from(d.split(',')[1], 'base64'));
        if (!ok) console.log(tag, c, g, n, 'NOT SETTLED');
      }
      if (eyes.includes(c)) {
        await L.setCam(page, 1, 1500);
        for (const [k, n] of CH) { await key(k); const ok = await settle(); await L.shot(page, `${OUT}/${tag}_${c}_${g}_${n}_eye.jpg`); if (!ok) console.log(tag, c, g, n, 'eye NOT SETTLED'); }
        await L.setCam(page, 0, 300);
      }
      console.log(tag, c, g, 'done', ((Date.now() - t0) / 1000).toFixed(0), 's');
    }
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
