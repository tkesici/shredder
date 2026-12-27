// upd7b.cjs <out.json> — gate-7b: GuitaristCharacter.update and StageScene.update cost, cand (5179) vs trunk (5279) in ONE browser,
// frames paced at 60 Hz of real time (no render), scenarios alternated between the pages; ORDER=rev puts the trunk first.
// Scenarios: TPS 20 prepared chord changes; guitar change then an unprepared chord at frame 2; first-person entry then a chord at frame 2; FP 20 changes.
const { chromium } = require('playwright');
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/rv.cjs');
const L5 = require('./lib5.cjs');
const fs = require('fs');
const PAGES0 = [['cand', 'http://localhost:5179/'], ['trunk', 'http://localhost:5279/']]; const PAGES = process.env.ORDER === 'rev' ? [...PAGES0].reverse() : PAGES0;
const CH = [[0,0,1,2,2,0],[0,2,2,2,0,-1],[2,3,2,0,-1,-1],[3,0,0,0,2,3],[0,1,0,2,3,-1],[0,1,2,2,0,-1],[0,0,0,2,2,0],[1,3,2,0,-1,-1],[1,1,2,3,3,1],[2,0,2,1,2,-1]];
(async () => {
  process.env.LIB5_CHARS = 'alex';
  const browser = await chromium.launch({ args: R.L.GL_ARGS });
  const pages = [];
  for (const [label, url] of PAGES) {
    const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
    const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
    await page.goto(url); pages.push({ label, page, errors });
  }
  for (const p of pages) { await L5.enterStage(p.page, { char: 'alex', guitar: 'strat' }); await R.freeze(p.page);
    await p.page.evaluate((CH) => {
      const s = window.__shredder.stageScene; const gc = s.guitarist; const orig = gc.update.bind(gc); let last = 0; gc.update = (...a) => { const t = performance.now(); orig(...a); last = performance.now() - t; };
      const fh = () => gc.hold.frettingHand;
      window.__run = async (n, chordsAt, waitG) => { const out = []; let started = -1; let trig = -1;
        if (waitG) { document.querySelector(`[data-stage-guitar="${waitG}"]`).click(); const sh = window.__shredder; const w0 = performance.now(); let k = 0;
          while (!(sh.assets.allGuitars.has(waitG) && gc.guitarSpec === sh.assets.allGuitars.get(waitG).spec && !document.querySelector('.is-loading')) && performance.now() - w0 < 90000) { const due = w0 + k * (1000 / 60); while (performance.now() < due) await new Promise((r) => setTimeout(r, 1)); const a = performance.now(); s.update(1 / 60); out.push([performance.now() - a, last]); k++; }
          out.push(['wait', k]); }
        const t0 = performance.now();
        for (let i = 0; i < n; i++) {
          const due = t0 + i * (1000 / 60); while (performance.now() < due) await new Promise((r) => setTimeout(r, 1));
          if (chordsAt[i] !== undefined) { gc.triggerStrum('down', CH[chordsAt[i]]); trig = i; started = -1; }
          const a = performance.now(); s.update(1 / 60); const total = performance.now() - a;
          const h = fh(); if (trig >= 0 && started < 0 && h && h.changeProgress < 1) { started = i - trig; out.push(['start', started]); }
          out.push([total, last]);
        }
        return out; };
    }, CH);
  }
  const stat = (a) => { const s = [...a].sort((x, y) => x - y); const q = (f) => +s[Math.min(s.length - 1, Math.floor(f * s.length))].toFixed(2); return { n: a.length, med: q(0.5), p95: q(0.95), max: +s[s.length - 1].toFixed(2) }; };
  const summarise = (rows) => { const fr = rows.filter((r) => typeof r[0] === 'number'); return { stage: stat(fr.map((r) => r[0])), gc: stat(fr.map((r) => r[1])), starts: rows.filter((r) => r[0] === 'start').map((r) => r[1]), wait: rows.filter((r) => r[0] === 'wait').map((r) => r[1]) }; };
  const res = {};
  const scen = async (name, prep, n, chordsAt, waitG) => {
    res[name] = {};
    for (const p of pages) { if (prep) await prep(p.page); res[name][p.label] = summarise(await p.page.evaluate(([n, c, w]) => window.__run(n, c, w), [n, chordsAt, waitG || null])); }
    const c = res[name].cand, t = res[name].trunk; console.log(name.padEnd(14), 'gc cand', JSON.stringify(c.gc), 'trunk', JSON.stringify(t.gc), '| stage max', c.stage.max, t.stage.max, 'p95', c.stage.p95, t.stage.p95, '| starts cand', c.starts.join(','), 'trunk', t.starts.join(','), '| wait', c.wait, t.wait);
  };
  const changes = (k0) => { const o = {}; for (let k = 0; k < 20; k++) o[30 + k * 30] = (k + k0) % 10; return o; };
  for (const rep of [0, 1]) {
    await scen(`tps_settle${rep}`, (pg) => R.clickCam(pg, 0), 240, {});
    await scen(`tps_chords${rep}`, null, 640, changes(rep));
    const g = rep ? 'acoustic' : 'ibanez';
    await scen(`gchange_${g}`, null, 240, { 2: 8, 60: 3, 120: 9 }, g);
    await scen(`fp_entry${rep}`, async (pg) => { await R.clickCam(pg, 1); }, 240, { 2: 7, 60: 1, 120: 4 });
    await scen(`fp_chords${rep}`, null, 640, changes(rep + 3));
    await scen(`fp_gchange${rep}`, null, 240, { 2: 5, 60: 8, 120: 0 }, rep ? 'strat' : 'sunburst');
    for (const p of pages) await R.clickCam(p.page, 0);
  }
  const meta = pages.map((p) => ({ label: p.label, errors: p.errors }));
  console.log(JSON.stringify(meta));
  fs.writeFileSync(process.argv[2], JSON.stringify({ meta, res }, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
