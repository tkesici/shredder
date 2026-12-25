const ts = require('/home/user/shredder/node_modules/typescript');
const fs = require('fs');
const src = fs.readFileSync('/home/user/shredder/src/audio/AudioEngine.ts', 'utf8');
const fn = src.slice(src.indexOf('export function synthesizePluck'));
const js = ts.transpileModule(fn, { compilerOptions: { module: 'commonjs', target: 'es2022' } }).outputText;
const m = { exports: {} }; new Function('exports', js)(m.exports);
const sr = 48000;
function estimate(buf, f0) { // autocorrelation peak with parabolic interpolation near expected period
  const N = 16384, off = 2000; const p0 = sr / f0; let best = -1, bl = 0; const ac = l => { let s = 0; for (let i = 0; i < N; i++) s += buf[off + i] * buf[off + i + l]; return s; };
  for (let l = Math.floor(p0 * 0.93); l <= Math.ceil(p0 * 1.07); l++) { const v = ac(l); if (v > best) { best = v; bl = l; } }
  const a = ac(bl - 1), b = ac(bl), c = ac(bl + 1); const d = 0.5 * (a - c) / (a - 2 * b + c); return sr / (bl + d);
}
for (const midi of [28, 40, 52, 64, 71, 76, 83, 88]) {
  const f = 440 * 2 ** ((midi - 69) / 12); const out = new Float32Array(sr * 2); const t = process.hrtime.bigint();
  m.exports.synthesizePluck(out, sr, f, false, false); const ms = Number(process.hrtime.bigint() - t) / 1e6;
  const est = estimate(out, f); let peak = 0, tail = 0; for (let i = 0; i < out.length; i++) { peak = Math.max(peak, Math.abs(out[i])); if (i > sr * 1.5 && i < sr * 1.6) tail = Math.max(tail, Math.abs(out[i])); }
  const oldF = sr / (Math.max(2, Math.round(sr / f)) - 0.5);
  console.log(midi, f.toFixed(2), 'est', est.toFixed(2), 'cents', (1200 * Math.log2(est / f)).toFixed(1), 'oldCents', (1200 * Math.log2(oldF / f)).toFixed(1), 'peak', peak.toFixed(2), 'tail@1.5s', tail.toFixed(3), ms.toFixed(2) + 'ms', isFinite(peak));
}
