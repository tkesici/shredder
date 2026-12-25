// usage: node views2.cjs PORT outDir char "guitar:chord1|chord2:view1|view2[:pitch1|pitch2]" ...
// views: sq sh nut back tre (third person, cam 2)  pov povz (first person, cam 1; pitches apply to these, default look pitch if none)
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs'); const path = require('path');
(async () => {
  const port = +process.argv[2]; const outDir = process.argv[3]; const char = process.argv[4]; const specs = process.argv.slice(5);
  fs.mkdirSync(outDir, { recursive: true });
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char, guitar: 'strat', cam: 2, settleMs: 1200 });
  await page.addScriptTag({ path: '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review/rv_page.js' });
  await page.evaluate(() => window.RV.init());
  const t0 = Date.now(); let n = 0; const files = [];
  for (const sp of specs) {
    const [guitar, chordsS, viewsS, pitchS] = sp.split(':'); const views = viewsS.split('|'); const pitches = pitchS ? pitchS.split('|').map(Number) : [null];
    const povViews = views.filter((v) => v.startsWith('pov')), tpViews = views.filter((v) => !v.startsWith('pov'));
    for (const group of [tpViews, povViews]) {
      if (!group.length) continue; const isPov = group === povViews;
      const names = await page.evaluate(async ({ guitar, chordsS, isPov }) => {
        const RV = window.RV; RV.setCam(isPov ? 1 : 2); RV.step(2); RV.setGuitar(guitar); RV.step(1);
        const all = RV.chordList().map((c) => c.name); return chordsS === 'all' ? all : chordsS === 'open' ? all.slice(0, 10) : chordsS === 'power' ? all.slice(10) : chordsS.split('|');
      }, { guitar, chordsS, isPov });
      for (const pitch of isPov ? pitches : [null]) for (const chord of names) for (const view of group) {
        const data = await page.evaluate(({ chord, view, isPov, pitch }) => {
          const RV = window.RV; const c = RV.chordList().find((c) => c.name === chord);
          if (isPov && pitch !== null) RV.s.lookPitch = pitch;
          RV.s.triggerGuitarHit('down', c.frets); RV.step(40);
          return RV.view(isPov ? 'pov' : 'lead', view);
        }, { chord, view, isPov, pitch });
        const file = path.join(outDir, `${char}_${guitar}_${chord.replace(/[^A-Za-z0-9#]/g, '')}_${view}${pitch !== null ? '_p' + Math.round(-pitch * 100) : ''}.jpg`);
        fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64')); n++; files.push(file);
      }
    }
  }
  console.error(`${n} images in ${((Date.now() - t0) / 1000).toFixed(1)} s; errors: ${errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ')}`);
  console.log(files.join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
