import { FrameGovernor } from '/home/user/shredder/.claude/worktrees/wf_bbcc8647-64a-01/src/engine/FrameGovernor.ts';
const TIER_COST = [1, 0.78, 0.6];
const vsync = (ms: number, hz = 60): number => Math.ceil(ms / (1000 / hz) - 1e-6) * (1000 / hz);
type Cost = (scale: number, tier: number, t: number) => number;
const run = (name: string, cost: Cost, sec = 90, tiers = 3): void => {
  const g = new FrameGovernor(0.55, 1.48, 1, tiers);
  let t = 0;
  const log: string[] = [];
  let changes = 0;
  while (t < sec * 1000) {
    t += cost(g.scale, g.tier, t);
    if (g.sample(t)) {
      changes++;
      if (log.length < 26) log.push(`${(t / 1000).toFixed(1)}s:${g.scale.toFixed(2)}/T${g.tier}`);
    }
  }
  console.log(`${name.padEnd(28)} final ${g.scale.toFixed(2)}/T${g.tier} changes ${changes}  ${log.join(' ')}`);
};
// gpu(ms at scale 1, tier 0) + cpu(ms), under 60 Hz vsync
const gpu = (gpuMs: number, cpuMs = 2): Cost => (s, tier) => vsync(gpuMs * TIER_COST[tier] * s * s + cpuMs);
run('fast 60Hz', gpu(8));
run('30fps cap (fast gpu)', () => 33.3);
run('30fps cap, 120s', () => 33.3, 120);
run('cpu-bound 60ms', () => 60);
run('gpu 22ms (res fixes it)', gpu(22));
run('gpu 40ms (needs res)', gpu(40));
run('gpu 60ms (needs tier)', gpu(60), 240);
run('gpu 90ms (needs minimal)', gpu(90), 240);
run('gpu 200ms (hopeless)', gpu(200), 120);
run('hitch 5-8s then fast', (s, tier, t) => (t > 5000 && t < 8000 ? vsync(45 * TIER_COST[tier] * s * s) : 16.7), 120);
run('long hitch 5-20s then fast', (s, tier, t) => (t > 5000 && t < 20000 ? vsync(140 * TIER_COST[tier] * s * s) : 16.7), 200);
run('50Hz display fast', () => 20);
run('single tier gpu 60ms', gpu(60), 90, 1);
run('no-vsync gpu 30ms', (s, tier) => 30 * TIER_COST[tier] * s * s + 2, 120);
