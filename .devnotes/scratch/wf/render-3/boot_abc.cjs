// boot_ab.cjs <outdir> [pairs] — fresh browser per boot, baseline and trunk alternating; first pair also shoots the spinner.
const { chromium } = require('playwright');
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-review/rv.cjs');
const fs = require('fs');
const out = process.argv[2]; const PAIRS = +(process.argv[3] || 3);
const TIMELINE = `(() => { window.__tl = []; const hook = () => { const el = document.getElementById('bootLoaderStatus'); const pct = document.getElementById('bootLoaderPct'); if (!el || !pct) return setTimeout(hook, 10); let last = ''; const rec = () => { const s = el.textContent + '|' + pct.textContent; if (s !== last) { last = s; window.__tl.push([Math.round(performance.now()), pct.textContent, el.textContent]); } }; new MutationObserver(rec).observe(document.getElementById('bootLoaderScreen'), { subtree: true, childList: true, characterData: true }); rec(); }; hook(); })();`;
async function boot(label, port, shots) {
  const browser = await chromium.launch({ args: R.L.GL_ARGS });
  const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(R.GL_SPY + TIMELINE);
  const t0 = Date.now();
  await page.goto(`http://localhost:${port}/`);
  const marks = [3, 25, 50, 80, 96]; let mi = 0;
  for (;;) {
    const st = await page.evaluate(() => ({ done: !document.getElementById('launchScreen').classList.contains('hidden') && !!window.__shredder, pct: parseInt((document.getElementById('bootLoaderPct').textContent.match(/\d+/) || ['0'])[0], 10) }));
    if (st.done) break;
    if (shots && mi < marks.length && st.pct >= marks[mi]) { await page.screenshot({ path: `${out}/spin_${label}_${marks[mi]}.jpg`, type: 'jpeg', quality: 90 }); mi++; }
    await page.waitForTimeout(shots ? 120 : 250);
    if (Date.now() - t0 > 300000) throw new Error('boot timeout');
  }
  const bootMs = Date.now() - t0;
  const info = await page.evaluate(() => { const l = window.__longTasks; const tl = window.__tl; const first = (re) => { const e = tl.find((x) => re.test(x[2])); return e ? e[0] : null; }; return { nav: Math.round(performance.now()), long: { count: l.length, total: l.reduce((a, b) => a + b[1], 0), max: Math.max(0, ...l.map((x) => x[1])), over200: l.filter((x) => x[1] > 200).length }, building: first(/Building the stage/), preparing: first(/Preparing shaders/), ready: first(/Ready/), programs: window.__shredder.stageScene.engine.renderer.info.programs.length, counts: Object.fromEntries(Object.entries(window.__gl.counts).filter(([k]) => /Program|compileShader|texImage2D|texStorage2D/.test(k))) }; });
  if (shots) await page.screenshot({ path: `${out}/launch_${label}.jpg`, type: 'jpeg', quality: 90 });
  await browser.close();
  return { label, bootMs, ...info, errors };
}
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const rows = [];
  for (let i = 0; i < PAIRS; i++) {
    const order = [['base', 5173], ['trunk', 5294], ['after', 5194]];
    for (const [label, port] of [0, 1, 2].map((k) => order[(k + i) % 3])) {
      const r = await boot(label, port, i === 0); rows.push(r);
      console.log(JSON.stringify(r));
    }
  }
  fs.writeFileSync(`${out}/boot.json`, JSON.stringify(rows, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
