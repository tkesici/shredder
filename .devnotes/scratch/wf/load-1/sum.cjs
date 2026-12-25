// sum.cjs run.json... — one line per run: reveal, programs, textures, long tasks, load
for (const f of process.argv.slice(2)) {
  const x = require(f.startsWith('/') ? f : process.cwd() + '/' + f); const a = x.atLaunch || {};
  const m = Object.fromEntries((x.marks || []).map((k) => [k[1], k[0]]));
  console.log(f.split('/').pop().padEnd(22), 'reveal', m.launch, 'painted', m['launch-painted'], 'prog', a.programs, 'tex', a.textures, ((a.texAllocBytes || 0) / 1048576).toFixed(0) + 'MiB', 'long n/sum/max/>250', a.longTasks, a.longSum, a.longMax, a.longOver250, 'req', a.requests, 'load', x.loadAvgStart[0].toFixed(1), x.loadAvgEnd ? x.loadAvgEnd[0].toFixed(1) : '-', 'skipped', JSON.stringify(x.skipped), 'err', (x.errors || []).length);
}
