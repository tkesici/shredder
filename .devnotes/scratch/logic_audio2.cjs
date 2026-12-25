const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  await page.goto('about:blank');
  for (let k = 0; k < 3; k++) console.log(JSON.stringify(await page.evaluate(async () => {
    const T = () => performance.now(); let t = T(); const ctx = new AudioContext({ latencyHint: 'interactive' }); const ctxMs = T() - t;
    t = T(); const length = Math.floor(ctx.sampleRate * 2.3); const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = impulse.getChannelData(ch); let lp = 0; for (let i = 0; i < length; i++) { lp = lp * 0.65 + (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.2) * 0.35; d[i] = lp; } }
    const impMs = T() - t; t = T(); const conv = ctx.createConvolver(); conv.buffer = impulse; const convMs = T() - t;
    t = T(); const ws = ctx.createWaveShaper(); ws.oversample = '4x'; const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) c[i] = Math.tanh(i / 512 - 1); ws.curve = c; ctx.createDynamicsCompressor(); ctx.createDelay(1.5); const restMs = T() - t;
    await ctx.close(); return { ctxMs, impMs, convMs, restMs };
  })));
  await browser.close();
})();
