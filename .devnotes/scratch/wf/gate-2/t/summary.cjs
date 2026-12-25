// Acceptance summary over measurement files. usage: node summary.cjs file.json... [--ctx lead|pov] [--worst N]
const fs = require('fs'); const args = process.argv.slice(2); const files = args.filter((a) => a.endsWith('.json'));
const ctxF = args.includes('--ctx') ? args[args.indexOf('--ctx') + 1] : null; const NW = args.includes('--worst') ? +args[args.indexOf('--worst') + 1] : 5;
let rows = []; for (const f of files) rows = rows.concat(JSON.parse(fs.readFileSync(f))); if (ctxF) rows = rows.filter((r) => r.ctx === ctxF);
const N = ['index', 'middle', 'ring', 'little', 'thumb']; const mm = (v) => (v * 1000);
const checks = new Map();
const add = (name, ok, value, who) => { let c = checks.get(name); if (!c) checks.set(name, (c = { pass: 0, fail: 0, items: [] })); if (ok) c.pass++; else c.fail++; c.items.push([value, who, ok]); };
const id = (r) => `${r.char}/${r.guitar}/${r.chord}`;
let fell = [];
for (const r of rows) {
  if (r.fellBack) fell.push(id(r));
  if (r.changeProgress !== 1) add('change finished when measured', false, r.changeProgress, id(r));
  for (const f of r.fingers) {
    const who = `${id(r)} ${N[f.f]}`; const a = r.angles[f.f];
    if (!f.barre) {
      add('pad across string <=2.5mm', Math.abs(f.across) <= 0.0025, Math.abs(mm(f.across)), who);
      add('pad on the right string', f.padCourse === f.course, Math.abs(mm(f.across)), who);
      add('pad centre in the right fret space', f.padFret === f.fret, Math.abs(f.padShare - 0.5), who);
      add('pad patch clear of its wire (>=0mm)', f.padToWire >= 0, -mm(f.padToWire), who);
      add('pad patch clear of the wire behind (>=0mm)', f.padToPrevWire >= 0, -mm(f.padToPrevWire), who);
    } else {
      add('barre: tip past the last string 0..20mm', f.overshoot >= 0 && f.overshoot <= 0.02, mm(f.overshoot), who);
      add('barre: knuckle outside treble edge', f.knuckleOutside > 0, -mm(f.knuckleOutside), who);
      add('barre: finger straight (mid+end<=40deg)', a.middle + a.end <= 40, a.middle + a.end, who);
    }
    for (const s of f.strings) {
      add(f.barre ? 'barre skin on its strings (gap<=1mm)' : 'skin touches string (gap<=1mm)', s.gap <= 0.001, Number.isFinite(s.gap) ? mm(s.gap) : 99, `${who} c${s.course}`);
      add('string not sunk >1.5mm into the finger', !(s.gap < -0.0015), Number.isFinite(s.gap) ? -mm(s.gap) : 0, `${who} c${s.course}`);
      if (Number.isFinite(s.gap)) add('stops the string inside the fret space (0.03..0.97)', s.share > 0.03 && s.share < 0.97, Math.abs(s.share - 0.5), `${who} c${s.course}`);
    }
    add('fretting finger: knuckle -15..90', a.knuckle >= -15.5 && a.knuckle <= 90.5, Math.max(a.knuckle - 90, -15 - a.knuckle), who);
    add('fretting finger: spread within 22', Math.abs(a.spread) <= 22.5, Math.abs(a.spread), who);
    add('fretting finger: middle 0..110', a.middle >= -1 && a.middle <= 110.5, Math.max(a.middle - 110, -a.middle), who);
    add('fretting finger: end 0..75', a.end >= -3 && a.end <= 75.5, Math.max(a.end - 75, -a.end), who);
  }
  for (const f of r.idle) {
    const who = `${id(r)} ${N[f.f]}`; const a = r.angles[f.f];
    if (f.over > 0) { add('idle finger clears strings >=4mm', f.clear >= 0.004, -mm(f.clear), who); add('idle finger hovers <=12mm (brief: 6-12)', f.clear <= 0.0125, mm(f.clear), who); }
    add('idle finger is over the fretboard', f.over > 0, 0, who);
    add('idle finger: knuckle -15..90', a.knuckle >= -15.5 && a.knuckle <= 90.5, Math.max(a.knuckle - 90, -15 - a.knuckle), who);
    add('idle finger: knuckle not bent back (>= -5)', a.knuckle >= -5, -a.knuckle, who);
    add('idle finger: middle 0..110, end 0..75', a.middle >= -1 && a.middle <= 110.5 && a.end >= -3 && a.end <= 75.5, Math.max(a.middle - 110, a.end - 75), who);
  }
  for (const o of r.open) if (o.clear != null) add('open strings untouched (>=0mm)', o.clear >= 0, -mm(o.clear), `${id(r)} c${o.course} by part ${o.part}`);
  for (const o of r.sounding) add('fretted sounding strings untouched by other fingers', o.clear >= 0, -mm(o.clear), `${id(r)} c${o.course} by part ${o.part}`);
  for (const g of ['finger', 'thumb', 'palm', 'forearm']) {
    add(`${g}: no vertex >1mm inside guitar`, r.pen[g].d <= 0.001, mm(r.pen[g].d), `${id(r)} part ${r.pen[g].part} fret ${r.pen[g].fret}`);
    add(`${g}: no skin sample >1.5mm inside guitar`, r.penS[g] <= 0.0015, mm(r.penS[g]), `${id(r)}`);
  }
  add('thumb rests on the guitar (gap<=1.5mm)', r.thumb.gap <= 0.0015, mm(r.thumb.gap), id(r));
  add('thumb behind the neck (not beside/in front)', r.thumb.where === 'back', Math.abs(r.thumb.acrossShare), `${id(r)} ${r.thumb.where}`);
  add('wrist flexion <=65', Math.abs(r.wristFlex) <= 65, Math.abs(r.wristFlex), id(r));
  add('wrist flexion <=55 (not at the stop)', Math.abs(r.wristFlex) <= 55, Math.abs(r.wristFlex), id(r));
  add('wrist deviation <=30', Math.abs(r.wristDev) <= 30, Math.abs(r.wristDev), id(r));
  add('arm not stretched out (<0.97)', r.reachShare < 0.97, r.reachShare, id(r));
  add('hand where the solver wants it (<=1mm)', r.wristErr <= 0.001, mm(r.wristErr), id(r));
  if (r.overlap) {
    let worst = 0, what = '', worstOuter = 0, whatOuter = '';
    for (const o of r.overlap) { const pair = `${N[o.a]}${o.phA}>${N[o.b]}${o.phB}`; if (o.depth > worst) { worst = o.depth; what = pair; } if ((o.phA > 0 || o.phB > 0) && o.depth > worstOuter) { worstOuter = o.depth; whatOuter = pair; } }
    add('digits do not interpenetrate (<=1mm)', worst <= 0.001, mm(worst), `${id(r)} ${what}`);
    add('digits do not interpenetrate (<=2.5mm)', worst <= 0.0025, mm(worst), `${id(r)} ${what}`);
  }
}
console.log(`poses: ${rows.length}  (${[...new Set(rows.map((r) => r.ctx))].join(',')}; ${[...new Set(rows.map((r) => r.char))].join(',')})   fell back to the simpler fingering: ${fell.length} ${fell.join(', ')}`);
for (const [name, c] of checks) { c.items.sort((a, b) => b[0] - a[0]); const bad = c.items.filter((w) => !w[2]); console.log(`${c.fail === 0 ? 'PASS' : 'FAIL'} ${name.padEnd(52)} ${String(c.pass).padStart(5)} ok ${String(c.fail).padStart(4)} fail  worst: ${(bad.length ? bad : c.items).slice(0, NW).map((w) => `${w[0].toFixed(1)} ${w[1]}`).join(' | ')}`); }
