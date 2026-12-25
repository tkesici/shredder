// Summary of chord-change measurements. usage: node sumC.cjs file.json...
const fs = require('fs'); let rows = []; for (const f of process.argv.slice(2)) rows = rows.concat(JSON.parse(fs.readFileSync(f)));
const mm = (v) => v == null ? null : +(v * 1000).toFixed(1); const N = ['index', 'middle', 'ring', 'little'];
const groups = new Map(); for (const r of rows) { const k = `${r.char}/${r.guitar}/${r.kind}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
const q = (arr, p) => { const s = [...arr].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
for (const [k, rs] of groups) {
  console.log(`\n=== ${k}: ${rs.length} changes`);
  const secs = rs.map((r) => r.seconds); console.log(`duration (60 fps): min ${Math.min(...secs)} median ${q(secs, 0.5)} max ${Math.max(...secs)} s; changeSeconds ${Math.min(...rs.map((r) => r.changeSeconds)).toFixed(3)}..${Math.max(...rs.map((r) => r.changeSeconds)).toFixed(3)}`);
  console.log(`largest joint step per frame: median ${q(rs.map((r) => r.maxAngleStepDeg), 0.5)} max ${Math.max(...rs.map((r) => r.maxAngleStepDeg))} deg; jump after the last frame: max ${Math.max(...rs.map((r) => r.endJumpDeg))} deg; first-frame fingertip step: max ${Math.max(...rs.map((r) => r.firstStepMm)).toFixed(1)} mm; wrist error during change: max ${mm(Math.max(...rs.map((r) => r.wristErrMax)))} mm`);
  // moving fingers: lift
  const mv = []; for (const r of rs) for (const f of r.fingers) if (f.moving && f.lift != null) mv.push({ r, f });
  const lifts = mv.map((m) => m.f.lift * 1000); console.log(`moving fingers over the board: ${mv.length}; highest point above the strings: p10 ${q(lifts, 0.1).toFixed(1)} median ${q(lifts, 0.5).toFixed(1)} p90 ${q(lifts, 0.9).toFixed(1)} max ${Math.max(...lifts).toFixed(1)} mm`);
  const noLift = mv.filter((m) => m.f.lift < 0.002 && m.f.travel > 0.008); console.log(`  moving >8 mm but never 2 mm above the strings: ${noLift.length}  e.g. ${noLift.slice(0, 5).map((m) => `${m.r.from}>${m.r.to} ${N[m.f.d]} lift ${mm(m.f.lift)} travel ${mm(m.f.travel)}`).join(' | ')}`);
  const hi = mv.filter((m) => m.f.lift > 0.03); console.log(`  rising more than 30 mm above the strings: ${hi.length}  e.g. ${hi.sort((a, b) => b.f.lift - a.f.lift).slice(0, 6).map((m) => `${m.r.from}>${m.r.to} ${N[m.f.d]} ${mm(m.f.lift)}`).join(' | ')}`);
  // through strings
  const thr = []; for (const r of rs) for (const f of r.fingers) if (f.moving && f.through > 0.001) thr.push({ r, f });
  thr.sort((a, b) => b.f.through - a.f.through); console.log(`moving fingers with skin >1 mm below the top of a string mid-change (10%..90%): ${thr.length} fingers in ${new Set(thr.map((t) => t.r.from + '>' + t.r.to)).size} changes; worst ${thr.slice(0, 6).map((t) => `${t.r.from}>${t.r.to} ${N[t.f.d]} ${mm(t.f.through)} mm (course ${t.f.throughC})`).join(' | ')}`);
  const thr2 = thr.filter((t) => t.f.through > 0.0025); console.log(`  of them >2.5 mm (through the string and into the board side): ${thr2.length} fingers in ${new Set(thr2.map((t) => t.r.from + '>' + t.r.to)).size} changes`);
  // penetration in the real mesh beyond the end poses
  for (const g of ['finger', 'thumb', 'palm']) {
    const ex = rs.map((r) => ({ r, d: r.pen[g] - r.penEnds[g], abs: r.pen[g] })).filter((e) => e.abs > 0.001 && e.d > 0.0005).sort((a, b) => b.abs - a.abs);
    const over3 = ex.filter((e) => e.abs > 0.003);
    console.log(`${g} skin vertices inside the guitar mesh mid-change (>1 mm and deeper than both end poses): ${ex.length} changes, >3 mm: ${over3.length}; worst ${ex.slice(0, 5).map((e) => `${e.r.from}>${e.r.to} ${mm(e.abs)}`).join(' | ')}`);
  }
  const drops = {}; for (const r of rs) drops[mm(r.handDrop)] = (drops[mm(r.handDrop)] || 0) + 1; console.log('hand drop used (mm: changes):', JSON.stringify(drops));
  const det = {}; for (const r of rs) for (let d = 0; d < 4; d++) det[r.detours[d]] = (det[r.detours[d]] || 0) + 1; console.log('finger detours used (index: count):', JSON.stringify(det));
  const hit = rs.map((r) => r.hitMs); console.log(`real ms of the frame that starts the change (placement cached): median ${q(hit, 0.5)} p90 ${q(hit, 0.9)} max ${Math.max(...hit)}`);
}
