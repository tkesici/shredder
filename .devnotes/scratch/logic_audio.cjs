const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  page.on('pageerror', e => console.log('PAGEERROR', e.message)); page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text()); });
  await page.route('**/src/main.ts*', r => r.fulfill({ contentType: 'application/javascript', body: '' }));
  await page.goto('http://localhost:5173/');
  const out = await page.evaluate(async () => {
    const { AudioEngine } = await import('/src/audio/AudioEngine.ts'); const { BandAndCrowdAudio } = await import('/src/audio/BandAndCrowdAudio.ts');
    const a = new AudioEngine(); const band = new BandAndCrowdAudio(a);
    let t = performance.now(); a.init(); const initMs = performance.now() - t;
    t = performance.now(); a.prewarmCommonNotes(); const prewarmCallMs = performance.now() - t;
    t = performance.now(); band.playKick(); const firstBandMs = performance.now() - t;
    const ctx = a.getContext();
    // offline render of the real graph is not possible; instead tap the master bus with an analyser and look for clipping while hammering everything at once
    const an = ctx.createAnalyser(); an.fftSize = 2048; a.getMasterBus().connect(an); const buf = new Float32Array(2048); let prePeak = 0;
    const post = ctx.createAnalyser(); post.fftSize = 2048; // limiter output is not exposed; measure pre-limiter peak only
    a.applyPreset('metal');
    const iv = setInterval(() => { an.getFloatTimeDomainData(buf); for (const v of buf) prePeak = Math.max(prePeak, Math.abs(v)); }, 10);
    for (let i = 0; i < 12; i++) { a.strum([0, 0, 1, 2, 2, 0], i % 2 ? 'up' : 'down'); band.playKick(); band.playSnare(); band.playCrash(); band.playHiHat(true); band.playBassNote(40, 0.3); band.playCrowdCheer(1); a.playMissScratch(); await new Promise(r => setTimeout(r, 120)); }
    await new Promise(r => setTimeout(r, 600)); clearInterval(iv);
    const voices = a.stringVoices.filter(Boolean).length;
    await new Promise(r => setTimeout(r, 2600));
    return { sampleRate: ctx.sampleRate, state: ctx.state, initMs, prewarmCallMs, firstBandMs, prePeak, voicesDuring: voices, voicesAfterDecay: a.stringVoices.filter(Boolean).length, cache: a.bufferCache.size, curveCache: a.effectsRack.curveCache.size };
  });
  console.log(JSON.stringify(out));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
