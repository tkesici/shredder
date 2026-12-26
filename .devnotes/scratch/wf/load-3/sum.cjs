// node sum.cjs  — summary of the timing series (out/a_* = frames held, out/s_* = with spinner)
const fs = require('fs'); const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
for (const pre of ['a', 's']) {
  console.log(pre === 'a' ? '== frames held until the reveal (no spinner)' : '== with the spinner');
  const all = {};
  for (const b of ['cand', 'trunk', 'base']) {
    const rows = [];
    for (const n of [1, 2, 3]) {
      const f = `${__dirname}/out/${pre}_${b}_${n}.json`; if (!fs.existsSync(f)) continue;
      const r = JSON.parse(fs.readFileSync(f)); const P = r.P; const a = P.atReveal;
      const lt = a.long.filter((l) => l[0] < P.reveal); const between = P.long.filter((l) => l[0] >= P.reveal && l[0] < P.stagePainted);
      rows.push({ reveal: Math.round(P.reveal), stage: Math.round(P.stage), painted: Math.round(P.stagePainted), wait: Math.round(P.stagePainted - P.clickAt), programs: a.programs, atStage: P.atStage.programs, glAfter: P.glAfterStage, tex: a.texLive, texMiB: a.texMiB, req: a.res.length, ltN: lt.length, ltSum: lt.reduce((s, l) => s + l[1], 0), ltMax: Math.max(0, ...lt.map((l) => l[1])), over250: lt.filter((l) => l[1] > 250).length, betweenMax: Math.max(0, ...between.map((l) => l[1])), firstPaint: P.firstPaint, load: +r.load0.toFixed(1), err: r.errors.filter((e) => !/GPU stall/.test(e)).length });
    }
    all[b] = rows;
    const col = (k) => rows.map((r) => r[k]).join(' / ');
    console.log(b.padEnd(6), 'reveal', col('reveal'), `(median ${med(rows.map((r) => r.reveal))})`, '| stage painted', col('painted'), `(${med(rows.map((r) => r.painted))})`, '| wait after click', col('wait'));
    console.log('       programs', col('programs'), 'at stage', col('atStage'), 'gl after stage', col('glAfter'), '| tex', col('tex'), '/', col('texMiB'), 'MiB | req', col('req'), '| long before: n', col('ltN'), 'sum', col('ltSum'), 'max', col('ltMax'), 'over250', col('over250'), '| between max', col('betweenMax'), '| firstPaint', col('firstPaint'), '| load', col('load'), '| errors', col('err'));
  }
  if (all.cand.length && all.trunk.length) {
    console.log('cand vs trunk reveal, paired %:', all.cand.map((c, i) => all.trunk[i] ? (100 * (1 - c.reveal / all.trunk[i].reveal)).toFixed(1) : '-').join(' / '), 'by medians', (100 * (1 - med(all.cand.map((r) => r.reveal)) / med(all.trunk.map((r) => r.reveal)))).toFixed(1));
    console.log('cand vs trunk stage painted, paired s:', all.cand.map((c, i) => all.trunk[i] ? ((c.painted - all.trunk[i].painted) / 1000).toFixed(2) : '-').join(' / '));
  }
}
for (const b of ['cand', 'trunk']) { const f = `${__dirname}/out/n10_${b}.json`; if (fs.existsSync(f)) { const r = JSON.parse(fs.readFileSync(f)); const three = r.P.atReveal.res.find((x) => /three-/.test(x[0])); console.log('10 Mbit/s', b, 'reveal', Math.round(r.P.reveal), 'three.js in at', three[4], 'firstPaint', r.P.firstPaint); } }
