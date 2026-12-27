// probes.cjs <port> <label> — launch-screen layout at common sizes (scroll containers, scrollbars, clipping), then on the stage:
// recap focus / Shift+Tab, H with a song, audio-unavailable notice count. Screenshots to out/probe_<label>_*.jpg
const { chromium } = require('playwright'); const fs = require('fs');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const OUT = '/tmp/claude-0/s/767637191183/scratchpad/wf/gate-8b/out';
(async () => {
  const port = +process.argv[2], label = process.argv[3];
  const { browser, page, errors, bootMs } = await L.open(port, { width: 1280, height: 720 });
  console.log('boot', bootMs);
  const sizes = [[1920, 1080], [1366, 768], [1280, 720], [1024, 600], [800, 480], [768, 1024], [390, 844], [360, 640], [667, 375], [568, 320]];
  for (const [w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(700);
    const r = await page.evaluate(() => {
      const col = document.querySelector('#launchScreen > div.relative.z-10');
      const enter = document.getElementById('btnEnterStage').getBoundingClientRect();
      // every visible descendant that pokes outside the column box (would be clipped by an overflow container)
      const cr = col.getBoundingClientRect(); let out = [];
      for (const el of col.querySelectorAll('*')) { const b = el.getBoundingClientRect(); if (!b.width || !b.height) continue; if (getComputedStyle(el).visibility === 'hidden') continue;
        if (b.left < cr.left - 0.5 || b.right > cr.right + 0.5 || b.top < cr.top - 0.5 || b.bottom > cr.bottom + 0.5) out.push((el.id || el.className.toString().slice(0, 40)) + ' ' + [b.left, b.top, b.right, b.bottom].map(Math.round).join(',')); }
      return { sh: col.scrollHeight, ch: col.clientHeight, sw: col.scrollWidth, cw: col.clientWidth, sbW: col.offsetWidth - col.clientWidth, sbH: col.offsetHeight - col.clientHeight, ox: getComputedStyle(col).overflowX, oy: getComputedStyle(col).overflowY, enter: [Math.round(enter.top), Math.round(enter.bottom)], outside: out.slice(0, 6), nOutside: out.length };
    });
    console.log('launch', w + 'x' + h, JSON.stringify(r));
    if ([1280, 390, 568, 1024].includes(w)) await page.screenshot({ path: `${OUT}/probe_${label}_launch_${w}x${h}.jpg`, type: 'jpeg', quality: 70, timeout: 120000 });
  }
  // aria state of launch choices
  console.log('aria', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-guitar],[data-venue],[data-char],[data-headwear],#btnToggleShades')].map((b) => (b.dataset.guitar || b.dataset.venue || b.dataset.char || b.dataset.headwear || b.id) + '=' + b.getAttribute('aria-pressed') + '/' + b.classList.contains('active')).join(' '))));
  await page.setViewportSize({ width: 960, height: 600 }); await page.waitForTimeout(500);
  await L.enterStage(page, {});
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden') && !document.querySelector('.is-loading'), null, { timeout: 240000 });
  // rhythm song, then end it quickly through the DEV handle to get the recap
  await page.click('#btnHudMode'); await page.waitForTimeout(300); await page.click('#btnStartSong'); await page.waitForTimeout(1500);
  await page.keyboard.press('KeyH'); await page.waitForTimeout(400);
  const hState = await page.evaluate(() => { const r = document.getElementById('hudRoot'); const b = document.getElementById('btnHudMenu').getBoundingClientRect(); const el = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return { inert: r.inert, op: r.style.opacity, hit: el && (el.id || el.tagName) }; });
  await page.keyboard.press('KeyH'); await page.waitForTimeout(400);
  const hBack = await page.evaluate(() => ({ inert: document.getElementById('hudRoot').inert, op: document.getElementById('hudRoot').style.opacity }));
  console.log('H', JSON.stringify(hState), JSON.stringify(hBack));
  await page.screenshot({ path: `${OUT}/probe_${label}_song.jpg`, type: 'jpeg', quality: 70, timeout: 120000 });
  const c = await page.evaluate(() => { const c = window.__shredder.controller; return Object.keys(c).filter((k) => /song|recap|finish/i.test(k)).join(','); });
  console.log('controller keys', c);
  // open the recap by finishing the song: fast-forward the song clock
  const fin = await page.evaluate(async () => { const c = window.__shredder.controller; if (typeof c.finishSong === 'function') { c.finishSong(); return 'finishSong'; } c.songStartAudioTime -= 1000; return 'clock'; });
  await page.waitForFunction(() => !document.getElementById('recapModal').classList.contains('hidden'), null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(500);
  const f0 = await page.evaluate(() => ({ open: !document.getElementById('recapModal').classList.contains('hidden'), active: document.activeElement && (document.activeElement.id || document.activeElement.tagName) }));
  await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(200);
  const f1 = await page.evaluate(() => ({ active: document.activeElement && (document.activeElement.id || document.activeElement.textContent.trim().slice(0, 20) || document.activeElement.tagName), inside: document.getElementById('recapModal').contains(document.activeElement) }));
  await page.keyboard.press('Tab'); await page.waitForTimeout(200);
  const f2 = await page.evaluate(() => ({ active: document.activeElement && (document.activeElement.id || document.activeElement.tagName), inside: document.getElementById('recapModal').contains(document.activeElement) }));
  console.log('recap', fin, JSON.stringify(f0), 'shiftTab', JSON.stringify(f1), 'tab', JSON.stringify(f2));
  await page.screenshot({ path: `${OUT}/probe_${label}_recap.jpg`, type: 'jpeg', quality: 70, timeout: 120000 });
  console.log('errors', JSON.stringify(errors));
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
