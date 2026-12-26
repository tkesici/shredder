// Which changes/fingers go below a string top, per file and guitar. usage: node belowdet.cjs guitar file...
const fs = require('fs'); const g = process.argv[2];
for (const f of process.argv.slice(3)) { const j = JSON.parse(fs.readFileSync(f)).filter((r) => r.guitar === g); const byF = [0, 0, 0, 0]; const byTo = {}; const byFrom = {}; let lines = [];
  for (const r of j) for (const x of r.fingers) if (x.moving && x.lift != null && x.through > 0.001) { byF[x.d]++; byTo[r.to] = (byTo[r.to] || 0) + 1; byFrom[r.from] = (byFrom[r.from] || 0) + 1; lines.push(`${r.from}>${r.to} d${x.d} ${(x.through * 1000).toFixed(1)} c${x.throughC} det${r.detours[x.d]}`); }
  console.log(f, 'byFinger', byF.join(','), 'byTo', JSON.stringify(byTo), 'byFrom', JSON.stringify(byFrom)); if (process.env.V) console.log('  ' + lines.join(' | ')); }
