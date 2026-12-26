// launchdraws.cjs <port>... — GL draw calls per animation frame on the launch screen (both preview modes), once nothing is
// prepared in the background any more. Counts every draw the frame issues: shadow maps, picture, post passes, thumbnails.
const { chromium } = require('playwright');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  for (const port of process.argv.slice(2)) {
    const browser = await chromium.launch({ args: L.GL_ARGS });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(`(() => { const P = WebGL2RenderingContext.prototype; window.__draws = 0; for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const o = P[n]; P[n] = function (...a) { window.__draws++; return o.apply(this, a); }; } })();`);
    await page.goto(`http://localhost:${port}/`);
    await page.waitForFunction(() => { const l = document.getElementById('launchScreen'); if (!l || l.classList.contains('hidden')) return false; return performance.getEntriesByName('shredder:background-idle').length > 0 || (performance.getEntriesByName('shredder:reveal').length === 0 && [...document.querySelectorAll('[data-venue],[data-char]')].every((x) => !x.disabled)); }, null, { timeout: 400000, polling: 500 });
    const perFrame = (n) => page.evaluate((k) => new Promise((r) => { const out = []; let last = -1; const f = () => { if (last >= 0) out.push(window.__draws - last); last = window.__draws; if (out.length >= k) r(out); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), n);
    await perFrame(3);
    const look = await perFrame(10);
    await page.click('#btnPreviewGuitar'); await perFrame(3);
    const guitar = await perFrame(10);
    const mean = (a) => +(a.reduce((p, c) => p + c, 0) / a.length).toFixed(1);
    console.log(JSON.stringify({ port, look, lookMean: mean(look), guitar, guitarMean: mean(guitar), errors }));
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
