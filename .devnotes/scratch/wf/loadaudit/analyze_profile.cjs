// node analyze_profile.cjs <run.json> <x.cpuprofile> [minMs=15] [fromMs toMs]
// Splits a CDP CPU profile into the boot phases recorded by probe.js and prints, per phase, where the main thread went:
// idle / native "(program)" / GC / JS, an app-only call tree (frames under /src/, library frames folded into their caller)
// and the top self-time functions.
const fs = require('fs');
const run = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const prof = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const minMs = +(process.argv[4] || 15);
const fromMs = process.argv[5] !== undefined ? +process.argv[5] : -Infinity;
const toMs = process.argv[6] !== undefined ? +process.argv[6] : Infinity;
const nav = run.navStartSec * 1e6;
const byId = new Map(prof.nodes.map((n) => [n.id, n]));
const parent = new Map();
for (const n of prof.nodes) for (const c of n.children || []) parent.set(c, n.id);
const short = (u) => u.split('/').slice(-1)[0].split('?')[0];
const isApp = (n) => /\/src\//.test(n.callFrame.url);
const label = (n) => `${n.callFrame.functionName || '(anon)'} ${short(n.callFrame.url)}:${n.callFrame.lineNumber + 1}`;
const stackOf = (id) => { const s = []; for (let c = id; c !== undefined; c = parent.get(c)) s.push(byId.get(c)); return s.reverse(); };
const stackCache = new Map();
const getStack = (id) => { let s = stackCache.get(id); if (!s) { s = stackOf(id); stackCache.set(id, s); } return s; };

// phase boundaries (performance.now ms): collapse the per-download status lines into one phase
const bounds = [];
for (const [t, , status] of run.phases) {
  const name = /^Downloading/.test(status) ? 'Downloading' : status.replace(/\.\.\.$/, '');
  if (!bounds.length || bounds[bounds.length - 1].name !== name) bounds.push({ name, t });
}
const launch = (run.marks.find((m) => m[1] === 'launch') || [Infinity])[0];
const settled = (run.marks.find((m) => m[1] === 'buttons-enabled') || [Infinity])[0];
bounds.unshift({ name: '(before first status)', t: -1e9 });
bounds.push({ name: '(launch -> buttons enabled)', t: launch });
bounds.push({ name: '(after buttons enabled)', t: settled });
const phaseOf = (ms) => { let p = bounds[0]; for (const b of bounds) if (b.t <= ms) p = b; return p; };

const P = new Map(); // phase name -> stats
const stat = (name) => { let s = P.get(name); if (!s) { s = { name, total: 0, idle: 0, program: 0, gc: 0, js: 0, tree: { name: 'root', ms: 0, kids: new Map() }, self: new Map(), firstMs: Infinity, lastMs: -Infinity }; P.set(name, s); } return s; };
let t = prof.startTime;
for (let i = 0; i < prof.samples.length; i++) {
  const dt = prof.timeDeltas[i] || 0; t += dt;
  const ms = (t - nav) / 1000;
  if (ms < fromMs || ms > toMs) continue;
  const node = byId.get(prof.samples[i]);
  for (const s of [stat(phaseOf(ms).name), stat('ALL')]) {
    s.total += dt; s.firstMs = Math.min(s.firstMs, ms); s.lastMs = Math.max(s.lastMs, ms);
    const fn = node.callFrame.functionName;
    if (fn === '(idle)') { s.idle += dt; continue; }
    if (fn === '(program)') { s.program += dt; continue; }
    if (fn === '(garbage collector)') { s.gc += dt; continue; }
    s.js += dt;
    const k = label(node); s.self.set(k, (s.self.get(k) || 0) + dt);
    let cur = s.tree; cur.ms += dt;
    for (const f of getStack(node.id)) { if (!isApp(f)) continue; const key = label(f); let kid = cur.kids.get(key); if (!kid) { kid = { name: key, ms: 0, kids: new Map() }; cur.kids.set(key, kid); } kid.ms += dt; cur = kid; }
  }
}
const ms = (us) => (us / 1000).toFixed(0).padStart(7);
const printTree = (n, depth) => { const kids = [...n.kids.values()].sort((a, b) => b.ms - a.ms); for (const k of kids) { if (k.ms / 1000 < minMs) continue; console.log(`${ms(k.ms)} ${'  '.repeat(depth)}${k.name}`); printTree(k, depth + 1); } };
console.log(`profile ${((prof.endTime - prof.startTime) / 1e6).toFixed(2)} s, starts ${((prof.startTime - nav) / 1000).toFixed(0)} ms after navigationStart, ${prof.samples.length} samples`);
console.log('phase'.padEnd(34), 'from'.padStart(7), 'to'.padStart(7), 'wall'.padStart(7), 'idle'.padStart(7), 'native'.padStart(7), 'gc'.padStart(7), 'js'.padStart(7));
for (const s of P.values()) console.log(s.name.padEnd(34), s.firstMs.toFixed(0).padStart(7), s.lastMs.toFixed(0).padStart(7), ms(s.total), ms(s.idle), ms(s.program), ms(s.gc), ms(s.js));
for (const s of P.values()) {
  if (s.js / 1000 < minMs) continue;
  console.log(`\n=== ${s.name}: JS ${ms(s.js).trim()} ms — app call tree (inclusive ms, library frames folded into the app caller)`);
  printTree(s.tree, 0);
  console.log(`--- top self time`);
  for (const [k, v] of [...s.self.entries()].sort((a, b) => b[1] - a[1]).slice(0, s.name === 'ALL' ? 40 : 12)) if (v / 1000 >= Math.min(minMs, 8)) console.log(`${ms(v)} ${k}`);
}
