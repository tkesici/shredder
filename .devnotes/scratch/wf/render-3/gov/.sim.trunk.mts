import { FrameGovernor } from '/tmp/claude-0/s/767637191183/scratchpad/wf/render-3/trunk/src/engine/FrameGovernor.ts';

type Cost = (scale: number, tier: number, tMs: number) => number;
interface Scenario { name: string; refreshMs: number; cost: Cost; maxScale?: number; minutes?: number; tiers?: number; events?: Array<{ atMs: number; extraMs: number; frames?: number }>; quantise?: boolean }

let seed = 12345;
const rnd = (): number => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

function run(sc: Scenario): void {
  const tiers = sc.tiers ?? 3;
  const gov = new FrameGovernor(0.55, sc.maxScale ?? 1, 1, tiers, 0);
  const totalMs = (sc.minutes ?? 10) * 60000;
  let t = 0; let changes = 0; const log: string[] = [];
  let degradedMs = 0; let lastChangeAt = 0; let changesAfterFirstMinute = 0;
  const timeAt = new Map<string, number>();
  let frames = 0; let sumInterval = 0;
  const pending = (sc.events ?? []).map((e) => ({ ...e, left: e.frames ?? 1 }));
  while (t < totalMs) {
    let cost = sc.cost(gov.scale, gov.tier, t) * (1 + (rnd() - 0.5) * 0.04);
    for (const e of pending) if (t >= e.atMs && e.left > 0) { cost += e.extraMs; e.left--; }
    const interval = sc.quantise === false ? Math.max(cost, sc.refreshMs) : Math.max(1, Math.ceil(cost / sc.refreshMs - 1e-6)) * sc.refreshMs + (rnd() - 0.5) * 0.4;
    t += interval; frames++; sumInterval += interval;
    const key = `${gov.scale.toFixed(2)}/T${gov.tier}`;
    timeAt.set(key, (timeAt.get(key) ?? 0) + interval);
    if (gov.scale < 0.999 || gov.tier > 0) degradedMs += interval;
    if (gov.sample(t)) {
      changes++; lastChangeAt = t; if (t > 60000) changesAfterFirstMinute++;
      if (log.length < 28) log.push(`${(t / 1000).toFixed(1)}s:${gov.scale.toFixed(2)}/T${gov.tier}`);
    }
  }
  const dist = [...timeAt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k}=${((100 * v) / totalMs).toFixed(0)}%`).join(' ');
  console.log(`\n# ${sc.name}\n  final ${gov.scale.toFixed(2)}/T${gov.tier}  changes ${changes} (after 1st min: ${changesAfterFirstMinute})  last change at ${(lastChangeAt / 1000).toFixed(1)}s  degraded ${(100 * degradedMs / totalMs).toFixed(1)}% of time  mean fps ${(1000 * frames / sumInterval).toFixed(1)}\n  time at: ${dist}\n  first changes: ${log.join(' ')}`);
}

const TIER_F = [1, 0.86, 0.72];
const fast: Cost = () => 4;
const gpu = (base: number, fill = 0.8, cpu = 2): Cost => (s, tier) => cpu + base * (fill * s * s + (1 - fill)) * TIER_F[tier];

for (const [hz, r] of [[30, 33.333], [50, 20], [60, 16.667], [144, 6.944]] as const) {
  run({ name: `vsync-capped ${hz} Hz, fast machine (4 ms/frame), maxScale 1`, refreshMs: r, cost: fast });
  run({ name: `vsync-capped ${hz} Hz, fast machine, maxScale 1.48 (retina)`, refreshMs: r, cost: fast, maxScale: 1.48 });
}
run({ name: 'capped 30 Hz but frames arrive unquantised 33.3 +- jitter', refreshMs: 33.333, cost: fast, quantise: false });
run({ name: 'GPU-bound 60 Hz: 32 ms at full/1.0 (fill 80%)', refreshMs: 16.667, cost: gpu(30) });
run({ name: 'GPU-bound 60 Hz: 60 ms at full/1.0 (needs tiers at min scale)', refreshMs: 16.667, cost: gpu(58) });
run({ name: 'GPU-bound 60 Hz: 120 ms at full/1.0 (cannot reach calm at all)', refreshMs: 16.667, cost: gpu(118) });
run({ name: 'GPU-bound 60 Hz unquantised: 26 ms at full/1.0', refreshMs: 16.667, cost: gpu(24), quantise: false });
run({ name: 'borderline 60 Hz: 17.2 ms at full/1.0 (just misses vsync)', refreshMs: 16.667, cost: gpu(15.2) });
run({ name: 'borderline 60 Hz unquantised: 20.5 ms at full/1.0 (under the 21 ms line)', refreshMs: 16.667, cost: gpu(18.5), quantise: false });
run({ name: 'holds reduced@1.0 (15.5 ms) but not full@1.0 (17.8 ms), 60 Hz', refreshMs: 16.667, cost: gpu(15.8, 0.8, 2) });
run({ name: 'CPU-bound 60 Hz: 28 ms whatever the quality', refreshMs: 16.667, cost: () => 28 });
run({ name: 'CPU-bound unquantised 24 ms whatever the quality', refreshMs: 16.667, cost: () => 24, quantise: false });
run({ name: 'fast 60 Hz + one 200 ms hitch at 30 s', refreshMs: 16.667, cost: fast, events: [{ atMs: 30000, extraMs: 196 }] });
run({ name: 'fast 60 Hz + one 240 ms hitch at 30 s', refreshMs: 16.667, cost: fast, events: [{ atMs: 30000, extraMs: 236 }] });
run({ name: 'fast 60 Hz + hitches of 120 ms every 2 s for 10 s (venue switch, GC)', refreshMs: 16.667, cost: fast, events: [0, 1, 2, 3, 4].map((i) => ({ atMs: 30000 + i * 2000, extraMs: 116 })) });
run({ name: 'fast 60 Hz + 1.2 s of 40 ms frames at 30 s (shader/venue burst)', refreshMs: 16.667, cost: fast, events: [{ atMs: 30000, extraMs: 36, frames: 30 }] });
run({ name: 'fast 60 Hz retina (maxScale 1.48), GPU 9 ms at 1.0: probes up', refreshMs: 16.667, cost: gpu(7), maxScale: 1.48 });
run({ name: 'thermal: GPU 12 ms for 3 min, then 26 ms for 3 min, then 12 ms (60 Hz)', refreshMs: 16.667, cost: (s, tier, t) => gpu(t > 180000 && t < 360000 ? 24 : 10)(s, tier, t) });
run({ name: '30 Hz cap arrives after 2 min on a machine sitting at 0.72/T0 (GPU 22 ms)', refreshMs: 16.667, cost: (s, tier, t) => (t > 120000 ? Math.max(30, gpu(20)(s, tier, t)) : gpu(20)(s, tier, t)) });
