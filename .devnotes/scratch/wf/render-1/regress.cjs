// usage: node regress.cjs <port> [quality|-] [rounds=2]
// Boots, enters the stage and switches cameras, venues, guitars and characters repeatedly. Reports
//  - every shader program linked outside renderer.compile (i.e. compiled on first use), with the phase it happened in,
//  - renderer.info.memory and the program count after every round (must be flat from round 2 on),
//  - console errors.
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/rl.cjs');
const INIT = () => {
  const log = (window.__links = []);
  window.__phase = 'boot';
  const orig = WebGL2RenderingContext.prototype.linkProgram;
  WebGL2RenderingContext.prototype.linkProgram = function (p) {
    const stack = (new Error().stack || '').split('\n').slice(2, 16).map((s) => s.trim().replace(/\(?https?:\/\/[^/]+\//, '(').replace(/\?[tv]=[0-9a-f]+/g, ''));
    log.push({ t: Math.round(performance.now()), phase: window.__phase, warm: stack.some((s) => /\.compile\b|compileAsync/.test(s)), stack });
    return orig.call(this, p);
  };
};
(async () => {
  const port = +process.argv[2]; const quality = process.argv[3] && process.argv[3] !== '-' ? process.argv[3] : null; const rounds = +(process.argv[4] || 2);
  const { browser, page, errors, bootMs } = await R.open(port, { quality, init: INIT });
  const phase = (name) => page.evaluate((n) => { window.__phase = n; }, name);
  const mem = () => page.evaluate(() => { const i = window.__shredder.stageScene.engine.renderer.info; return `${i.memory.geometries}g ${i.memory.textures}t ${i.programs.length}p`; });
  const click = async (sel, ms) => { await page.evaluate((s) => document.querySelector(s).click(), sel); await page.waitForTimeout(ms); };
  await phase('launch');
  console.log('boot', bootMs, 'atLaunch', await mem());
  await page.waitForFunction(() => [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled), null, { timeout: 180000 });
  await page.waitForTimeout(1500);
  console.log('streamedIn', await mem());
  await click('#btnPreviewGuitar', 1200); await click('#btnPreviewLook', 800);
  await phase('stage');
  await R.enterStage(page, { char: 'alex', guitar: 'strat', venue: 'hall', cam: 0, settleMs: 1500 });
  console.log('inStage', await mem());
  for (let r = 0; r < rounds; r++) {
    await phase(`round${r}:cams`);
    for (const c of [1, 2, 3, 0]) await click(`[data-cam="${c}"]`, 1100);
    await phase(`round${r}:venues`);
    for (const v of ['club', 'festival', 'hall', 'festival', 'club', 'hall']) await click(`[data-stage-venue="${v}"]`, 1100);
    const afterVenues = await mem();
    await phase(`round${r}:guitars`);
    for (const g of ['sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass', 'strat']) await click(`[data-stage-guitar="${g}"]`, 1100);
    const afterGuitars = await mem();
    await phase(`round${r}:chars`);
    for (const c of ['devon', 'chloe', 'maya', 'alex']) await click(`[data-char="${c}"]`, 1300);
    await click('[data-cam="1"]', 1100); await click('[data-cam="0"]', 900);
    const afterChars = await mem();
    await phase(`round${r}:tiers`);
    let tierLog = '';
    for (const t of ['minimal', 'reduced', 'full', 'minimal', 'full']) {
      const applied = await page.evaluate((tier) => { const e = window.__shredder.stageScene.engine; if (!e.setQualityTier) return null; e.setQualityTier(tier); return e.qualityTier; }, t);
      if (applied === null) { tierLog = 'n/a'; break; }
      await page.waitForTimeout(1300);
      tierLog += `${applied}:${await mem()} `;
    }
    console.log(`round ${r}: venues ${afterVenues} | guitars ${afterGuitars} | chars ${afterChars} | tiers ${tierLog}`);
  }
  const links = await page.evaluate(() => window.__links);
  const byPhase = {};
  for (const l of links) { const k = `${l.phase}:${l.warm ? 'warm' : 'LAZY'}`; byPhase[k] = (byPhase[k] || 0) + 1; }
  console.log('links', JSON.stringify(byPhase));
  for (const l of links.filter((x) => !x.warm)) console.log(`LAZY @${l.t}ms ${l.phase}\n   ${l.stack.slice(0, 12).join('\n   ')}`);
  console.log('errors', JSON.stringify(errors.filter((e) => !/ReadPixels/.test(e))));
  // Teardown: what is still counted as resident after the stage disposed itself
  const teardown = await page.evaluate(() => {
    const s = window.__shredder.stageScene; const r = s.engine.renderer;
    const before = { ...r.info.memory, programs: r.info.programs.length };
    s.dispose();
    return { before, after: { ...r.info.memory, programs: r.info.programs ? r.info.programs.length : null } };
  });
  console.log('teardown', JSON.stringify(teardown));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
