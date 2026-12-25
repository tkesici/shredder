// usage: node unmet.cjs file.json... : the solver's own unmet figure per pose, with the visible defects of that pose
const fs = require('fs'); let rows = []; for (const f of process.argv.slice(2)) rows = rows.concat(JSON.parse(fs.readFileSync(f)));
const mm = (v) => (v * 1000).toFixed(1);
const list = rows.filter((r) => r.unmet != null).sort((a, b) => b.unmet - a.unmet);
console.log('poses with unmet recorded:', list.length, ' idle fallbacks:', rows.filter((r) => r.idleFallback).map((r) => `${r.ctx}/${r.char}/${r.guitar}/${r.chord}`).join(' '));
const hist = [0, 25, 50, 100, 200, 300, 500, 1000, 3000, 1e9]; const h = hist.map(() => 0); for (const r of list) { let i = 0; while (r.unmet > hist[i]) i++; h[i]++; } console.log('unmet histogram (<=):', hist.map((b, i) => `${b}:${h[i]}`).join('  '));
for (const r of list.slice(0, +(process.env.TOP || 40))) {
  const gap = r.fingers.length ? Math.max(...r.fingers.map((x) => x.gap)) : 0; const across = Math.max(0, ...r.fingers.filter((x) => !x.barre).map((x) => Math.abs(x.across)));
  const ov = Math.max(0, ...(r.overlap || []).map((o) => o.depth));
  console.log(`${String(r.unmet).padStart(8)} ${r.idleFallback ? 'IDLE' : r.fellBack ? 'SIMP' : '    '} ${(r.ctx + '/' + r.char + '/' + r.guitar + '/' + r.chord).padEnd(34)} gap ${mm(gap)} across ${mm(across)} pen f/t/p ${mm(r.penS.finger)}/${mm(r.penS.thumb)}/${mm(r.penS.palm)} overlap ${mm(ov)} flex ${Math.round(r.wristFlex)} dev ${Math.round(r.wristDev)} reach ${r.reachShare.toFixed(2)}`);
}
