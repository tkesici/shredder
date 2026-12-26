// node seq.cjs <port>:<scenario>[:arg] ...  — several short scenarios inside one browser slot, one after another.
const { spawnSync } = require('child_process');
for (const spec of process.argv.slice(2)) {
  const a = spec.split(':');
  console.log('=== ' + spec);
  const r = spawnSync('node', [__dirname + '/sc.cjs', ...a], { encoding: 'utf8', timeout: 200000, maxBuffer: 1 << 26 });
  console.log(r.stdout || ''); if (r.stderr) console.log(r.stderr.slice(0, 2000));
}
