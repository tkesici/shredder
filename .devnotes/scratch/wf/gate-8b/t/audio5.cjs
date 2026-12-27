// audio5.cjs URL out — production build: Enter at the reveal, rhythm song started right after entering, then freeplay chords and strums; listens at the destination.
const { chromium } = require('playwright'); const fs = require('fs');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const INIT = () => {
  const A = (window.__au = { starts: 0, ctx: null, tap: null, peaks: [] });
  const oc = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...r) { try { if (dest instanceof AudioDestinationNode && !A.tap) { A.ctx = dest.context; A.tap = A.ctx.createAnalyser(); A.tap.fftSize = 2048; } if (dest instanceof AudioDestinationNode) oc.call(this, A.tap); } catch (e) {} return oc.call(this, dest, ...r); };
  for (const C of [window.AudioBufferSourceNode, window.OscillatorNode]) { if (!C) continue; const os = C.prototype.start; C.prototype.start = function (...a) { A.starts++; return os.apply(this, a); }; }
  const buf = new Float32Array(2048);
  setInterval(() => { if (!A.tap) return; A.tap.getFloatTimeDomainData(buf); let p = 0; for (let i = 0; i < buf.length; i++) p = Math.max(p, Math.abs(buf[i])); A.peak = Math.max(A.peak || 0, p); }, 20);
  window.__peak = () => { const p = A.peak || 0; A.peak = 0; return { peak: +p.toFixed(4), starts: A.starts, state: A.ctx ? A.ctx.state : 'none', t: A.ctx ? +A.ctx.currentTime.toFixed(2) : -1 }; };
  new MutationObserver(() => { const l = document.getElementById('launchScreen'); if (l && !l.classList.contains('hidden') && !window.__clicked) { window.__clicked = performance.now(); setTimeout(() => document.getElementById('btnEnterStage').click(), 0); } }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
};
(async () => {
  const [url, out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: GL }); const p = await b.newPage({ viewport: { width: 960, height: 600 } });
  const errs = []; p.on('pageerror', (e) => errs.push('page ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('con ' + m.text().slice(0, 200)));
  await p.addInitScript(INIT); const t0 = Date.now(); await p.goto(url);
  await p.waitForFunction(() => window.__clicked && document.getElementById('launchScreen').classList.contains('hidden'), null, { timeout: 300000, polling: 100 });
  const res = { stageAt: Date.now() - t0, steps: [] }; const pk = async (name) => { const r = await p.evaluate(() => window.__peak()); res.steps.push([name, r]); console.log(name, JSON.stringify(r)); return r; };
  await pk('entered');
  await p.click('#btnHudMode'); await p.waitForTimeout(300);
  res.modeText = await p.evaluate(() => document.getElementById('btnHudMode').textContent);
  await p.click('#btnStartSong'); await p.waitForTimeout(2500); await pk('song 2.5 s');
  await p.screenshot({ path: out + '/rhythm_1.jpg', type: 'jpeg', quality: 85, timeout: 120000 });
  for (const k of ['KeyY', 'KeyU', 'KeyI', 'KeyK', 'KeyJ']) { await p.keyboard.press(k); await p.waitForTimeout(150); await p.keyboard.press('Space'); await p.waitForTimeout(900); await pk('rhythm ' + k + '+Space'); }
  res.rhythmStats = await p.evaluate(() => ({ stats: document.getElementById('hudRhythmStats') && document.getElementById('hudRhythmStats').textContent.replace(/\s+/g, ' ').trim(), bar: document.getElementById('songProgressBar').style.transform, chord: document.getElementById('hudChord').textContent.trim() }));
  await p.waitForTimeout(3000); res.rhythmStats2 = await p.evaluate(() => ({ bar: document.getElementById('songProgressBar').style.transform, stats: document.getElementById('hudRhythmStats').textContent.replace(/\s+/g, ' ').trim() }));
  await p.screenshot({ path: out + '/rhythm_2.jpg', type: 'jpeg', quality: 85, timeout: 120000 });
  await p.click('#btnStopSong'); await p.waitForTimeout(500); await p.click('#btnHudMode'); await p.waitForTimeout(1500); await pk('back to freeplay (quiet?)');
  await p.waitForTimeout(1500); await pk('silence');
  for (const k of ['KeyK', 'KeyL', 'KeyY']) { await p.keyboard.press(k); await p.waitForTimeout(700); await pk('free chord ' + k); await p.keyboard.press('Space'); await p.waitForTimeout(700); await pk('free strum after ' + k); }
  for (const k of ['Digit1', 'Digit6']) { await p.keyboard.press(k); await p.waitForTimeout(600); await pk('pluck ' + k); }
  res.errs = errs; fs.writeFileSync(out + '/audio.json', JSON.stringify(res, null, 1)); console.log(JSON.stringify({ stageAt: res.stageAt, modeText: res.modeText, rhythmStats: res.rhythmStats, rhythmStats2: res.rhythmStats2, errs }));
  await b.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
