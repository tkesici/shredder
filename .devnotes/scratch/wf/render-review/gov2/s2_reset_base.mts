import { FrameGovernor } from './FrameGovernor_base.ts';
function run(resets: number[], seconds = 60, refreshMs = 33.333): { final: string; changes: string[] } {
  const gov = new FrameGovernor(0.55, 1, 1); const total = seconds * 1000; const rs = [...resets]; let t = 0; const changes: string[] = [];
  gov.reset();
  while (t < total) { t += refreshMs; while (rs.length && t >= rs[0]) { gov.reset(); rs.shift(); } if (gov.sample(t)) changes.push(`${(t / 1000).toFixed(1)}s:${gov.scale.toFixed(2)}`); }
  return { final: gov.scale.toFixed(2), changes };
}
const a = run([]); console.log('baseline governor, 30 Hz cap, no reset:', a.final, a.changes.join(' '));
const m = new Map<string, number[]>();
for (let ms = 100; ms <= 7000; ms += 100) { const r = run([ms]); const l = m.get(r.final) ?? []; l.push(ms); m.set(r.final, l); }
for (const [k, v] of m) console.log(`  final ${k}: reset at ${v[0] / 1000}..${v[v.length - 1] / 1000} s (${v.length} of 70)`);
