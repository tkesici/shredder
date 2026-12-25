// Thumb pictures from behind the neck. usage: node runT.cjs PORT outDir
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs'); const path = require('path');
const R = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review';
(async () => {
  const port = +process.argv[2]; const outDir = process.argv[3]; fs.mkdirSync(outDir, { recursive: true });
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 2, settleMs: 1000 });
  await page.addScriptTag({ path: R + '/rv_page.js' }); await page.evaluate(() => window.RV.init()); await page.addScriptTag({ path: R + '/s2/rv3_page.js' });
  await page.evaluate(() => { window.X.instrument(); window.X.fakeClock(true); });
  const plan = [['alex', 'strat', 'lead', ['E', 'C', 'F', 'G', 'G5 (High)'], ['back']], ['alex', 'strat', 'pov', ['F', 'C'], ['back']], ['maya', 'ibanez', 'lead', ['Dm', 'Em'], ['back', 'tre']], ['devon', 'acoustic', 'lead', ['F', 'A'], ['back']]];
  for (const [char, guitar, kind, chords, views] of plan) {
    const imgs = await page.evaluate(({ char, guitar, kind, chords, views }) => {
      const RV = window.RV, X = window.X; document.querySelector(`[data-char="${char}"]`).click(); RV.setCam(kind === 'pov' ? 1 : 2); RV.setGuitar(guitar); X.steps(3); X.drain(kind, 4000); const out = [];
      for (const name of chords) { const c = RV.chordList().find((q) => q.name === name); RV.s.triggerGuitarHit('down', c.frets); X.steps(40); const m = RV.measure(RV.ctx(kind), { skipOverlap: true }); for (const v of views) out.push({ name: `${char}_${guitar}_${kind}_${name.replace(/[^A-Za-z0-9]/g, '')}_${v}`, img: RV.view(kind, v), thumb: m.thumb }); }
      return out;
    }, { char, guitar, kind, chords, views });
    for (const i of imgs) { fs.writeFileSync(path.join(outDir, i.name + '.jpg'), Buffer.from(i.img.split(',')[1], 'base64')); console.log(i.name, 'thumb gap', (i.thumb.gap * 1000).toFixed(1), 'mm, where', i.thumb.where, 'across', i.thumb.acrossShare.toFixed(2), 'fret', i.thumb.tipFret); }
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
