// Per-pose table. usage: node show.cjs file.json [filter substring]
const fs = require('fs'); const rows = JSON.parse(fs.readFileSync(process.argv[2])); const filt = process.argv[3];
const mm = (v) => v == null || !Number.isFinite(v) ? '  inf' : (v * 1000).toFixed(1).padStart(5);
const N = ['i', 'm', 'r', 'l', 'T'];
for (const r of rows) {
  const id = `${r.ctx}/${r.char}/${r.guitar}/${r.chord}`; if (filt && !id.includes(filt)) continue;
  console.log(`== ${id}${r.fellBack ? ' (FELL BACK)' : ''}  wrist flex ${r.wristFlex.toFixed(0)} dev ${r.wristDev.toFixed(0)}  reach ${r.reachShare.toFixed(3)} wristErr ${mm(r.wristErr)}  prog ${r.changeProgress}`);
  for (const f of r.fingers) {
    const a = r.angles[f.f];
    console.log(`  ${N[f.f]} ${f.barre ? 'BARRE' : 'tip  '} s${f.string} f${f.fret}: across ${mm(f.across)} share ${f.padShare.toFixed(2)} padFret ${f.padFret} padCourse ${f.padCourse}/${f.course} toWire ${mm(f.padToWire)} toPrev ${mm(f.padToPrevWire)} | gap ${f.strings.map((s) => `c${s.course}:${mm(s.gap)}@${s.share == null ? '-' : s.share.toFixed(2)}p${s.phalanx}`).join(' ')}${f.barre ? ` overshoot ${mm(f.overshoot)} knuckleOut ${mm(f.knuckleOutside)}` : ''} | sp ${a.spread.toFixed(0)} kn ${a.knuckle.toFixed(0)} mid ${a.middle.toFixed(0)} end ${a.end.toFixed(0)} elev ${f.tipElev == null ? '?' : f.tipElev.toFixed(0)} off ${f.offBoardShare == null ? '?' : f.offBoardShare.toFixed(2)}`);
  }
  for (const f of r.idle) { const a = r.angles[f.f]; console.log(`  ${N[f.f]} idle : over ${f.over} clear ${mm(f.clear)} (thick ${mm(f.clearThick)}) fret ${f.fretAt} | sp ${a.spread.toFixed(0)} kn ${a.knuckle.toFixed(0)} mid ${a.middle.toFixed(0)} end ${a.end.toFixed(0)}`); }
  console.log(`  open: ${r.open.map((o) => `c${o.course}:${mm(o.clear)}(p${o.part},f${o.fret})`).join(' ')}  sounding: ${r.sounding.map((o) => `c${o.course}:${mm(o.clear)}(p${o.part},f${o.fret})`).join(' ')}`);
  const pg = (g) => `${mm(r.pen[g].d)}${r.pen[g].d > 0 ? `(p${r.pen[g].part},f${r.pen[g].fret})` : ''}/${mm(r.penS[g])}`;
  console.log(`  pen vert/sample: finger ${pg('finger')} thumb ${pg('thumb')} palm ${pg('palm')} forearm ${pg('forearm')} | thumb gap ${mm(r.thumb.gap)} ${r.thumb.where} across ${r.thumb.acrossShare.toFixed(2)} tipFret ${r.thumb.tipFret} T mid ${r.angles[4].middle.toFixed(0)} end ${r.angles[4].end.toFixed(0)}`);
  if (r.overlap) console.log(`  overlap: ${r.overlap.map((o) => `${N[o.a]}${o.phA}>${N[o.b]}${o.phB}:${mm(o.depth)}`).join(' ') || 'none'}`);
}
