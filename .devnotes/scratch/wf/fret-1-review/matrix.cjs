// Per (ctx, char, guitar): number of the 20 chords with a serious, player-visible defect, by kind.
const fs = require('fs'); let rows = []; for (const f of process.argv.slice(2)) rows = rows.concat(JSON.parse(fs.readFileSync(f)));
const kinds = {
  armShort: (r) => r.wristErr > 0.002,                                                   // hand not where its fingers were solved for
  miss: (r) => r.fingers.some((f) => f.strings.some((s) => !(s.gap <= 0.001))),          // a fretting finger does not touch its string
  wrongStr: (r) => r.fingers.some((f) => !f.barre && Math.abs(f.across) > 0.004),        // pad centre >4 mm from its string
  sunk: (r) => r.fingers.some((f) => f.strings.some((s) => s.gap < -0.002)),             // string >2 mm inside the finger
  inGuitar: (r) => Math.max(r.penS.finger, r.penS.palm, r.penS.thumb) > 0.0025,          // skin >2.5 mm inside the real guitar mesh
  openHit: (r) => r.open.some((o) => o.clear != null && o.clear < -0.0003),              // a ringing open string is in a finger
  idleLow: (r) => r.idle.some((f) => f.over > 0 && f.clear < 0.001),                     // an idle finger is on/through the strings
  thumbOff: (r) => r.thumb.gap > 0.003,                                                  // thumb floats >3 mm off the neck
  overlap: (r) => (r.overlap || []).some((o) => o.depth > 0.004),                        // digits >4 mm inside each other
  fellBack: (r) => r.fellBack,
};
const groups = new Map();
for (const r of rows) { const k = `${r.ctx.padEnd(4)} ${r.char.padEnd(5)} ${r.guitar.padEnd(9)}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
console.log('ctx  char  guitar     n  ' + Object.keys(kinds).map((k) => k.padStart(8)).join(' ') + '   anyBad(excl. overlap, fellBack)');
const tot = {};
for (const [k, rs] of groups) {
  const counts = Object.entries(kinds).map(([name, fn]) => rs.filter(fn).length);
  const badRows = rs.filter((r) => Object.entries(kinds).some(([name, fn]) => name !== 'overlap' && name !== 'fellBack' && fn(r)));
  console.log(`${k} ${String(rs.length).padStart(2)}  ${counts.map((c) => String(c).padStart(8)).join(' ')}   ${String(badRows.length).padStart(2)}  ${badRows.map((r) => r.chord).join(',')}`);
  const ctx = k.slice(0, 4); tot[ctx] = tot[ctx] || { n: 0, bad: 0, c: counts.map(() => 0) }; tot[ctx].n += rs.length; tot[ctx].bad += badRows.length; counts.forEach((c, i) => (tot[ctx].c[i] += c));
}
for (const [ctx, t] of Object.entries(tot)) console.log(`TOTAL ${ctx} n=${t.n}: ${Object.keys(kinds).map((k, i) => `${k} ${t.c[i]}`).join(', ')}; anyBad ${t.bad}`);
