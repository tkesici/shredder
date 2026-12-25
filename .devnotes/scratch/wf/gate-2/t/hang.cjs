// Gate-2: where the guitar hangs on the body (pivot position in root space, mount world matrix relative to the root) and where the
// first-person view model has it, at a fixed animation time, per character and guitar. usage: node hang.cjs PORT out.json
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs');
(async () => {
  const port = +process.argv[2]; const out = process.argv[3];
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 2, settleMs: 800 });
  const rows = [];
  for (const char of ['alex', 'maya', 'devon', 'chloe']) {
    const part = await page.evaluate(async (char) => {
      const sh = window.__shredder; const s = sh.stageScene; const T = sh.THREE; cancelAnimationFrame(s.animFrameId); s.running = false;
      document.querySelector(`[data-char="${char}"]`)?.click();
      const res = [];
      for (const clip of ['idle', 'walk']) for (const g of ['strat', 'sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass']) {
        document.querySelector(`[data-stage-guitar="${g}"]`).click();
        for (const cam of [2, 1]) {
          document.querySelector(`[data-cam="${cam}"]`).click();
          const gu = s.guitarist; s.setMoveInput(clip === 'walk' ? 1 : 0, 0, false);
          for (let i = 0; i < 40; i++) s.update(1 / 60);
          // fixed animation phase
          for (const k of Object.keys(gu.actions)) gu.actions[k].time = 0.4;
          if (s.bassistMixer) s.bassistMixer.setTime(1.0);
          s.update(1e-5);
          const rel = (obj, root) => { obj.updateWorldMatrix(true, false); root.updateWorldMatrix(true, false); return new T.Matrix4().copy(root.matrixWorld).invert().multiply(obj.matrixWorld).elements.map((v) => +v.toFixed(5)); };
          if (cam === 2) res.push({ char, clip, g, what: 'lead', pivot: gu.guitarPivot.position.toArray().map((v) => +v.toFixed(5)), mount: rel(gu.guitarMount, gu.root), bass: s.bassPivot ? s.bassPivot.position.toArray().map((v) => +v.toFixed(5)) : null });
          else { const p = s.povViewmodel; res.push({ char, clip, g, what: 'pov', mount: rel(p.guitarMount, p.root) }); }
        }
      }
      s.setMoveInput(0, 0, false);
      return res;
    }, char);
    rows.push(...part);
  }
  fs.writeFileSync(out, JSON.stringify(rows));
  console.log(port, rows.length, 'rows; errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
