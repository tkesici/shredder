// 28-row table head vs trunk from sumG OUT files. usage: node table.cjs head.sum.json trunk.sum.json [label]
const fs = require('fs'); const h = JSON.parse(fs.readFileSync(process.argv[2])), t = JSON.parse(fs.readFileSync(process.argv[3]));
const keys = Object.keys(t).sort(); const f = (o) => `${o.below}(${o.belowMax}) | ${o.mesh}(${o.meshMax}) | ${o.palm} | ${o.drag} | ${o.riseMax} | ${o.step}`;
console.log('pair | HEAD below>1mm(max) | mesh(max) | palm | drag | riseMax | step || TRUNK same | flags');
for (const k of keys) { const a = h[k], b = t[k]; if (!a) { console.log(k, 'missing'); continue; } const fl = [];
  if (a.below > b.below) fl.push('below+' + (a.below - b.below)); if (a.belowMax > b.belowMax + 0.05) fl.push('belowMax+'); if (a.mesh > b.mesh) fl.push('MESH+'); if (a.meshMax > b.meshMax + 0.05) fl.push('meshMax+'); if (a.palm > b.palm) fl.push('palm+'); if (a.drag > b.drag * 1.15 + 2) fl.push('drag+'); if (a.step > b.step + 3) fl.push('step+');
  console.log(`${k.padEnd(16)} | ${f(a)} || ${f(b)} | ${fl.join(' ')}`); }
