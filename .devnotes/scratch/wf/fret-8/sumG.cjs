// Chord-change summary per char/guitar. usage: node sumG.cjs [-v] file.json...
const fs = require('fs'); const verbose = process.argv[2] === '-v'; const files = process.argv.slice(verbose ? 3 : 2);
const groups = new Map(); for (const f of files) for (const r of JSON.parse(fs.readFileSync(f))) { const k = `${r.char}/${r.guitar}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
const out = {};
for (const [k, j] of groups) { const mv = []; for (const r of j) for (const x of r.fingers) if (x.moving && x.lift != null) mv.push(x);
  const thr = mv.filter((x) => x.through > 0.001); const mesh = j.filter((r) => r.pen.finger > 0.001 && r.pen.finger - r.penEnds.finger > 0.0005); const palm = j.filter((r) => r.pen.palm > 0.001 && r.pen.palm - r.penEnds.palm > 0.0005);
  const o = { n: j.length, below: thr.length, belowMax: +(Math.max(0, ...thr.map((x) => x.through)) * 1000).toFixed(1), mesh: mesh.length, meshMax: +(Math.max(0, ...mesh.map((r) => r.pen.finger)) * 1000).toFixed(1), palm: palm.length, drag: mv.filter((x) => x.lift < 0.002 && x.travel > 0.008).length, rise20: mv.filter((x) => x.lift > 0.02).length, riseMax: +(Math.max(...mv.map((x) => x.lift)) * 1000).toFixed(1), step: Math.max(...j.map((r) => r.maxAngleStepDeg)) };
  out[k] = o; console.log(k.padEnd(18), `n ${o.n} below>1 ${String(o.below).padStart(3)} (max ${o.belowMax}) | mesh ${String(o.mesh).padStart(3)} (max ${o.meshMax}) | palm ${o.palm} | drag ${String(o.drag).padStart(3)} | rise>20 ${o.rise20} max ${o.riseMax} | step ${o.step}`);
  if (verbose) for (const r of mesh) console.log('     mesh', r.from + '>' + r.to, (r.pen.finger * 1000).toFixed(1), 'det', r.detours.join(','));
}
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out));
