// usage: node lazywho.cjs <port> [quality|-]
// Identifies shader programs that were linked outside renderer.compile: prints each one's name, users and how its
// cache key differs from the closest other program. Covers boot, launch previews, stage cameras and all guitars.
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/rl.cjs');
const INIT = () => {
  const log = (window.__links = []);
  window.__phase = 'boot';
  const orig = WebGL2RenderingContext.prototype.linkProgram;
  WebGL2RenderingContext.prototype.linkProgram = function (p) {
    const stack = (new Error().stack || '').split('\n').slice(2, 16).map((s) => s.trim());
    log.push({ t: Math.round(performance.now()), phase: window.__phase, warm: stack.some((s) => /\.compile\b|compileAsync/.test(s)), shadow: stack.filter((s) => /at renderObject /.test(s)).length > 1 });
    return orig.call(this, p);
  };
};
(async () => {
  const port = +process.argv[2]; const quality = process.argv[3] && process.argv[3] !== '-' ? process.argv[3] : null;
  const { browser, page, errors, bootMs } = await R.open(port, { quality, init: INIT });
  const phase = (name) => page.evaluate((n) => { window.__phase = n; }, name);
  const click = async (sel, ms) => { await page.evaluate((s) => document.querySelector(s).click(), sel); await page.waitForTimeout(ms); };
  await phase('launch');
  await page.waitForFunction(() => [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled), null, { timeout: 180000 });
  await page.waitForTimeout(1000);
  await click('#btnPreviewGuitar', 1200); await click('#btnPreviewLook', 800);
  await phase('stage');
  await R.enterStage(page, { char: 'alex', guitar: 'strat', venue: 'hall', cam: 0, settleMs: 1500 });
  for (const c of [1, 2, 3, 0]) await click(`[data-cam="${c}"]`, 1100);
  await phase('guitars');
  for (const g of ['sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass', 'strat']) { await phase('guitar:' + g); await click(`[data-stage-guitar="${g}"]`, 1300); }
  await phase('venues');
  for (const v of ['club', 'festival', 'hall']) { await phase('venue:' + v); await click(`[data-stage-venue="${v}"]`, 1300); }
  for (const c of ['devon', 'chloe', 'maya', 'alex']) { await phase('char:' + c); await click(`[data-char="${c}"]`, 1400); }
  const report = await page.evaluate(() => {
    const { stageScene: s } = window.__shredder;
    const r = s.engine.renderer;
    const links = window.__links;
    const programs = r.info.programs;
    const out = { links: links.length, programs: programs.length, lazy: [] };
    links.forEach((l, i) => {
      if (l.warm) return;
      const p = programs[i];
      if (!p) { out.lazy.push({ i, phase: l.phase, t: l.t, note: 'no program at this index' }); return; }
      const key = p.cacheKey.split(',');
      let best = null;
      programs.forEach((q, j) => {
        if (j === i) return;
        const other = q.cacheKey.split(',');
        if (other.length !== key.length) return;
        const diff = [];
        for (let k = 0; k < key.length; k++) if (key[k] !== other[k]) diff.push(`${k - key.length}:${other[k]}->${key[k]}`);
        if (!best || diff.length < best.diff.length) best = { j, name: q.name, diff, warm: links[j] ? links[j].warm : null };
      });
      out.lazy.push({ i, phase: l.phase, t: l.t, shadowPass: l.shadow, name: p.name, type: p.cacheKey.split(',')[0].slice(0, 40), used: p.usedTimes, keyLen: key.length, closest: best && { j: best.j, name: best.name, warm: best.warm, diff: best.diff.slice(0, 12) } });
    });
    return out;
  });
  console.log('boot', bootMs, JSON.stringify({ links: report.links, programs: report.programs }));
  for (const l of report.lazy) console.log(JSON.stringify(l));
  console.log('errors', JSON.stringify(errors.filter((e) => !/ReadPixels/.test(e))));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
