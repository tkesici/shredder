// Scope 5: frame cost of first person, candidate against trunk, alternated in one browser (the page not measured is paused).
const L = require('./g.cjs');
const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? +s[Math.floor(s.length / 2)].toFixed(1) : null; };
(async () => {
  const A = await L.open(5178); await A.page.evaluate(() => { window.__pause = true; });
  const B = await L.open(5278, { browser: A.browser }); await B.page.evaluate(() => { window.__pause = true; });
  L.log('boot ms cand/trunk (trunk booted with cand paused; cand booted alone)', A.bootMs, B.bootMs);
  const P = { cand: A.page, trunk: B.page };
  const seg = async (name, tag, keys, k) => { const page = P[name]; for (const c of keys) await page.keyboard.down(c); await L.step(page, 3); const n0 = await L.n(page); await L.step(page, k); for (const c of keys) await page.keyboard.up(c); const f = (await L.frames(page, n0)); L.log(name, tag, { iv: med(f.map((x) => x.iv)), ivMin: +Math.min(...f.map((x) => x.iv)).toFixed(0), cb: med(f.map((x) => x.cb)), cbMax: +Math.max(...f.map((x) => x.cb)).toFixed(0), calls: [...new Set(f.map((x) => x.calls))].join('/'), tris: [...new Set(f.map((x) => x.tris))].slice(0, 4).join('/'), progs: f[f.length - 1].progs, link: f[f.length - 1].link }); };
  for (const round of [1, 2]) for (const name of round === 1 ? ['cand', 'trunk'] : ['trunk', 'cand']) {
    const page = P[name]; await page.bringToFront(); await page.evaluate(() => { window.__pause = false; });
    if (round === 1) {
      await L.enter(page); await seg(name, 'tps_stand', [], 6);
      const n0 = await L.n(page); const g0 = (await L.st(page)).gl;
      await page.keyboard.press('KeyV'); await L.step(page, 8); const s1 = await L.st(page); const f = await L.frames(page, n0 - 3);
      L.log(name, 'first switch to first person', { linkBefore: g0.link, linkAfter: s1.gl.link, compileBefore: g0.compile, compileAfter: s1.gl.compile, progs: s1.progs, cb: f.map((x) => x.mode + ':' + x.cb.toFixed(0)).join(' '), iv: f.map((x) => x.iv.toFixed(0)).join(' ') });
      await L.settled(page);
    }
    await seg(name, 'fp_stand_r' + round, [], 14);
    await seg(name, 'fp_walk_r' + round, [round === 1 ? 'KeyA' : 'KeyD'], 14);
    await page.keyboard.press('KeyJ'); await seg(name, 'fp_play_r' + round, [], 4);
    if (round === 2) L.log(name, 'end', await L.st(page), await page.evaluate(() => { const i = window.__shredder.stageScene.engine.renderer.info; return { geometries: i.memory.geometries, textures: i.memory.textures }; }));
    if (round === 2) { await L.shot(page, 'E', name + '_fp_hud'); await page.setViewportSize({ width: 480, height: 800 }); await L.step(page, 3); await L.shot(page, 'E', name + '_narrow_hud'); await page.setViewportSize({ width: 960, height: 600 }); await L.step(page, 2); await page.click('#btnHudMode'); await L.step(page, 2); await page.click('#btnStartSong'); await L.step(page, 14); await L.shot(page, 'E', name + '_rhythm_hud'); }
    await page.evaluate(() => { window.__pause = true; });
  }
  L.log('errors cand', A.errors.filter((e) => !/ReadPixels/.test(e)), 'trunk', B.errors.filter((e) => !/ReadPixels/.test(e)));
  await A.browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
