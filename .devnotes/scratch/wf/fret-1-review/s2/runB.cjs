// Derived fingerings (outside the curated table) through the solver: what is shown, how well, plus pictures.
// usage: node runB.cjs PORT char outDir
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs'); const path = require('path');
const R = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review';
(async () => {
  const port = +process.argv[2]; const char = process.argv[3] || 'alex'; const outDir = process.argv[4]; fs.mkdirSync(outDir, { recursive: true });
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char, guitar: 'strat', cam: 2, settleMs: 1000 });
  await page.addScriptTag({ path: R + '/rv_page.js' }); await page.evaluate(() => window.RV.init()); await page.addScriptTag({ path: R + '/s2/rv3_page.js' });
  const SHAPES = { 'Asus2': [0, 0, 2, 2, 0, -1], 'Em7': [0, 3, 0, 2, 2, 0], 'Asus4': [0, 3, 2, 2, 0, -1], 'Bm': [2, 3, 4, 4, 2, -1], 'B': [2, 4, 4, 4, 2, -1], 'F#m': [2, 2, 2, 4, 4, 2], 'Bb': [1, 3, 3, 3, 1, -1],
    'A@5': [5, 5, 6, 7, 7, 5], 'D@10': [10, 10, 11, 12, 12, 10], 'E@12': [12, 12, 13, 14, 14, 12], 'barre17': [17, 17, 18, 19, 19, 17], 'G7': [1, 0, 0, 0, 2, 3], 'Cadd9': [3, 3, 0, 2, 3, -1], 'C7': [0, 1, 3, 2, 3, -1], 'D7': [2, 1, 2, 0, -1, -1],
    'smallF': [1, 1, 2, 3, -1, -1], 'Dm7': [1, 1, 2, 0, -1, -1], 'wide1-5': [5, -1, -1, -1, -1, 1], 'wide1-7': [7, -1, -1, 1, -1, -1], 'five': [1, 2, 3, 4, 5, -1], 'e5': [5, -1, -1, -1, -1, -1], 'allopen': [0, 0, 0, 0, 0, 0], 'allmuted': [-1, -1, -1, -1, -1, -1], 'fret24': [24, -1, -1, -1, -1, -1], 'Hendrix': [-1, 8, 7, 6, 7, -1], 'E12power': [-1, -1, -1, 14, 14, 12] };
  const PICS = ['Asus2', 'Em7', 'Bm', 'B', 'F#m', 'A@5', 'E@12', 'smallF', 'Cadd9', 'C7', 'wide1-5', 'allmuted'];
  const plan = [['strat', 'lead'], ['strat', 'pov'], ['classical', 'lead'], ['bass', 'lead']];
  const out = [];
  for (const [guitar, kind] of plan) {
    const names = Object.keys(SHAPES);
    for (const name of names) {
      const res = await page.evaluate(async ({ guitar, kind, name, frets, pic }) => {
        const RV = window.RV, X = window.X; X.instrument(); X.fakeClock(true);
        if (RV.ctx(kind).spec !== RV.sh.assets.getGuitarSync(guitar).spec || RV.s.cameraMode !== (kind === 'pov' ? 1 : 2)) { RV.setCam(kind === 'pov' ? 1 : 2); RV.setGuitar(guitar); X.steps(3); X.drain(kind, 3000); }
        const n0 = X.solves.length;
        RV.s.triggerGuitarHit('down', frets); const hitMs = X.step(); X.steps(30);
        const c = RV.ctx(kind); const f = c.fingering();
        const sol = X.solves.slice(n0).filter((s) => s.hand === kind).map((s) => ({ what: s.what, ms: s.ms, unmet: s.unmet }));
        let m = null; try { m = RV.measure(c, {}); } catch (e) { m = { error: String(e) }; }
        const r = { guitar, kind, name, frets, fingering: X.label(f), shown: X.shown(kind), hitMs: +hitMs.toFixed(1), sol };
        if (m && !m.error) {
          r.wristFlex = +m.wristFlex.toFixed(1); r.reach = +m.reachShare.toFixed(3); r.wristErr = +(m.wristErr * 1000).toFixed(2);
          r.fingers = m.fingers.map((q) => ({ f: q.f, barre: q.barre, across: +(q.across * 1000).toFixed(1), padCourse: q.padCourse, course: q.course, padFret: q.padFret, fret: q.fret, gap: +(q.gap * 1000).toFixed(1), strings: q.strings.map((s) => [s.course, Number.isFinite(s.gap) ? +(s.gap * 1000).toFixed(1) : null]) }));
          r.open = m.open.map((o) => [o.course, o.clear == null ? null : +(o.clear * 1000).toFixed(1), o.part]);
          r.pen = { finger: +(m.pen.finger.d * 1000).toFixed(1), thumb: +(m.pen.thumb.d * 1000).toFixed(1), palm: +(m.pen.palm.d * 1000).toFixed(1) };
          r.thumb = { gap: +(m.thumb.gap * 1000).toFixed(1), where: m.thumb.where };
          r.overlap = Math.max(0, ...(m.overlap || []).map((o) => o.depth)) * 1000; r.overlap = +r.overlap.toFixed(1);
          r.angles = m.angles.map((a) => [a.spread, a.knuckle, a.middle, a.end].map((v) => Math.round(v)));
        } else r.error = m && m.error;
        r.img = pic ? RV.view(kind, kind === 'pov' ? 'povz' : 'sq') : null;
        return r;
      }, { guitar, kind, name, frets: SHAPES[name], pic: PICS.includes(name) && (guitar === 'strat') });
      if (res.img) { fs.writeFileSync(path.join(outDir, `${char}_${guitar}_${kind}_${name.replace(/[^A-Za-z0-9]/g, '_')}.jpg`), Buffer.from(res.img.split(',')[1], 'base64')); }
      delete res.img; out.push(res);
      console.log(`${guitar}/${kind} ${name.padEnd(9)} ${res.fingering.padEnd(36)} shown=${res.shown.padEnd(14)} unmet=${res.sol.map((s) => s.unmet).join('/')} hitMs=${res.hitMs} ` + (res.fingers ? `pads=${res.fingers.map((q) => `${q.f + 1}${q.barre ? 'B' : ''}:${q.padCourse === q.course && q.padFret === q.fret ? 'ok' : 'WRONG(c' + q.padCourse + '/f' + q.padFret + ' want c' + q.course + '/f' + q.fret + ')'}@${q.across}mm,gap${q.gap}`).join(' ')} open=${JSON.stringify(res.open)} pen=${JSON.stringify(res.pen)} ov=${res.overlap} wrist=${res.wristFlex} reach=${res.reach}` : res.error));
    }
  }
  fs.writeFileSync(path.join(outDir, `B_${char}.json`), JSON.stringify(out));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
