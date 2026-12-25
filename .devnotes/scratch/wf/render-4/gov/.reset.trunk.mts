import { FrameGovernor } from '/tmp/claude-0/s/767637191183/scratchpad/wf/render-4/trunk/src/engine/FrameGovernor.ts';

interface Opt { refreshMs: number; costMs?: (scale: number, tier: number) => number; resets?: number[]; seconds?: number; capFromMs?: number; capMs?: number; maxScale?: number }
function run(o: Opt): { final: string; changes: string[]; n: number } {
  const gov = new FrameGovernor(0.55, o.maxScale ?? 1, 1, 3, 0);
  const total = (o.seconds ?? 60) * 1000;
  const resets = [...(o.resets ?? [])].sort((a, b) => a - b);
  let t = 0; const changes: string[] = [];
  gov.reset();
  while (t < total) {
    const cost = o.costMs ? o.costMs(gov.scale, gov.tier) : 4;
    let refresh = o.refreshMs;
    if (o.capFromMs !== undefined && t >= o.capFromMs) refresh = o.capMs ?? 33.333;
    const interval = Math.max(1, Math.ceil(cost / refresh - 1e-6)) * refresh;
    t += interval;
    while (resets.length && t >= resets[0]) { gov.reset(); resets.shift(); }
    if (gov.sample(t)) changes.push(`${(t / 1000).toFixed(1)}s:${gov.scale.toFixed(2)}/T${gov.tier}`);
  }
  return { final: `${gov.scale.toFixed(2)}/T${gov.tier}`, changes, n: changes.length };
}

console.log('# A. 30 Hz cap, fast machine, no reset');
const a = run({ refreshMs: 33.333 }); console.log('  final', a.final, a.changes.join(' '));
for (const hz of [24, 30, 40, 45]) { const r = run({ refreshMs: 1000 / hz }); console.log(`  ${hz} Hz cap, no reset: final ${r.final}  ${r.changes.join(' ')}`); }

console.log('# C. 30 Hz cap, ONE reset (window resize / tab shown) at time T after start; state after 60 s');
const byFinal = new Map<string, number[]>();
for (let ms = 100; ms <= 7000; ms += 100) { const r = run({ refreshMs: 33.333, resets: [ms] }); const l = byFinal.get(r.final) ?? []; l.push(ms); byFinal.set(r.final, l); }
for (const [k, v] of byFinal) console.log(`  final ${k}: reset at ${v[0] / 1000}..${v[v.length - 1] / 1000} s (${v.length} of 70 offsets)  e.g. ${v.slice(0, 12).map((x) => x / 1000).join(',')}`);
const ex = run({ refreshMs: 33.333, resets: [4000] }); console.log('  example reset at 4.0 s:', ex.final, ex.changes.join(' '));
const ex2 = run({ refreshMs: 33.333, resets: [2000] }); console.log('  example reset at 2.0 s:', ex2.final, ex2.changes.join(' '));
const long = run({ refreshMs: 33.333, resets: [4000], seconds: 1800 }); console.log('  reset at 4.0 s, after 30 min:', long.final, 'changes', long.n);

console.log('# C2. a drag-resize: resets every 100 ms from 1.0 s to 3.0 s (20 resize events), 30 Hz cap');
const drag = run({ refreshMs: 33.333, resets: Array.from({ length: 21 }, (_, i) => 1000 + i * 100) }); console.log('  final', drag.final, drag.changes.join(' '));
console.log('# C3. same single-reset sweep at a 60 Hz display (not capped) -> must all end 1.00/T0');
const ok60 = new Set<string>(); for (let ms = 100; ms <= 7000; ms += 100) ok60.add(run({ refreshMs: 16.667, resets: [ms] }).final); console.log('  finals', [...ok60].join(' '));

console.log('# D. cap to 30 Hz arrives at 60 s (battery saver) on a fast 60 Hz machine; one reset T after the cap');
const d = new Map<string, number[]>();
for (let ms = 100; ms <= 7000; ms += 100) { const r = run({ refreshMs: 16.667, capFromMs: 60000, resets: [60000 + ms], seconds: 180 }); const l = d.get(r.final) ?? []; l.push(ms); d.set(r.final, l); }
for (const [k, v] of d) console.log(`  final ${k}: reset ${v[0] / 1000}..${v[v.length - 1] / 1000} s after the cap (${v.length} of 70)`);

console.log('# E. slow GPU-bound machine (58 ms at full/1.0, fill 80 %), reset sweep: where does it end vs no reset');
const gpu = (s: number, tier: number): number => 2 + 56 * (0.8 * s * s + 0.2) * [1, 0.86, 0.72][tier];
console.log('  no reset:', run({ refreshMs: 16.667, costMs: gpu, seconds: 120 }).final);
const e = new Map<string, number>(); for (let ms = 100; ms <= 12000; ms += 100) { const f = run({ refreshMs: 16.667, costMs: gpu, resets: [ms], seconds: 120 }).final; e.set(f, (e.get(f) ?? 0) + 1); }
console.log('  with one reset:', [...e.entries()].map(([k, v]) => `${k} x${v}`).join('  '));
