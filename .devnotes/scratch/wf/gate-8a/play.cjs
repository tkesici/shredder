// gate-8a: layouts (both) and a full song with recap, cameras (candidate). node play.cjs PORT TAG full|layout
process.env.LIB5_GUITARS = 'strat'; process.env.LIB5_CHARS = 'alex';
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/lib5.cjs');
const port = +process.argv[2], tag = process.argv[3], full = process.argv[4] === 'full', OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/gate-8a/out/';
const R = {}; const log = (k, v) => { R[k] = v; console.log(tag, k, JSON.stringify(v)); };
const sizes = [[568, 320], [667, 375], [480, 800], [1280, 720], [960, 600]];
(async () => {
  const { browser, page, errors } = await L.open(port, {});
  try {
    await page.waitForFunction(() => /Stage Ready/.test(document.body.innerText), null, { timeout: 200000 }).catch(() => {});
    for (const [w, h] of sizes) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(900);
      log('launch' + w + 'x' + h, await page.evaluate(() => { const col = document.querySelector('#launchScreen > div.relative'); const b = document.getElementById('btnEnterStage').getBoundingClientRect(); return { scrollH: col.scrollHeight, clientH: col.clientHeight, scrollW: col.scrollWidth, clientW: col.clientWidth, enter: [Math.round(b.top), Math.round(b.bottom)], enterVisible: b.bottom <= innerHeight && b.top >= 0 }; }));
      await L.shot(page, `${OUT}${tag}_launch_${w}x${h}.jpg`);
    }
    await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0 });
    await page.evaluate(() => window.__shredder.controller.setMode('rhythm')); await page.waitForTimeout(500);
    for (const [w, h] of [[568, 320], [480, 800]]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(1200);
      log('stage' + w + 'x' + h, await page.evaluate(() => { const r = (el) => { const b = el.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom)]; }; return { lanes: r(document.querySelector('[data-lane="0"]')), canvas: r(document.getElementById('rhythmCanvas')), start: r(document.getElementById('btnStartSong')), vh: innerHeight }; }));
      await L.shot(page, `${OUT}${tag}_stage_${w}x${h}.jpg`);
    }
    await page.setViewportSize({ width: 960, height: 600 }); await page.waitForTimeout(800);
    if (full) {
      // shortest song
      const pick = await page.evaluate(() => { const sel = document.getElementById('songSelect'); const c = window.__shredder.controller; const out = []; for (const o of sel.options) { sel.value = o.value; sel.dispatchEvent(new Event('change')); out.push([o.value, c.song.durationSec]); } out.sort((a, b) => a[1] - b[1]); sel.value = out[0][0]; sel.dispatchEvent(new Event('change')); return { songs: out, picked: c.song.title, dur: c.song.durationSec }; });
      log('songs', pick);
      await page.click('#btnStartSong');
      // auto-player straight through the controller, timed against the audio clock
      await page.evaluate(() => { const c = window.__shredder.controller; window.__auto = setInterval(() => { if (!c.rhythmPlaying) return; const el = c.audio.getCurrentTime() - c.songStartAudioTime; const n = c.song.notes; for (let i = 0; i < n.length; i++) { if (c.noteStates[i] !== 0) continue; const off = n[i].timeSec - el; if (off > 0.03) break; if (off > -0.15) { c.hitRhythmLane(n[i].lane); break; } } }, 5); });
      await page.waitForTimeout(4000);
      await L.shot(page, `${OUT}${tag}_song_tps.jpg`);
      for (const cam of [1, 2, 3]) { await page.keyboard.press('KeyV'); await page.waitForTimeout(2500); await L.shot(page, `${OUT}${tag}_song_cam${cam}.jpg`); }
      await page.keyboard.press('KeyV');
      await page.waitForFunction(() => !document.getElementById('recapModal').classList.contains('hidden'), null, { timeout: (pick.dur + 60) * 1000 });
      await page.evaluate(() => clearInterval(window.__auto));
      await page.waitForTimeout(500);
      log('recap', await page.evaluate(() => { const c = window.__shredder.controller; return { text: document.getElementById('recapModal').innerText.replace(/\s+/g, ' '), focus: document.activeElement.id, hits: c.hitsCount, misses: c.missesCount, maxCombo: c.maxCombo, playing: c.rhythmPlaying }; }));
      await L.shot(page, `${OUT}${tag}_recap.jpg`);
      await page.keyboard.press('Space'); await page.waitForTimeout(400);
      const afterSpace = await page.evaluate(() => ({ recapOpen: !document.getElementById('recapModal').classList.contains('hidden'), playing: window.__shredder.controller.rhythmPlaying }));
      const tabs = []; for (let i = 0; i < 4; i++) { await page.keyboard.press('Tab'); tabs.push(await page.evaluate(() => document.activeElement.id)); }
      log('recapKeys', { afterSpace, tabs });
      await page.click('#btnRecapRetry'); await page.waitForTimeout(800);
      log('replay', await page.evaluate(async () => { const a = window.__shredder.audioEngine; const c = window.__shredder.controller; const t0 = a.getCurrentTime(), e0 = c.songElapsed; await new Promise((r) => setTimeout(r, 1500)); return { recapOpen: !document.getElementById('recapModal').classList.contains('hidden'), playing: c.rhythmPlaying, ctx: a.getContext().state, clockAdv: +(a.getCurrentTime() - t0).toFixed(2), elapsed: [+e0.toFixed(2), +c.songElapsed.toFixed(2)], focus: document.activeElement.id || document.activeElement.tagName }; }));
      await page.keyboard.press('Space'); await page.waitForTimeout(300);
      log('spaceAfterReplay', await page.evaluate(() => ({ playing: window.__shredder.controller.rhythmPlaying, recapOpen: !document.getElementById('recapModal').classList.contains('hidden') })));
      await page.click('#btnStopSong');
      await page.evaluate(() => window.__shredder.controller.setMode('freeplay'));
      for (const k of ['KeyY', 'KeyI', 'KeyJ', 'KeyK']) { await page.keyboard.press(k); await page.keyboard.press('Space'); await page.waitForTimeout(500); }
      await L.shot(page, `${OUT}${tag}_freeplay_end.jpg`);
    }
  } catch (e) { log('EXC', String(e).slice(0, 400)); }
  log('errors', errors.slice(0, 10));
  require('fs').writeFileSync(OUT + tag + '_play.json', JSON.stringify(R, null, 1));
  await browser.close();
})();
