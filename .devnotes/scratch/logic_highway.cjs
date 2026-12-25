// Standalone RhythmHighway render at devicePixelRatio 2 and on a narrow viewport, without booting the 3D game.
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  for (const [name, vp] of [['dpr2', { width: 900, height: 600 }], ['narrow', { width: 360, height: 640 }]]) {
    const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 2 });
    page.on('pageerror', e => console.log('PAGEERROR', e.message)); page.on('console', m => { if (m.type() === 'error') console.log('error', m.text()); });
    await page.route('**/src/main.ts*', r => r.fulfill({ contentType: 'application/javascript', body: 'import "/src/style.css";' }));
    await page.goto('http://localhost:5173/');
    const info = await page.evaluate(async () => {
      document.getElementById('bootLoaderScreen').remove(); document.getElementById('hudRoot').classList.remove('hidden');
      document.getElementById('rhythmPanel').classList.remove('hidden'); document.getElementById('freeplayHint').classList.add('hidden'); document.body.style.background = '#334';
      const { RhythmHighway } = await import('/src/ui/RhythmHighway.ts'); const { createConcertSongs } = await import('/src/game/Songs.ts');
      const canvas = document.getElementById('rhythmCanvas'); const hw = new RhythmHighway(canvas); const song = createConcertSongs()[2];
      const states = new Uint8Array(song.notes.length); states[0] = 1; states[1] = 2;
      await new Promise(r => setTimeout(r, 200));
      hw.setLaneHeld(1, true); hw.triggerLaneFlash(2); hw.showFeedback('PERFECT +150', '#fbbf24');
      const t = song.notes[1].timeSec + 0.1; const labels = ['J', 'K', 'L', 'U'];
      hw.render(0.05, t, song.notes, states, labels);
      // allocation/redraw check: static frame must be skipped
      const ctx = canvas.getContext('2d'); let clears = 0; const orig = ctx.clearRect.bind(ctx); ctx.clearRect = (...a) => { clears++; orig(...a); };
      for (let i = 0; i < 80; i++) hw.render(0.016, t, song.notes, states, labels); // animations run out, then frames are skipped
      const clearsAnimating = clears; clears = 0; for (let i = 0; i < 50; i++) hw.render(0.016, t, song.notes, states, labels);
      hw.showFeedback('GOOD +90', '#e4e4e7'); hw.triggerLaneFlash(0); hw.render(0.05, t, song.notes, states, labels);
      return { w: canvas.width, h: canvas.height, cw: canvas.clientWidth, ch: canvas.clientHeight, dpr: devicePixelRatio, clearsAnimating, clearsStatic: clears, sorted: song.notes.every((n, i) => i === 0 || n.timeSec >= song.notes[i - 1].timeSec), firstBacking: song.backing[0].timeSec };
    });
    console.log(name, JSON.stringify(info));
    await page.locator('#rhythmPanel').screenshot({ path: `logic/highway_${name}.png` });
    await page.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
