// Pure-function checks of synthesizePluck (no browser): pitch, DC, level, tail level at buffer end, cost.
const ts = require('/home/user/shredder/node_modules/typescript');
const fs = require('fs');
const src = fs.readFileSync('/home/user/shredder/src/audio/AudioEngine.ts', 'utf8');
const fn = src.slice(src.indexOf('export function synthesizePluck'));
const js = ts.transpileModule(fn, { compilerOptions: { module: 'commonjs', target: 'es2022' } }).outputText;
const m = { exports: {} }; new Function('exports', js)(m.exports);
const synth = m.exports.synthesizePluck;

// deterministic PRNG so runs are comparable
function seedRandom(seed) { let s = seed >>> 0; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function estimatePitch(buf, sr, f0, off, N) {
  const p0 = sr / f0; let best = -Infinity, bl = 0;
  const ac = (l) => { let s = 0; for (let i = 0; i < N; i++) s += buf[off + i] * buf[off + i + l]; return s; };
  for (let l = Math.floor(p0 * 0.94); l <= Math.ceil(p0 * 1.06); l++) { const v = ac(l); if (v > best) { best = v; bl = l; } }
  const a = ac(bl - 1), b = ac(bl), c = ac(bl + 1); const d = 0.5 * (a - c) / (a - 2 * b + c); return sr / (bl + d);
}
function stats(buf, a, b) { let s = 0, s2 = 0, pk = 0; for (let i = a; i < b; i++) { s += buf[i]; s2 += buf[i] * buf[i]; pk = Math.max(pk, Math.abs(buf[i])); } const n = b - a; return { mean: s / n, rms: Math.sqrt(s2 / n), peak: pk }; }
const db = (x) => (20 * Math.log10(Math.max(1e-9, x))).toFixed(1);

const mode = process.argv[2] || 'all';
for (const sr of [44100, 48000]) {
  console.log(`\n=== sampleRate ${sr} ===`);
  for (const [label, palm, ac, dur] of [['electric', false, false, 2.0], ['acoustic', false, true, 1.85], ['palm', true, false, 0.38]]) {
    console.log(`-- ${label}`);
    for (const midi of [28, 33, 40, 45, 50, 55, 59, 64, 67, 71, 76]) {
      const f = 440 * 2 ** ((midi - 69) / 12);
      const len = Math.floor(sr * dur);
      // average over seeds for DC stats
      let centsSum = 0, n = 0, dcAbsMax = 0, dc0s = [], tailRel = 0, ms = 0, pk = 0, rms0 = 0, dcEnd = 0;
      for (let seed = 1; seed <= 8; seed++) {
        seedRandom(seed * 7919 + midi);
        const out = new Float32Array(len);
        const t = process.hrtime.bigint(); synth(out, sr, f, palm, ac); ms += Number(process.hrtime.bigint() - t) / 1e6;
        const N = Math.min(8192, Math.floor(len * 0.5)); const off = Math.floor(sr * 0.05);
        const est = estimatePitch(out, sr, f, off, N);
        centsSum += 1200 * Math.log2(est / f); n++;
        const p = Math.round(sr / f);
        const first = stats(out, 0, p * 4);            // first 4 periods
        dc0s.push(first.mean); dcAbsMax = Math.max(dcAbsMax, Math.abs(first.mean)); rms0 += first.rms; pk = Math.max(pk, first.peak);
        const fadeStart = len - Math.floor(sr * 0.04);
        const tail = stats(out, fadeStart - p * 8, fadeStart); // last 8 periods before the 40 ms fade
        tailRel += tail.rms / first.rms; dcEnd = Math.max(dcEnd, Math.abs(tail.mean));
      }
      console.log(`midi ${String(midi).padStart(2)} ${f.toFixed(1).padStart(6)}Hz cents ${(centsSum / n).toFixed(2).padStart(6)}  peak ${pk.toFixed(2)} rms0 ${(rms0 / n).toFixed(3)} |DC0|max ${dcAbsMax.toFixed(3)} (${db(dcAbsMax / (rms0 / n))} dB re rms) |DC|end max ${dcEnd.toFixed(3)}  level just before end-fade ${db(tailRel / n)} dB re start  ${(ms / n).toFixed(2)} ms/buffer`);
    }
  }
}
