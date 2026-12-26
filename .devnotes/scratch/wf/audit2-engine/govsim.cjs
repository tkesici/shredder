const { FrameGovernor } = require('./gov.cjs');
const TIERS = ['full', 'reduced', 'minimal'];
function run(name, costFn, { seconds = 600, vsync = 1000 / 60, maxScale = 1, cap = 0, noise = 0, log = false } = {}) {
  const g = new FrameGovernor(0.55, maxScale, 1, 3, 0);
  let t = 0, changes = 0, tierChanges = 0, lastTier = 0; const timeAt = {}; const hist = [];
  let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  while (t < seconds * 1000) {
    const cost = costFn(g.scale, g.tier, t) * (1 + noise * (rnd() - 0.5));
    let interval = Math.max(vsync, Math.ceil(cost / vsync - 1e-9) * vsync);
    if (cap) interval = Math.max(interval, cap);
    t += interval;
    const key = `${TIERS[g.tier]}@${g.scale.toFixed(2)}`;
    timeAt[key] = (timeAt[key] || 0) + interval;
    if (g.sample(t)) { changes++; if (g.tier !== lastTier) { tierChanges++; lastTier = g.tier; } if (hist.length < 40) hist.push(`${(t/1000).toFixed(1)}s ${TIERS[g.tier]}@${g.scale.toFixed(2)}`); }
  }
  const share = Object.entries(timeAt).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${(100 * v / t).toFixed(1)}%`);
  console.log(`\n== ${name}: ${changes} changes (${tierChanges} tier) in ${seconds}s; time share: ${share.join(', ')}`);
  if (log) console.log('  ' + hist.join('\n  '));
}
// 1. frame-capped at 30 Hz, GPU idle
run('30Hz cap, cheap', () => 5, { cap: 1000 / 30, log: true });
// 2. GPU-bound at 60 Hz vsync: cost grows with pixels, tiers shave effects
const tf = [1, 0.8, 0.55];
run('GPU-bound 24ms@full', (s, tier) => 8 + 16 * s * s * tf[tier], { log: true });
run('GPU-bound 40ms@full', (s, tier) => 10 + 30 * s * s * tf[tier], { log: true });
run('GPU-bound with 10% noise', (s, tier) => 8 + 16 * s * s * tf[tier], { noise: 0.2 });
// 3. CPU-bound (draw calls): resolution does nothing, tiers little
run('CPU-bound 22ms', (s, tier) => 22 - tier * 1, { log: true });
run('CPU-bound 19ms (just over 1 vsync)', (s, tier) => 19, { log: true });
// 4. 120 Hz display, fast GPU, high-DPR device (maxScale 1.48)
run('120Hz fast dpr2', (s, tier) => 4 + 3 * s * s * tf[tier], { vsync: 1000 / 120, maxScale: 1.48, log: true });
// 5. 120 Hz display where frames take 10 ms (misses every other vsync -> 60 fps)
run('120Hz 10ms', (s, tier) => 4 + 6 * s * s * tf[tier], { vsync: 1000 / 120, maxScale: 1.48, log: true });
// 6. 50 Hz display, cheap
run('50Hz cheap', () => 5, { vsync: 20, log: true });
// 7. thermal: slow for first 60 s then fast
run('thermal 60s then ok', (s, tier, t) => (t < 60000 ? 8 + 16 * s * s * tf[tier] : 8), { log: true });
