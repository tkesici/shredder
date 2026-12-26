// Chord changes on pairs the author did not measure (gate-2 page tools). usage: node runC.cjs PORT char out.json guitar:pairs:cam ...
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs');
const G = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-6/gc';
(async () => {
  const port = +process.argv[2], char = process.argv[3], outFile = process.argv[4], plans = process.argv.slice(5);
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char, guitar: 'strat', cam: 2, settleMs: 1000 });
  await page.waitForFunction(() => document.getElementById('launchScreen').classList.contains('hidden') && !document.querySelector('.is-loading'), null, { timeout: 240000 });
  for (const g of [...new Set(plans.map((p) => p.split(':')[0])), 'strat']) { await page.evaluate((g) => document.querySelector(`[data-stage-guitar="${g}"]`).click(), g); await page.waitForFunction((g) => { const sh = window.__shredder; return sh.assets.allGuitars.has(g) && sh.stageScene.guitarist.guitarSpec === sh.assets.allGuitars.get(g).spec && !document.querySelector('.is-loading'); }, g, { timeout: 240000 }); }
  const who = await page.evaluate(() => { const sh = window.__shredder; let id = '?'; for (const [k, v] of sh.assets.allCharacters) if (sh.stageScene.guitarist.model === v.model || sh.stageScene.guitarist.model === v.scene || sh.stageScene.guitarist.charAsset === v) id = k; let hy = 0; sh.stageScene.guitarist.model.traverse((o) => { if (o.name === 'Head') hy = o.getWorldPosition(new sh.THREE.Vector3()).y; }); return id + ' headY ' + hy.toFixed(3); }); console.log('character on stage:', who);
  await page.addScriptTag({ path: G + '/rv_page.js' }); await page.evaluate(() => window.RV.init()); await page.addScriptTag({ path: G + '/s2/rv3_page.js' }); await page.addScriptTag({ path: G + '/s2/rv4_page.js' });
  const all = [];
  for (const plan of plans) {
    const [guitar, pairsSel, camS] = plan.split(':'); const t0 = Date.now();
    const res = await page.evaluate(({ guitar, pairsSel, cam }) => {
      const RV = window.RV, X = window.X, sh = window.__shredder; X.instrument(); X.fakeClock(true);
      RV.setCam(cam); RV.setGuitar(guitar); X.steps(3); const drained = X.drain('lead', 6000);
      const ok = sh.stageScene.guitarist.guitarSpec === sh.assets.allGuitars.get(guitar).spec;
      const chords = RV.chordList(); const open = chords.slice(0, 10), power = chords.slice(10); const pairs = [];
      const add = (A, B) => { for (const a of A) for (const b of B) if (a !== b) pairs.push([a, b]); };
      if (pairsSel === 'open') add(open, open); else if (pairsSel === 'power') add(power, power); else if (pairsSel === 'cross') { for (let i = 0; i < 10; i++) { pairs.push([open[i], power[i]]); pairs.push([power[(i + 3) % 10], open[i]]); } }
      const rows = []; for (const [a, b] of pairs) { const r = X.change('lead', a.frets, b.frets, 1 / 60); r.from = a.name; r.to = b.name; rows.push(r); }
      return { rows, drained, ok };
    }, { guitar, pairsSel, cam: +camS });
    for (const r of res.rows) { r.char = char; r.guitar = guitar; r.cam = +camS; all.push(r); }
    console.log(`${char}/${guitar}/cam${camS}/${pairsSel}: ${res.rows.length} changes in ${((Date.now() - t0) / 1000).toFixed(1)} s; guitarApplied=${res.ok}; drained ${JSON.stringify(res.drained)}`);
    fs.writeFileSync(outFile, JSON.stringify(all));
  }
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 5).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
