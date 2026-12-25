import { FrameGovernor } from '/tmp/claude-0/s/767637191183/scratchpad/wf/render-4/trunk/src/engine/FrameGovernor.ts';
type Cost = (scale: number, tier: number, tMs: number) => number;
const TIER_F = [1, 0.86, 0.72];
function run(name: string, refreshMs: number, cost: Cost, minutes = 12, quantise = true, maxScale = 1): void {
  const gov = new FrameGovernor(0.55, maxScale, 1, 3, 0);
  let t = 0; const log: string[] = [];
  while (t < minutes * 60000) {
    const c = cost(gov.scale, gov.tier, t);
    t += quantise ? Math.max(1, Math.ceil(c / refreshMs - 1e-6)) * refreshMs : Math.max(c, refreshMs);
    if (gov.sample(t)) log.push(`${(t / 1000).toFixed(0)}s:${gov.scale.toFixed(2)}/T${gov.tier}`);
  }
  console.log(`\n# ${name}\n  final ${gov.scale.toFixed(2)}/T${gov.tier}, ${log.length} changes: ${log.join(' ')}`);
}
const gpu = (base: number, fill = 0.8, cpu = 2): Cost => (s, tier) => cpu + base * (fill * s * s + (1 - fill)) * TIER_F[tier];
// A heavy spell of 150 s (other app, thermal), then the machine is fast again: how long until full quality is back?
run('fill-bound: 12 ms normally, 45 ms during 60..210 s (60 Hz)', 16.667, (s, tier, t) => gpu(t > 60000 && t < 210000 ? 43 : 10)(s, tier, t));
run('fill-bound: 12 ms normally, 80 ms during 60..210 s (reaches tiers) (60 Hz)', 16.667, (s, tier, t) => gpu(t > 60000 && t < 210000 ? 78 : 10)(s, tier, t));
// Not resolution-bound: shadow/vertex/CPU share dominates, cheaper tiers would help but resolution steps do not
run('shadow/vertex-bound unquantised (fill 10%): 23.5 ms full, 20.5 reduced, 17.5 minimal at scale 1', 6.944, gpu(21.5, 0.1), 5, false);
run('shadow/vertex-bound 60 Hz (fill 10%): 34 ms full, 29.5 reduced, 25 minimal', 16.667, gpu(32, 0.1), 5);
run('draw-call bound CPU: 19 ms full, 17.5 reduced, 14.5 minimal at any scale (60 Hz)', 16.667, (s, tier) => [19, 17.5, 14.5][tier], 5);
