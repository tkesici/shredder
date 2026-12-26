// node ltframes.cjs <url> <out.json> — which long tasks before the reveal are animation frames (the boot spinner's), and what the GPU was given just before:
// for every long task > 200 ms: the rAF callback that overlaps it (start, draws, ms) and the number of programs used for the first time in the 400 ms before it ended.
const { chromium } = require('playwright'); const fs = require('fs');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const [url, out] = process.argv.slice(2);
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.addInitScript(`window.__probeOpts = {};`);
  await page.addInitScript({ path: __dirname + '/probe.js' });
  await page.addInitScript(() => {
    // first draw with each program
    const G = WebGL2RenderingContext.prototype; const U = (window.__U = { first: [], cur: null, seen: new WeakSet() });
    const up = G.useProgram; G.useProgram = function (p) { U.cur = p; return up.call(this, p); };
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) {
      const o = G[name]; G[name] = function (...a) { if (U.cur && !U.seen.has(U.cur)) { U.seen.add(U.cur); U.first.push(Math.round(performance.now())); } return o.apply(this, a); };
    }
  });
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__P && window.__P.reveal !== null, null, { timeout: 400000, polling: 100 });
  const r = await page.evaluate(() => ({ reveal: Math.round(window.__P.reveal), long: window.__P.long, frames: window.__P.frames, first: window.__U.first }));
  const rows = r.long.filter((l) => l[0] < r.reveal && l[1] > 200).map(([s, d]) => {
    const f = r.frames.find((f) => f[0] < s + d && f[0] + f[2] > s);
    return { start: s, dur: d, frame: f || null, firstUsesBefore: r.first.filter((t) => t > s + d - 400 - d && t <= s + d).length };
  });
  fs.writeFileSync(out, JSON.stringify({ r, rows }));
  console.log(JSON.stringify({ reveal: r.reveal, framesBeforeReveal: r.frames.filter((f) => f[0] < r.reveal).length, longOver200: rows }));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
