// Reviewer's pictures through the real page. usage: node pics.cjs PORT tag full|base
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs'); const { execFileSync } = require('child_process');
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6-review/out';
const KEYS = { A: 'KeyI', B7: 'KeyN', E: 'KeyY', Em: 'KeyU', Am: 'KeyP', F: 'KeyL', C: 'KeyK' };
(async () => {
  const port = +process.argv[2], tag = process.argv[3], full = process.argv[4] === 'full';
  const { browser, page, errors } = await L.open(port, {});
  const frames = (n) => page.evaluate((n) => new Promise((res) => { let i = 0; const f = () => { if (++i >= n) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n);
  const key = async (k) => { await page.keyboard.down(k); await page.waitForTimeout(60); await page.keyboard.up(k); };
  const guitar = async (g) => { await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), g); await page.waitForFunction((g) => { const sh = window.__shredder; return sh.assets.allGuitars.has(g) && sh.stageScene.guitarist.guitarSpec === sh.assets.allGuitars.get(g).spec && !document.querySelector('.is-loading'); }, g, { timeout: 240000 }); await frames(6); };
  const headY = () => page.evaluate(() => { const { stageScene: s, THREE: T } = window.__shredder; let b = null; s.guitarist.model.traverse((o) => { if (o.name === 'Head') b = o; }); return +b.getWorldPosition(new T.Vector3()).y.toFixed(3); });
  const char = async (c) => { const h0 = await headY(); await page.evaluate((c) => document.querySelector(`[data-char="${c}"]`).click(), c); await page.waitForFunction((c) => window.__shredder.assets.allCharacters.has(c) && !document.querySelector('.is-loading'), c, { timeout: 240000 }); await page.waitForTimeout(1500); await frames(6); console.log(tag, 'char', c, 'headY', h0, '->', await headY()); };
  const cam = async (c) => { await page.evaluate((c) => document.querySelector(`[data-cam="${c}"]`).click(), c); await frames(8); };
  const chord = async (n) => { await key(KEYS[n]); await frames(14); };
  const info = () => page.evaluate(() => { const { stageScene: s, THREE: T } = window.__shredder; const c = s.camera; c.updateMatrixWorld(true); const W = innerWidth, H = innerHeight; const L = [], Rr = [];
    s.guitarist.model.traverse((o) => { const m = /^(Left|Right)Hand(Index|Middle|Ring|Pinky|Thumb)?[1-4]?$/.exec(o.name); if (!m) return; const v = o.getWorldPosition(new T.Vector3()).project(c); (m[1] === 'Left' ? L : Rr).push([v.x, v.y, v.z, o.name]); });
    const mg = (A) => { let m = 9, w = ''; for (const v of A) { const k = v[2] > 1 ? -9 : Math.min(1 - Math.abs(v[0]), 1 - Math.abs(v[1])); if (k < m) { m = k; w = v[3]; } } return [+m.toFixed(3), w]; };
    const rect = (id) => { const e = document.getElementById(id); if (!e || e.offsetParent === null) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
    const rc = rect('rhythmCanvas'), rp = rect('rhythmPanel'); let cov = 0; if (rp) for (const v of L.concat(Rr)) { const x = (v[0] + 1) / 2 * W, y = (1 - v[1]) / 2 * H; if (x > rp[0] && x < rp[2] && y > rp[1] && y < rp[3]) cov++; }
    return { win: [W, H], fov: +c.fov.toFixed(1), left: mg(L), right: mg(Rr), rhythmCanvas: rc, rhythmPanel: rp, bonesUnderPanel: cov }; });
  const shot = async (name) => { const f = `${OUT}/${tag}_${name}.jpg`; await L.shot(page, f); console.log(tag, name, JSON.stringify(await info())); return f; };
  const grab = async (name, mode) => { const data = await page.evaluate((mode) => { const { stageScene: s, THREE: T } = window.__shredder; const g = s.guitarist, sp = g.guitarSpec, m = g.guitarMount; m.updateWorldMatrix(true, false); const r = s.engine.renderer;
    const x = sp.nutX - sp.scaleLength * (1 - Math.pow(2, -1.7 / 12)); const P = (a, b, c) => new T.Vector3(a, b, c).applyMatrix4(m.matrixWorld); const target = P(x, sp.neckCenterY, sp.stringZNut);
    const c = new T.PerspectiveCamera(mode === 'square' ? 24 : 15, r.domElement.width / r.domElement.height, 0.02, 80);
    if (mode === 'square') { const sc = new T.Vector3().setFromMatrixScale(m.matrixWorld).x; c.position.copy(P(x, sp.neckCenterY, sp.stringZNut + 0.27 / sc)); c.up.copy(new T.Vector3(0, 1, 0).transformDirection(m.matrixWorld)); } else c.position.copy(s.camera.getWorldPosition(new T.Vector3()));
    c.lookAt(target); c.updateMatrixWorld(true); s.engine.render(c, performance.now()); return r.domElement.toDataURL('image/jpeg', 0.9); }, mode); const f = `${OUT}/${tag}_${name}.jpg`; fs.writeFileSync(f, Buffer.from(data.split(',')[1], 'base64')); return f; };
  const sheet = (name, cols, w, files) => execFileSync('python3', ['/tmp/claude-0/s/767637191183/scratchpad/tools/sheet.py', `${OUT}/${name}.jpg`, String(cols), String(w), ...files]);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 1 });
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden') && !document.querySelector('.is-loading'), null, { timeout: 240000 }); await guitar('strat'); await frames(10);
  // 1 sizes
  await chord('C'); let fl = [];
  for (const [w, h] of (full ? [[360, 740], [480, 800], [768, 1024], [960, 600], [1400, 560], [1920, 1080]] : [[360, 740], [480, 800], [960, 600]])) { await page.setViewportSize({ width: w, height: h }); await frames(12); fl.push(await shot(`size_${w}x${h}`)); }
  sheet(`${tag}_sizes`, 6, 400, fl);
  // 2 rhythm with a song running
  await page.setViewportSize({ width: 960, height: 600 }); await frames(8); await page.click('#btnHudMode'); await frames(6); await page.click('#btnStartSong'); await page.waitForTimeout(6000); fl = [await shot('rhythm_960x600')];
  if (full) { await page.setViewportSize({ width: 480, height: 800 }); await frames(10); fl.push(await shot('rhythm_480x800')); await page.setViewportSize({ width: 1400, height: 560 }); await frames(10); fl.push(await shot('rhythm_1400x560')); await page.setViewportSize({ width: 960, height: 600 }); await frames(6); await cam(0); fl.push(await shot('rhythm_tps_960x600')); await cam(1); }
  sheet(`${tag}_rhythm`, 2, 800, fl);
  await page.click('#btnStopSong').catch(() => {}); await frames(4); await page.click('#btnHudMode'); await frames(6);
  // 3 crowded chords, strat (and acoustic for the candidate)
  await page.setViewportSize({ width: 600, height: 400 }); await frames(6);
  const sq = [], ey = [];
  const chords = full ? ['A', 'B7', 'E', 'Em', 'Am'] : ['A', 'B7', 'E', 'Em', 'Am'];
  const set = async (c, g) => { await cam(0); for (const n of chords) { await chord(n); sq.push(await grab(`${c}_${g}_${n}_sq`, 'square')); } await cam(1); for (const n of chords) { await chord(n); ey.push(await grab(`${c}_${g}_${n}_eye`, 'eye')); } };
  await set('alex', 'strat'); if (full) { await guitar('acoustic'); await set('alex', 'acoustic'); await guitar('strat'); }
  for (const c of (full ? ['chloe', 'maya', 'devon'] : ['chloe'])) { await char(c); await set(c, 'strat'); if (full && c !== 'devon') { await guitar('acoustic'); await set(c, 'acoustic'); await guitar('strat'); } }
  sheet(`${tag}_square`, 5, 380, sq); sheet(`${tag}_eye`, 5, 380, ey);
  // 4 bass in first person
  await page.setViewportSize({ width: 960, height: 600 }); await cam(1); await guitar('bass'); fl = [];
  for (const c of (full ? ['devon', 'chloe', 'maya', 'alex'] : ['devon', 'chloe'])) { if (!(c === 'devon' && full)) await char(c); await chord('F'); fl.push(await shot(`bass_${c}`)); }
  sheet(`${tag}_bass`, 2, 760, fl);
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
