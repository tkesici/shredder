// Independent check of src/theory/fingering.ts (bundled with esbuild): curated table vs the brief, general rule on shapes outside it.
const F = require('./fingering.cjs'); const C = require('./chords.cjs');
const SN = ['e', 'B', 'G', 'D', 'A', 'E']; // string 1..6
const show = (f) => f.placements.length === 0 ? (f === F.OPEN_FINGERING ? 'OPEN' : 'empty') : f.placements.map((p) => `${p.finger}:${SN[p.string - 1]}/${p.fret}${p.barreToString !== p.string ? '..' + SN[p.barreToString - 1] : ''}`).join(' ');
// 1. the brief's table, written independently: finger -> [stringName, fret] (barre: [from,to,fret])
const BRIEF = {
  E: '1:G/1 2:A/2 3:D/2', Em: '2:A/2 3:D/2', A: '1:D/2 2:G/2 3:B/2', Am: '1:B/1 2:D/2 3:G/2', D: '1:G/2 2:e/2 3:B/3', Dm: '1:e/1 2:G/2 3:B/3',
  G: '1:A/2 2:E/3 3:e/3', C: '1:B/1 2:D/2 3:A/3', F: '1:E/1..e 2:G/2 3:A/3 4:D/3', B7: '1:D/1 2:A/2 3:G/2 4:e/2',
  E5: '1:A/2 2:D/2', A5: '1:D/2 2:G/2', F5: '1:E/1 3:A/3 4:D/3', 'F#5': '1:E/2 3:A/4 4:D/4', G5: '1:E/3 3:A/5 4:D/5', B5: '1:A/2 3:D/4 4:G/4', C5: '1:A/3 3:D/5 4:G/5', D5: '1:A/5 3:D/7 4:G/7',
  'E5 (High)': '1:A/7 3:D/9 4:G/9', 'G5 (High)': '1:A/10 3:D/12 4:G/12' };
let bad = 0;
for (const bank of Object.values(C.CHORD_BANKS)) for (const c of bank) {
  const f = F.fingeringFor(c.frets); const got = show(f); const ok = got === BRIEF[c.name];
  // consistency with the shape itself: every placement's fret equals the shape's fret on that string, every fretted string is covered
  let cons = true; const covered = new Array(6).fill(false);
  for (const p of f.placements) { for (let s = p.barreToString; s <= p.string; s++) { if (c.frets[s - 1] === p.fret) covered[s - 1] = true; else if (c.frets[s - 1] >= 0 && c.frets[s - 1] < p.fret) cons = false; } }
  for (let s = 0; s < 6; s++) if (c.frets[s] > 0 && !covered[s]) cons = false;
  let open = 0; for (let s = 0; s < 6; s++) if (c.frets[s] === 0) open |= 1 << s;
  if (!ok || !cons || open !== f.openStrings) { bad++; console.log('MISMATCH', c.name, JSON.stringify(c.frets), 'got', got, 'brief', BRIEF[c.name], 'consistent', cons, 'open', f.openStrings, open); }
  if (F.fingeringFor([...c.frets]) !== f) { bad++; console.log('NOT MEMOISED', c.name); }
}
console.log('curated table vs brief: mismatches', bad, 'of 20');
// 2. general rule on shapes outside the table
function check(frets) {
  const f = F.fingeringFor(frets); const issues = [];
  const used = new Set(); for (const p of f.placements) { if (used.has(p.finger)) issues.push('finger used twice'); used.add(p.finger); if (p.barreToString > p.string) issues.push('barre direction'); }
  for (let i = 1; i < f.placements.length; i++) if (f.placements[i].finger <= f.placements[i - 1].finger) issues.push('not ordered by finger');
  const covered = new Array(6).fill(false);
  for (const p of f.placements) for (let s = p.barreToString; s <= p.string; s++) {
    const fr = frets[s - 1];
    if (fr === p.fret) covered[s - 1] = true;
    else if (fr === 0) issues.push(`finger ${p.finger} lies on OPEN string ${SN[s - 1]}`);
    else if (fr > 0 && fr < p.fret) issues.push(`finger ${p.finger} at fret ${p.fret} stops ${SN[s - 1]} above its note (${fr})`);
  }
  // a finger also lies over every string on the treble side of its tip string when it is a barre (it comes from the treble edge)
  for (const p of f.placements) if (p.barreToString !== p.string) for (let s = 1; s < p.barreToString; s++) if (frets[s - 1] === 0) issues.push(`barre ${p.finger} (to ${SN[p.barreToString - 1]}) passes over OPEN ${SN[s - 1]}`);
  for (let s = 0; s < 6; s++) if (frets[s] > 0 && !covered[s]) issues.push(`string ${SN[s]} fret ${frets[s]} NOT fretted`);
  // order: higher frets must not take lower fingers; same fret: bass side lower finger
  for (const a of f.placements) for (const b of f.placements) { if (a.finger < b.finger && a.fret > b.fret) issues.push(`finger ${a.finger} at fret ${a.fret} above finger ${b.finger} at ${b.fret}`); }
  let span = 0; { const fr = f.placements.map((p) => p.fret); if (fr.length) span = Math.max(...fr) - Math.min(...fr); }
  for (const p of f.placements) { const idx = Math.min(...f.placements.map((q) => q.fret - (q.finger - 1))); if (p.fret - (p.finger - 1) - idx > 1) issues.push(`finger ${p.finger} stretches ${p.fret - (p.finger - 1) - idx} frets beyond one-per-fret`); }
  return { f, issues, span };
}
const NAMED = {
  'all open': [0, 0, 0, 0, 0, 0], 'all muted': [-1, -1, -1, -1, -1, -1], 'one note e/5': [5, -1, -1, -1, -1, -1], 'one note E/12': [-1, -1, -1, -1, -1, 12],
  'Bm (A-shape barre 2)': [2, 3, 4, 4, 2, -1], 'B (A-shape barre 2)': [2, 4, 4, 4, 2, -1], 'F#m (E-shape barre 2)': [2, 2, 2, 4, 4, 2], 'Bb (A-shape barre 1)': [1, 3, 3, 3, 1, -1],
  'C#m barre 4': [4, 5, 6, 6, 4, -1], 'A barre 5 (E shape)': [5, 5, 6, 7, 7, 5], 'D barre 10 (E shape)': [10, 10, 11, 12, 12, 10], 'E barre 12': [12, 12, 13, 14, 14, 12], 'barre 17': [17, 17, 18, 19, 19, 17],
  'G7': [1, 0, 0, 0, 2, 3], 'Cadd9': [3, 3, 0, 2, 3, -1], 'Dsus4': [3, 3, 2, 0, -1, -1], 'Asus2': [0, 0, 2, 2, 0, -1], 'E7': [0, 0, 1, 0, 2, 0], 'A7': [0, 2, 0, 2, 0, -1], 'D7': [2, 1, 2, 0, -1, -1],
  'Am7': [0, 1, 0, 2, 0, -1], 'Em7': [0, 3, 0, 2, 2, 0], 'Fmaj7': [0, 1, 2, 3, -1, -1], 'small F': [1, 1, 2, 3, -1, -1], 'G (4 finger)': [3, 3, 0, 0, 2, 3], 'C7': [0, 1, 3, 2, 3, -1], 'Dm7': [1, 1, 2, 0, -1, -1],
  'A (as general rule, like A but fret 3)': [0, 3, 3, 3, 0, -1], 'x02030': [0, 3, 0, 2, 0, -1], 'x0221x mini': [-1, 1, 2, 2, 0, -1], 'wide 1-5': [5, -1, -1, -1, -1, 1], 'wide 1-7': [7, -1, -1, 1, -1, -1], '5 frets': [1, 2, 3, 4, 5, -1], '6 notes 6 frets': [1, 2, 3, 4, 5, 6],
  'six different in 4 frets': [1, 2, 2, 3, 4, 4], 'fret 24': [24, -1, -1, -1, -1, -1], 'open under would-be barre': [2, 0, 2, 0, 2, -1], 'two at lowest + 3 above': [3, 4, 5, 3, 6, -1], 'Hendrix E7#9': [-1, 8, 7, 6, 7, -1], 'power on D': [-1, 7, 7, 5, -1, -1], 'octave': [-1, -1, 5, -1, 3, -1],
};
console.log('\n--- named shapes outside the table');
for (const [name, frets] of Object.entries(NAMED)) { const r = check(frets); console.log(name.padEnd(42), JSON.stringify(frets).padEnd(22), show(r.f).padEnd(40), r.issues.length ? '  <-- ' + [...new Set(r.issues)].join('; ') : ''); }
// 3. exhaustive: every shape with frets in -1..5 (7^6 = 117649) + a sample of high ones: structural invariants and crashes
let n = 0, withIssue = new Map(), crashes = 0, same = 0; const ex = {};
const t0 = Date.now();
for (let k = 0; k < 7 ** 6; k++) {
  const frets = []; let q = k; for (let s = 0; s < 6; s++) { frets.push((q % 7) - 1); q = Math.floor(q / 7); }
  try { const r = check(frets); n++; for (const i of new Set(r.issues.map((x) => x.replace(/\d+/g, '#').replace(/\b[eBGDAE]\b/g, 'S')))) { withIssue.set(i, (withIssue.get(i) || 0) + 1); if (!ex[i]) ex[i] = JSON.stringify(frets) + ' -> ' + show(r.f); } if (F.fingeringFor(frets) === r.f) same++; } catch (e) { crashes++; if (crashes < 4) console.log('CRASH', JSON.stringify(frets), e.message); }
}
console.log(`\n--- exhaustive -1..5: ${n} shapes in ${Date.now() - t0} ms, crashes ${crashes}, memo identity ${same}/${n}`);
for (const [i, c] of [...withIssue.entries()].sort((a, b) => b[1] - a[1])) console.log(String(c).padStart(7), i, '   e.g.', ex[i]);
// 4. bass mapping
console.log('\n--- bass');
for (const bank of Object.values(C.CHORD_BANKS)) for (const c of bank) { const f = F.bassFingeringFor(c.frets); console.log(c.name.padEnd(10), JSON.stringify(c.frets).padEnd(22), show(f).padEnd(30), 'open mask', f.openStrings.toString(2).padStart(6, '0'), 'simpler:', f.simpler ? show(f.simpler) : 'null'); }
for (const [name, frets] of Object.entries(NAMED)) { let f; try { f = F.bassFingeringFor(frets); } catch (e) { console.log(name, 'CRASH', e.message); continue; } const bad = f.placements.some((p) => p.string < 3 || p.barreToString < 3); console.log(name.padEnd(42), JSON.stringify(frets).padEnd(22), show(f).padEnd(30), 'simpler:', f.simpler ? show(f.simpler) : 'null', bad ? ' <-- placement off the bass strings' : ''); }
console.log('\n--- bass notes (midi 28..52)');
const NN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const TUNE = { 6: 28, 5: 33 }; let bn = 0;
for (let m = 24; m <= 60; m++) { const f = F.bassNoteFingering(m); const p = f.placements[0]; const sounded = (TUNE[p.string] + p.fret) % 12; if (sounded !== m % 12 || p.fret < 1 || p.fret > 7 || f.placements.length !== 1) { bn++; console.log('BAD bass note', m, show(f)); } }
console.log('bass notes wrong:', bn, ' e.g. E:', show(F.bassNoteFingering(28)), 'A:', show(F.bassNoteFingering(33)), 'D:', show(F.bassNoteFingering(38)), 'G:', show(F.bassNoteFingering(43)), 'negative midi -3:', show(F.bassNoteFingering(-3)));
// 5. key collisions
const seen = new Map(); let coll = 0; for (const a of [[25, -1, -1, -1, -1, -1], [-1, 0, -1, -1, -1, -1], [24, -1, -1, -1, -1, -1], [30, 0, 0, 0, 0, 0], [4, 1, 0, 0, 0, 0]]) { const f = F.fingeringFor(a); console.log('key test', JSON.stringify(a), show(f)); }
