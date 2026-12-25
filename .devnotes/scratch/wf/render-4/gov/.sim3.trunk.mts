// sim3: the scenarios the review found wanting (G1, G2) and the guarantees that must survive, as checks.
import { FrameGovernor } from '/tmp/claude-0/s/767637191183/scratchpad/wf/render-4/trunk/src/engine/FrameGovernor.ts';
type Cost = (scale: number, tier: number, tMs: number) => number;
interface Result { finalScale: number; finalTier: number; changes: Array<[number, number, number]>; fps: number; fpsLastMinute: number; degradedMs: number }
function run(refreshMs: number, cost: Cost, o: { minutes?: number; quantise?: boolean; maxScale?: number; tiers?: number; jitter?: number } = {}): Result {
  const gov = new FrameGovernor(0.55, o.maxScale ?? 1, 1, o.tiers ?? 3, 0);
  const total = (o.minutes ?? 10) * 60000;
  let seed = 4242; const rnd = (): number => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  let t = 0; let frames = 0; let framesLast = 0; let degradedMs = 0; const changes: Array<[number, number, number]> = [];
  while (t < total) {
    const c = cost(gov.scale, gov.tier, t) * (1 + (rnd() - 0.5) * (o.jitter ?? 0.02));
    const interval = o.quantise === false ? Math.max(c, refreshMs) : Math.max(1, Math.ceil(c / refreshMs - 1e-6)) * refreshMs;
    t += interval; frames++; if (t > total - 60000) framesLast++;
    if (gov.scale < 0.999 || gov.tier > 0) degradedMs += interval;
    if (gov.sample(t)) changes.push([+(t / 1000).toFixed(1), +gov.scale.toFixed(2), gov.tier]);
  }
  return { finalScale: +gov.scale.toFixed(2), finalTier: gov.tier, changes, fps: (1000 * frames) / t, fpsLastMinute: framesLast / 60, degradedMs };
}
const TIER_F = [1, 0.86, 0.72];
const gpu = (base: number, fill = 0.8, cpu = 2): Cost => (s, tier) => cpu + base * (fill * s * s + (1 - fill)) * TIER_F[tier];
let failed = 0;
function check(name: string, r: Result, ok: boolean, expect: string): void {
  if (!ok) failed++;
  const ch = r.changes.slice(0, 14).map(([t, s, tier]) => `${t}s:${s}/T${tier}`).join(' ');
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      expect ${expect}\n      final ${r.finalScale}/T${r.finalTier}, ${r.changes.length} changes, fps last minute ${r.fpsLastMinute.toFixed(1)}, degraded ${(r.degradedMs / 1000).toFixed(1)} s: ${ch}${r.changes.length > 14 ? ' ...' : ''}`);
}
const lastChange = (r: Result): number => (r.changes.length ? r.changes[r.changes.length - 1][0] : 0);
const restored = (r: Result): boolean => r.finalScale === 1 && r.finalTier === 0;

// --- the cap guarantee: a machine that is merely frame-capped ends where it started, after one short trial
for (const tiers of [3, 1]) {
  let r = run(33.333, () => 4, { tiers });
  check(`30 Hz cap, fast machine, ${tiers} tier(s)`, r, restored(r) && lastChange(r) < 7 && r.degradedMs < 6000, 'back at 1.00/T0 within 7 s, nothing afterwards');
  r = run(33.333, () => 4, { tiers, quantise: false, jitter: 0.03 });
  check(`30 Hz cap, unquantised intervals, ${tiers} tier(s)`, r, restored(r) && lastChange(r) < 7, 'back at 1.00/T0 within 7 s');
  r = run(16.667, () => 28, { tiers });
  check(`CPU-bound 28 ms whatever the quality (60 Hz), ${tiers} tier(s)`, r, restored(r) && lastChange(r) < 7, 'back at 1.00/T0 within 7 s');
}
{
  const r = run(16.667, () => 4, { maxScale: 1.48 });
  check('fast 60 Hz retina', r, r.finalScale === 1.48 && r.finalTier === 0 && r.changes.length === 3, 'three probes up to 1.48/T0');
  const c = run(33.333, () => 4, { maxScale: 1.48 });
  check('30 Hz cap, retina', c, restored(c) && lastChange(c) < 7, 'back at 1.00/T0 within 7 s');
  const late = run(16.667, (s, tier, t) => (t > 120000 ? Math.max(30, gpu(20)(s, tier, t)) : gpu(20)(s, tier, t)));
  check('30 Hz cap arriving after 2 min on a machine sitting at 0.72/T0', late, late.finalScale === 0.72 && late.finalTier === 0 && lastChange(late) < 127, 'restored to 0.72/T0 within 7 s of the cap');
  const cant = run(16.667, gpu(28, 0.1));
  check('60 Hz, 30 / 26 / 22 ms per tier, fill 10 %: no setting reaches 60 fps', cant, restored(cant) && lastChange(cant) < 7, 'back at 1.00/T0 (nothing on offer helps)');
  const step = run(16.667, gpu(32, 0.1));
  check('60 Hz, 34 / 29.5 / 25 ms per tier, fill 10 %: one resolution step turns 20 fps into 30, nothing reaches 60', step, step.finalTier === 0 && step.finalScale >= 0.72 && step.fpsLastMinute > 29.5 && lastChange(step) < 9, 'richest tier, 30 fps, settled within 9 s');
}
// --- G1: load that resolution does not touch
{
  const draw = run(16.667, (s, tier) => [19, 17.5, 14.5][tier]);
  check('G1 draw-call bound 19 / 17.5 / 14.5 ms per tier at any scale (60 Hz)', draw, draw.finalTier === 2 && draw.finalScale === 1 && draw.fpsLastMinute > 57, 'minimal tier at full resolution, 60 fps');
  const mixed = run(6.944, gpu(21.5, 0.1), { quantise: false });
  check('G1 fill 10 %: 23.5 / 20.5 / 17.5 ms per tier at scale 1 (unquantised)', mixed, mixed.finalTier >= 1 && mixed.fpsLastMinute > 47.6, 'a cheaper tier, frames under the 21 ms line');
  const mixed60 = run(16.667, gpu(21.5, 0.1));
  check('G1 the same machine behind 60 Hz vsync (16.4 ms at the floor, 16.6 ms one step up: on the edge of a refresh)', mixed60, mixed60.finalTier === 2 && mixed60.fpsLastMinute > 48, 'minimal tier, well above the 30 fps it was left at');
  const fill = run(16.667, gpu(30));
  check('fill-bound 32 ms at 1.00/T0 (60 Hz), vsync hides three steps', fill, fill.fpsLastMinute > 55, '60 fps at a cheaper setting instead of 30 fps at full quality');
  const mid = run(16.667, (s, tier) => [19, 15.5, 13][tier]);
  check('draw-call bound 19 / 15.5 / 13 ms: the middle tier holds', mid, mid.finalTier === 1 && mid.finalScale === 1 && mid.fpsLastMinute > 57, 'reduced tier at full resolution, 60 fps');
}
// --- G2: after a heavy spell the climb back runs at the base pace from the first probe that holds
{
  const r = run(16.667, (s, tier, t) => gpu(t > 180000 && t < 360000 ? 24 : 10)(s, tier, t));
  const after = r.changes.filter(([t]) => t > 360);
  const span = after.length ? after[after.length - 1][0] - after[0][0] : 999;
  check('G2 thermal: 12 ms, then 26 ms for 3 min, then 12 ms (60 Hz)', r, restored(r) && after.length === 3 && span < 9, 'three probes back to 1.00/T0, 4 s apart');
  console.log(`      climb after the load is gone: ${after.map(([t, s, tier]) => `${t}s:${s}/T${tier}`).join(' ')}`);
  const heavy = run(16.667, (s, tier, t) => gpu(t > 60000 && t < 210000 ? 78 : 10)(s, tier, t), { minutes: 12 });
  const back = heavy.changes.filter(([t]) => t > 210);
  check('heavy spell that reaches the tiers, then fast again', heavy, restored(heavy), 'back at 1.00/T0');
  console.log(`      climb: ${back.map(([t, s, tier]) => `${t}s:${s}/T${tier}`).join(' ')}`);
}
// --- no oscillation on a machine that holds a setting
{
  const r = run(16.667, gpu(15.2));
  const late = r.changes.filter(([t]) => t > 60).length;
  check('borderline 17.2 ms at 1.00/T0 (60 Hz)', r, r.finalScale === 0.85 && late <= 8, 'sits at 0.85/T0, probes backing off');
}
console.log(failed === 0 ? '\nALL PASS' : `\n${failed} FAILED`);
