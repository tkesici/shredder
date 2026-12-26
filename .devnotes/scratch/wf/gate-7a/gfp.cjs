// gate-7a: first person at six window sizes + rhythm mode with a song, real page. usage: node gfp.cjs PORT tag
process.env.LIB5_GUITARS = 'strat,acoustic,bass'; process.env.LIB5_CHARS = 'alex,maya';
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs');
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/gate-7a/out';
const SIZES = [[360, 740], [480, 800], [768, 1024], [960, 600], [1280, 720], [1920, 1080]];
(async () => {
  const port = +process.argv[2], tag = process.argv[3];
  const { browser, page, errors } = await L.open(port, {});
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 1 });
  const key = async (k) => { await page.keyboard.down(k); await page.waitForTimeout(60); await page.keyboard.up(k); };
  const settle = async () => { await page.waitForTimeout(500); await page.waitForFunction(() => { const s = window.__shredder.stageScene, g = s.guitarist; const fh = g.hold.frettingHand; return g.wearShare === 1 && (!fh || fh.changeProgress === undefined || fh.changeProgress >= 1); }, null, { timeout: 60000 }).catch(() => console.log('settle timeout')); await page.waitForTimeout(500); };
  const info = () => page.evaluate(() => { const { stageScene: s, THREE: T } = window.__shredder; const g = s.guitarist, cam = s.camera; cam.updateMatrixWorld(true);
    const W = innerWidth, H = innerHeight; const pts = { l: [], r: [] }; const pr = (o) => { const v = o.getWorldPosition(new T.Vector3()).project(cam); return v; };
    const la = g.hold.leftArm, ra = g.hold.rightArm;
    for (const [side, arm] of [['l', la], ['r', ra]]) { pts[side].push(pr(arm.hand)); for (const f of arm.fingers) for (const j of f.joints) pts[side].push(pr(j)); for (const j of arm.thumb.joints) pts[side].push(pr(j)); }
    const m = (a) => Math.min(...a.map((v) => (v.z > 1 ? -9 : Math.min(1 - Math.abs(v.x), 1 - Math.abs(v.y)))));
    const box = (a) => [Math.min(...a.map((v) => v.x)), Math.max(...a.map((v) => v.x)), Math.min(...a.map((v) => v.y)), Math.max(...a.map((v) => v.y))].map((x) => +x.toFixed(2));
    let covered = 0; const rc = document.getElementById('rhythmCanvas'); let rect = null;
    if (rc && rc.offsetParent !== null) { const r = rc.getBoundingClientRect(); rect = [r.left, r.top, r.right, r.bottom].map(Math.round); for (const v of [...pts.l, ...pts.r]) { const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H; if (x > r.left && x < r.right && y > r.top && y < r.bottom) covered++; } }
    return { win: [W, H], fov: +cam.fov.toFixed(1), near: cam.near, pitch: +(s.lookPitch * 180 / Math.PI).toFixed(1), marginL: +m(pts.l).toFixed(3), marginR: +m(pts.r).toFixed(3), boxL: box(pts.l), boxR: box(pts.r), rhythmRect: rect, handPtsUnderRhythm: covered, of: pts.l.length + pts.r.length };
  });
  const shot = async (name) => { await L.shot(page, `${OUT}/${tag}_${name}.jpg`); console.log(tag, name, JSON.stringify(await info())); };
  await key('KeyL'); await settle();
  for (const [w, h] of SIZES) { await page.setViewportSize({ width: w, height: h }); await settle(); await shot(`fp_alex_strat_F_${w}x${h}`); }
  // maya, acoustic, at the extremes
  await L.pickChar(page, 'maya'); await L.pickGuitar(page, 'acoustic'); await key('KeyJ');
  for (const [w, h] of [[360, 740], [1920, 1080]]) { await page.setViewportSize({ width: w, height: h }); await settle(); await shot(`fp_maya_acoustic_G_${w}x${h}`); }
  await L.pickGuitar(page, 'bass'); await key('KeyR');
  for (const [w, h] of [[360, 740], [1280, 720]]) { await page.setViewportSize({ width: w, height: h }); await settle(); await shot(`fp_maya_bass_D_${w}x${h}`); }
  // rhythm mode with a song running
  await L.pickGuitar(page, 'strat'); await page.setViewportSize({ width: 960, height: 600 }); await settle();
  await page.click('#btnHudMode'); await page.waitForTimeout(500);
  await page.click('#btnStartSong'); await page.waitForTimeout(6000); await shot('rhythm_song_960x600');
  for (const [w, h] of [[360, 740], [1280, 720]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(2500); await shot(`rhythm_song_${w}x${h}`); }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
