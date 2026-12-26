// node firstuse.cjs <url> <out.json> — which program meets the GPU for the first time in which warm batch, and what it costs (frames held)
const { chromium } = require('playwright');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const [url, out] = process.argv.slice(2);
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.addInitScript(`window.__probeOpts = ${JSON.stringify({ noSpinner: true })};`);
  await page.addInitScript({ path: __dirname + '/probe.js' });
  await page.addInitScript(() => {
    const G = WebGL2RenderingContext.prototype; const F = (window.__F = { fences: [], open: new Map(), first: new Map(), draws: [] });
    const fs = G.fenceSync; G.fenceSync = function (...a) { const f = fs.apply(this, a); if (f) F.open.set(f, [performance.now(), 0]); return f; };
    const cw = G.clientWaitSync; G.clientWaitSync = function (f, ...a) { const r = cw.call(this, f, ...a); const o = F.open.get(f); if (o) { o[1]++; if (r !== this.TIMEOUT_EXPIRED) { F.fences.push([+o[0].toFixed(1), +(performance.now() - o[0]).toFixed(1)]); F.open.delete(f); } } return r; };
    let cur = null; const up = G.useProgram; G.useProgram = function (p) { cur = p; return up.call(this, p); };
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) {
      const orig = G[name]; G[name] = function (...a) { if (cur && !F.first.has(cur)) F.first.set(cur, performance.now()); return orig.apply(this, a); };
    }
  });
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__P && window.__P.reveal !== null && window.__shredder, null, { timeout: 400000, polling: 100 });
  const r = await page.evaluate(() => {
    const F = window.__F; const s = window.__shredder.stageScene; const ren = s.engine.renderer;
    const users = new Map();
    const eff = (o) => { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; };
    const path = (o) => { const p = []; for (let n = o; n && p.length < 4; n = n.parent) p.push(n.name || n.type); return p.join('<'); };
    s.scene.traverse((o) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { const pr = ren.properties.get(m); const ids = new Set(); if (pr.currentProgram) ids.add(pr.currentProgram.id); if (pr.programs) for (const p of pr.programs.values()) ids.add(p.id); for (const id of ids) { if (!users.has(id)) users.set(id, []); users.get(id).push([path(o), m.type + ':' + (m.name || ''), eff(o), !!o.isSkinnedMesh, !!o.isInstancedMesh]); } } });
    const programs = ren.info.programs.map((p) => ({ id: p.id, name: p.name, type: p.type, used: p.usedTimes, first: F.first.has(p.program) ? +F.first.get(p.program).toFixed(1) : null, keyLen: p.cacheKey.length, users: (users.get(p.id) || []) }));
    return { reveal: window.__P.reveal, fences: F.fences, programs, marks: performance.getEntriesByType('mark').map((m) => [m.name, Math.round(m.startTime)]) };
  });
  require('fs').writeFileSync(out, JSON.stringify(r));
  // each fence closes the batch issued just before it
  const fences = r.fences.slice().sort((a, b) => a[0] - b[0]);
  const rows = fences.map((f) => ({ at: f[0], wait: f[1], progs: [] }));
  for (const p of r.programs) { if (p.first === null) continue; const row = rows.find((x) => x.at >= p.first); if (row) row.progs.push(p); }
  console.log('marks', JSON.stringify(r.marks), 'reveal', Math.round(r.reveal));
  let sumFirst = 0; let nFirst = 0;
  for (const row of rows) { if (row.progs.length === 0 && row.wait < 30) continue; if (row.progs.length) { sumFirst += row.wait; nFirst++; }
    console.log(String(Math.round(row.at)).padStart(6), String(row.wait).padStart(7), row.progs.map((p) => { const vis = p.users.filter((u) => u[2]).length; const u = p.users[0]; return `#${p.id} ${p.name || p.type} users ${p.users.length} (shown ${vis})${u ? ' e.g. ' + u[0] + ' [' + u[1] + ']' : ''}`; }).join(' || ')); }
  console.log('batches with a first use', nFirst, 'sum of their waits', Math.round(sumFirst));
  console.log('never drawn before the reveal:', r.programs.filter((p) => p.first === null).map((p) => `#${p.id} ${p.name || p.type}`).join(', '));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
