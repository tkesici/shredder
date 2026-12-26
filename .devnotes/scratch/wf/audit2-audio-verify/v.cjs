const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  await page.goto('about:blank');
  const out = await page.evaluate(async () => {
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    // Replica of AudioEngine.suspend/resume gating
    function mk() {
      const e = { ctx: new AudioContext(), held: false };
      e.suspend = () => { e.held = true; if (e.ctx.state === 'running') e.ctx.suspend().catch(()=>{}); };
      e.resume = () => { e.held = false; if (e.ctx.state !== 'running' && e.ctx.state !== 'closed') e.ctx.resume().catch(()=>{}); };
      return e;
    }
    const res = {};
    for (const gap of [0, 1, 5]) {
      const e = mk(); await e.ctx.resume(); await sleep(100);
      e.suspend(); await sleep(200);            // tab hidden, settled
      const s0 = e.ctx.state;
      e.resume(); if (gap) await sleep(gap); const mid = e.ctx.state; e.suspend(); // show then hide
      await sleep(300); const t0 = e.ctx.currentTime; await sleep(500); const t1 = e.ctx.currentTime;
      res['showHide_gap' + gap] = { s0, mid, final: e.ctx.state, held: e.held, clockAdvancedWhileHeld: +(t1 - t0).toFixed(3) };
      await e.ctx.close();
    }
    // AU1: replica of delay with feedback, 440 Hz echo, glide 0.36->0.24 tau 0.03 at t=1.0
    const sr = 48000, oc = new OfflineAudioContext(1, sr * 1.6, sr);
    const osc = oc.createOscillator(); osc.frequency.value = 440; const g = oc.createGain();
    g.gain.setValueAtTime(1, 0); g.gain.setValueAtTime(0, 0.3);
    const d = oc.createDelay(2); d.delayTime.value = 0.36; const fb = oc.createGain(); fb.gain.value = 0.32;
    osc.connect(g); g.connect(d); d.connect(fb); fb.connect(d); d.connect(oc.destination);
    d.delayTime.setTargetAtTime(0.24, 1.0, 0.03);
    osc.start(0); osc.stop(0.3);
    const buf = await oc.startRendering(); const x = buf.getChannelData(0);
    function freq(a, b) { let z = 0; for (let i = Math.floor(a*sr)+1; i < b*sr; i++) if ((x[i-1] < 0) !== (x[i] < 0)) z++; return +(z / 2 / (b - a)).toFixed(0); }
    function rms(a,b){let s=0,n=0;for(let i=Math.floor(a*sr);i<b*sr;i++){s+=x[i]*x[i];n++;}return +Math.sqrt(s/n).toFixed(4);}
    res.delay = { before: freq(0.9, 1.0), rmsBefore: rms(0.9,1.0), first30ms: freq(1.0, 1.03), next70ms: freq(1.03, 1.1), after: freq(1.2, 1.3), rmsAfter: rms(1.2,1.3) };
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})();
