// resize.mts — a reset that comes with a real change of load: the window grows or shrinks while a descent is under way.
// The state 120 s later must equal that of a machine that ran at the new window size from the start.
import { FrameGovernor } from '/tmp/claude-0/s/767637191183/scratchpad/wf/render-4/trunk/src/engine/FrameGovernor.ts';

type Cost = (scale: number, tier: number, area: number) => number;
function run(cost: Cost, refreshMs: number, resizeAtMs: number | null, areaBefore: number, areaAfter: number, seconds = 120): { final: string; changes: string[]; lastMs: number } {
  const gov = new FrameGovernor(0.55, 1, 1, 3, 0);
  gov.reset();
  let t = 0; let area = areaBefore; let resized = resizeAtMs === null; const changes: string[] = []; let lastMs = 0;
  if (resized) area = areaAfter;
  while (t < seconds * 1000) {
    const interval = Math.max(1, Math.ceil(cost(gov.scale, gov.tier, area) / refreshMs - 1e-6)) * refreshMs;
    t += interval; lastMs = interval;
    if (!resized && t >= (resizeAtMs as number)) { resized = true; area = areaAfter; gov.reset(); }
    if (gov.sample(t)) changes.push(`${(t / 1000).toFixed(1)}s:${gov.scale.toFixed(2)}/T${gov.tier}`);
  }
  return { final: `${gov.scale.toFixed(2)}/T${gov.tier}`, changes, lastMs };
}
const machines: Record<string, Cost> = {
  // fill-bound: cost follows the pixel count
  'gpu 40 ms': (s, tier, a) => 2 + 38 * a * (0.85 * s * s + 0.15) * [1, 0.86, 0.72][tier],
  'gpu 26 ms': (s, tier, a) => 2 + 24 * a * (0.85 * s * s + 0.15) * [1, 0.86, 0.72][tier],
  // draw-call-bound: resolution does nothing, tiers do
  'draw 19/17.5/14.5 ms': (_s, tier) => [19, 17.5, 14.5][tier],
  'fast': () => 4,
};
let bad = 0; let total = 0;
for (const [name, cost] of Object.entries(machines)) {
  for (const refresh of [16.667, 33.333]) {
    for (const [a0, a1] of [[1, 2], [2, 1], [1, 0.5], [0.5, 1]]) {
      const ref = run(cost, refresh, null, a0, a1);
      const finals = new Map<string, number>();
      for (let ms = 200; ms <= 8000; ms += 200) { const r = run(cost, refresh, ms, a0, a1); finals.set(r.final, (finals.get(r.final) ?? 0) + 1); total++; if (r.final !== ref.final) bad++; }
      console.log(`${name.padEnd(22)} ${(1000 / refresh).toFixed(0)} Hz area ${a0}->${a1}: from the start ${ref.final} (${ref.lastMs.toFixed(1)} ms) | resized mid-way: ${[...finals.entries()].map(([k, v]) => `${k} x${v}`).join('  ')}`);
    }
  }
}
console.log(`runs ${total}, ending elsewhere than a machine that started at the new size: ${bad}`);
