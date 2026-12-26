// Scope 1: default character and guitar, V and HUD button into first person, every chord with real keys.
const L = require('./g.cjs');
(async () => {
  const { browser, page, errors, bootMs } = await L.open(5178);
  L.log('boot', bootMs);
  await L.enter(page);
  L.log('entered', await L.st(page));
  await L.shot(page, 'A', 'tps_hud');
  // First switch to first person after boot: shader work and frame cost.
  const n0 = await L.n(page); const g0 = (await L.st(page)).gl;
  await L.arm(page, 5, 'Vfirst'); await page.keyboard.press('KeyV'); await L.collect(page, 'A');
  const s1 = await L.st(page); const fr = await L.frames(page, n0 - 6);
  L.log('V first switch', { glBefore: g0, glAfter: s1.gl, state: s1 });
  L.log('frames around first switch (n,mode,cb,iv,calls,progs,link,wear)', fr.map((f) => [f.n - n0, f.mode, +f.cb.toFixed(0), +f.iv.toFixed(0), f.calls, f.progs, f.link, +(f.wear ?? -1).toFixed(2)]));
  await L.settled(page);
  await L.shot(page, 'A', 'fp_rest_hud'); await L.cap(page, 1, 'fp_rest', 'A');
  L.log('rest', await L.st(page));
  const spec = await page.evaluate(() => { const g = window.__shredder.stageScene.guitarist; const s = g.guitarSpec; return { stringZ: s.stringZ, span: s.stringSpanBridge, hint: getComputedStyle(document.getElementById('freeplayHint')).display, hintHidden: document.getElementById('freeplayHint').classList.contains('hidden') }; });
  L.log('spec', spec);
  const play = async (code, tag, opts) => {
    const a = await L.n(page);
    await L.arm(page, 3, tag + '_s');
    if (opts && opts.shift) { await page.keyboard.down('ShiftLeft'); await page.keyboard.press(code); await page.keyboard.up('ShiftLeft'); } else await page.keyboard.press(code);
    await L.collect(page, 'A'); await L.step(page, 7); await L.cap(page, 1, tag + '_h', 'A');
    const f = await L.frames(page, a);
    const ys = f.map((x) => x.pk ? x.pk[1] : 0), zs = f.map((x) => x.pk ? x.pk[2] : 0);
    L.log(tag, { chord: f[f.length - 1].chord, held: f[f.length - 1].held, fing: f[f.length - 1].fing, pickY_mm: [Math.min(...ys), Math.max(...ys)].map((v) => +(v * 1000).toFixed(1)), pickZminAboveString_mm: +((Math.min(...zs) - spec.stringZ) * 1000).toFixed(1), across: f.slice(0, 5).map((x) => +(x.across * 1000).toFixed(0)), lift: f.slice(0, 5).map((x) => +(x.lift * 1000).toFixed(1)) });
  };
  const OPEN = [['KeyY', 'E'], ['KeyU', 'Em'], ['KeyI', 'A'], ['KeyP', 'Am'], ['KeyR', 'D'], ['KeyT', 'Dm'], ['KeyJ', 'G'], ['KeyK', 'C'], ['KeyL', 'F'], ['KeyN', 'B7']];
  for (const [code, name] of OPEN) await play(code, 'open_' + name);
  await page.keyboard.press('KeyZ'); await L.step(page, 2);
  for (const code of ['KeyY', 'KeyI', 'KeyJ']) await play(code, 'power_' + code);
  await page.keyboard.press('KeyZ'); await L.step(page, 2);
  await play('KeyK', 'back_C');
  await play('Space', 'strum_down');
  await play('Space', 'strum_up', { shift: true });
  for (let d = 1; d <= 6; d++) await play('Digit' + d, 'pluck_' + d);
  // HUD camera button: cycles POV -> Front; then the POV button itself.
  await L.arm(page, 2, 'hudview_to_front'); await page.click('#btnHudView'); await L.collect(page, 'A');
  L.log('after #btnHudView', await L.st(page));
  await L.step(page, 4);
  const vis = await page.evaluate(() => { const b = document.querySelector('[data-cam="1"]'); const r = b.getBoundingClientRect(); return { w: r.width, h: r.height, drawer: !document.getElementById('rigDrawer').classList.contains('hidden') }; });
  L.log('data-cam=1 button', vis);
  if (vis.w === 0) { await page.keyboard.press('KeyO'); await page.waitForTimeout(300); }
  await L.arm(page, 4, 'hudcam_to_pov'); await page.click('[data-cam="1"]');
  if (vis.w === 0) { await page.keyboard.press('KeyO'); }
  await L.collect(page, 'A'); await L.settled(page);
  await L.shot(page, 'A', 'fp_after_hudcam_hud');
  L.log('after data-cam=1', await L.st(page));
  L.log('errors', errors);
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
