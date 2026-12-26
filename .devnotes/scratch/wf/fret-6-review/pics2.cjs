// Reviewer's pictures, part 2: crowded chords square-on and from the eyes, the bass in first person, change strips.
// usage: node pics2.cjs PORT tag
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs'); const { execFileSync } = require('child_process');
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/out';
const KEYS = { A: 'KeyI', B7: 'KeyN', E: 'KeyY', Em: 'KeyU', Am: 'KeyP', F: 'KeyL' };
(async () => {
  const port = +process.argv[2], tag = process.argv[3];
  const { browser, page, errors } = await L.open(port, { width: 600, height: 400 });
  const frames = (n) => page.evaluate((n) => new Promise((res) => { let i = 0; const f = () => { if (++i >= n) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n);
  const key = async (k) => { await page.keyboard.down(k); await page.waitForTimeout(60); await page.keyboard.up(k); };
  // the hand has no search under way and no change in progress, for 3 frames in a row
  const settled = async () => { let ok = 0; for (let i = 0; i < 200 && ok < 3; i++) { await frames(1); const s = await page.evaluate(() => { const fh = window.__shredder.stageScene.guitarist.hold.frettingHand; return !fh.searching && fh.changeProgress >= 1; }); ok = s ? ok + 1 : 0; } return ok >= 3; };
  const specIs = (g) => page.evaluate((g) => { const sh = window.__shredder; return sh.assets.allGuitars.has(g) && sh.stageScene.guitarist.guitarSpec === sh.assets.allGuitars.get(g).spec; }, g);
  const guitar = async (g) => { await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), g); await page.waitForFunction((g) => { const sh = window.__shredder; return sh.assets.allGuitars.has(g) && sh.stageScene.guitarist.guitarSpec === sh.assets.allGuitars.get(g).spec && !document.querySelector('.is-loading'); }, g, { timeout: 240000 }); await frames(6); };
  const headY = () => page.evaluate(() => { const { stageScene: s, THREE: T } = window.__shredder; let b = null; s.guitarist.model.traverse((o) => { if (o.name === 'Head') b = o; }); return +b.getWorldPosition(new T.Vector3()).y.toFixed(3); });
  const charOf = () => page.evaluate(() => { const sh = window.__shredder; for (const [k, v] of sh.assets.allCharacters) { let hit = false; sh.stageScene.guitarist.model.traverse((o) => { if (o.isSkinnedMesh && v.model && v.model.getObjectByProperty && o.geometry && v.model.getObjectByProperty('uuid', o.uuid)) hit = true; }); if (hit) return k; } return '?'; });
  const char = async (c) => { const h0 = await headY(); await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`).click(), c); await page.waitForFunction((c) => window.__shredder.assets.allCharacters.has(c) && !document.querySelector('.is-loading'), c, { timeout: 240000 }); await page.waitForTimeout(2500); await frames(6); console.log(tag, 'char', c, 'headY', h0, '->', await headY()); };
  const cam = async (c) => { await page.evaluate((c) => document.querySelector(`[data-cam="${c}"]`).click(), c); await frames(8); };
  const chord = async (n) => { await key(KEYS[n]); await frames(3); const ok = await settled(); if (!ok) console.log(tag, 'NOT SETTLED', n); };
  const grab = async (name, mode) => { const data = await page.evaluate((mode) => { const { stageScene: s, THREE: T } = window.__shredder; const g = s.guitarist, sp = g.guitarSpec, m = g.guitarMount; m.updateWorldMatrix(true, false); const r = s.engine.renderer;
    const x = sp.nutX - sp.scaleLength * (1 - Math.pow(2, -1.7 / 12)); const P = (a, b, c) => new T.Vector3(a, b, c).applyMatrix4(m.matrixWorld); const target = P(x, sp.neckCenterY, sp.stringZNut);
    const c = new T.PerspectiveCamera(mode === 'square' ? 24 : 15, r.domElement.width / r.domElement.height, 0.02, 80);
    if (mode === 'square') { const sc = new T.Vector3().setFromMatrixScale(m.matrixWorld).x; c.position.copy(P(x, sp.neckCenterY, sp.stringZNut + 0.27 / sc)); c.up.copy(new T.Vector3(0, 1, 0).transformDirection(m.matrixWorld)); } else c.position.copy(s.camera.getWorldPosition(new T.Vector3()));
    c.lookAt(target); c.updateMatrixWorld(true); s.engine.render(c, performance.now()); return r.domElement.toDataURL('image/jpeg', 0.9); }, mode); const f = `${OUT}/${tag}_${name}.jpg`; fs.writeFileSync(f, Buffer.from(data.split(',')[1], 'base64')); return f; };
  const sheet = (name, cols, w, files) => execFileSync('python3', ['/tmp/claude-0/s/767637191183/scratchpad/tools/sheet.py', `${OUT}/${name}.jpg`, String(cols), String(w), ...files]);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0 });
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden') && !document.querySelector('.is-loading'), null, { timeout: 240000 }); await guitar('strat'); await frames(10);
  console.log(tag, 'start headY', await headY());
  const chords = ['A', 'B7', 'E', 'Em', 'Am'];
  const sq = {}, ey = {};
  const set = async (c, g) => { if (!(await specIs(g))) console.log(tag, 'WRONG GUITAR', c, g); sq[`${c}_${g}`] = []; ey[`${c}_${g}`] = []; await cam(0); for (const n of chords) { await chord(n); sq[`${c}_${g}`].push(await grab(`${c}_${g}_${n}_sq`, 'square')); } await cam(1); for (const n of chords) { await chord(n); ey[`${c}_${g}`].push(await grab(`${c}_${g}_${n}_eye`, 'eye')); } };
  await set('alex', 'strat'); await guitar('acoustic'); await set('alex', 'acoustic'); await guitar('strat');
  for (const c of ['chloe', 'maya', 'devon']) { await char(c); await set(c, 'strat'); await guitar('acoustic'); await set(c, 'acoustic'); await guitar('strat'); }
  for (const g of ['strat', 'acoustic']) { const ks = Object.keys(sq).filter((k) => k.endsWith('_' + g)); sheet(`${tag}2_square_${g}`, 5, 300, ks.flatMap((k) => sq[k])); sheet(`${tag}2_eye_${g}`, 5, 300, ks.flatMap((k) => ey[k])); }
  // bass in first person, 960x600, F at fret 1
  await page.setViewportSize({ width: 960, height: 600 }); await cam(1); await guitar('bass'); const fl = [];
  for (const c of ['devon', 'chloe', 'alex', 'maya']) { await char(c); await chord('F'); const f = `${OUT}/${tag}2_bass_${c}.jpg`; await L.shot(page, f); fl.push(f); }
  sheet(`${tag}2_bass`, 2, 640, fl);
  // change strips, maya/acoustic and maya/strat, square on, stepping the scene by hand at 60 fps
  await page.setViewportSize({ width: 600, height: 400 }); await cam(0);
  const strip = async (g) => { await guitar(g); await frames(10); for (let i = 0; i < 400; i++) { await frames(4); const q = await page.evaluate(() => { const fh = window.__shredder.stageScene.guitarist.hold.frettingHand; return fh.announced.every((f) => true) && !fh.searching; }); if (q) break; } await page.waitForTimeout(4000);
    const out = [];
    for (const [a, b] of [['A', 'F#5'], ['A', 'Am'], ['E', 'Am']]) {
      const urls = await page.evaluate(async ({ a, b }) => { const { stageScene: s, THREE: T } = window.__shredder; const C = (await import('/src/theory/chords.ts')).CHORD_BANKS; const all = [...C.open, ...C.power]; const fa = all.find((c) => c.name === a).frets, fb = all.find((c) => c.name === b).frets;
        cancelAnimationFrame(s.animFrameId); s.running = false; const fh = s.guitarist.hold.frettingHand;
        const sq = () => { const g = s.guitarist, sp = g.guitarSpec, m = g.guitarMount; m.updateWorldMatrix(true, false); const r = s.engine.renderer; const x = sp.nutX - sp.scaleLength * (1 - Math.pow(2, -2.2 / 12)); const P = (p, q, z) => new T.Vector3(p, q, z).applyMatrix4(m.matrixWorld); const c = new T.PerspectiveCamera(22, r.domElement.width / r.domElement.height, 0.02, 80); const sc = new T.Vector3().setFromMatrixScale(m.matrixWorld).x; c.position.copy(P(x, sp.neckCenterY - 0.12 / sc, sp.stringZNut + 0.26 / sc)); c.up.copy(new T.Vector3(0, 1, 0).transformDirection(m.matrixWorld)); c.lookAt(P(x, sp.neckCenterY, sp.stringZNut)); c.updateMatrixWorld(true); s.engine.render(c, performance.now()); return r.domElement.toDataURL('image/jpeg', 0.85); };
        s.triggerGuitarHit('down', fa); for (let i = 0; i < 60; i++) { s.update(1 / 60); if (i > 30 && !fh.searching && fh.changeProgress >= 1) break; const t = performance.now(); while (performance.now() - t < 16); }
        const res = [sq()]; s.triggerGuitarHit('down', fb); let n = 0; const searchFrames = []; while (n < 60) { s.update(1 / 60); n++; if (fh.changeProgress < 1 || n % 2 === 0) res.push(sq()); if (fh.changeProgress >= 1 && n > 2 && !fh.searching) break; const t = performance.now(); while (performance.now() - t < 16); }
        s.running = false; s.start(); return { res: res.slice(0, 10), n }; }, { a, b });
      console.log(tag, 'strip', g, a, '>', b, 'frames', urls.n);
      urls.res.forEach((u, i) => { const f = `${OUT}/${tag}2_strip_${g}_${a}_${b.replace('#', 's')}_${i}.jpg`; fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64')); out.push(f); });
      while (out.length % 10) out.push(out[out.length - 1]);
    }
    sheet(`${tag}2_strip_${g}`, 10, 200, out);
  };
  await strip('acoustic');
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
