// Intrinsic overlap of each rig's fingers when they are simply held side by side (no chord): the same metric as measure_page.js.
const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page } = await openHarness(+process.argv[2] || 5181, {});
  for (const s of ['geo_page.js', 'fh_lib.js', 'measure_page.js']) await page.addScriptTag({ path: __dirname + '/' + s });
  const out = await page.evaluate(() => { const H = window.H, M = window.M, Q = window.Q; const res = {}; const D = Math.PI / 180;
    const overlapNow = (ctx) => { M.skin(ctx); const caps = Q.capsules(ctx); const tris = Q.digitTriangles(ctx); let worst = 0, pair = '';
      const seg = (p, a, b) => { const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z; const t = Math.max(0, Math.min(1, ((p[0] - a.x) * abx + (p[1] - a.y) * aby + (p[2] - a.z) * abz) / (abx * abx + aby * aby + abz * abz || 1e-12))); return Math.hypot(p[0] - a.x - abx * t, p[1] - a.y - aby * t, p[2] - a.z - abz * t); };
      for (const sk of ctx.skin) for (let i = 0; i < sk.verts.length; i++) { const sl = sk.slots[i]; if (sl > 11 || sl % 3 === 0) continue; const d = Math.floor(sl / 3); const p = [sk.pos[i * 3], sk.pos[i * 3 + 1], sk.pos[i * 3 + 2]];
        for (let o = 0; o < 4; o++) { if (o === d) continue; let near = false; for (let j = 0; j < 3; j++) { const cp = caps[o][j]; if (seg(p, cp.a, cp.b) < cp.r + 0.004) near = true; } if (!near) continue; const depth = Q.depthInTriangles(p, tris[o], caps[o][1]); if (depth > worst) { worst = depth; pair = M.DIGITS[d] + (sl % 3) + '>' + M.DIGITS[o]; } } }
      return [M.mm(worst), pair]; };
    for (const ch of ['alex', 'devon', 'chloe', 'maya']) { const ctx = M.make(ch, 'strat'); const fh = M.fh(ctx); M.step(ctx, 3); const r = {};
      for (const [name, kn, mid] of [['straight', 0, 0], ['curl30/60', 30, 60], ['curl45/80', 45, 80]]) { for (let f = 0; f < 4; f++) { fh.current.angles[f * 4] = 0; fh.current.angles[f * 4 + 1] = kn * D; fh.current.angles[f * 4 + 2] = mid * D; fh.current.angles[f * 4 + 3] = mid * 0.67 * D; } M.step(ctx, 1); r[name] = overlapNow(ctx); }
      // widths
      const hand = fh.hand; r.halfWidthsMm = hand.fingers.map((d) => d.halfWidths.map((w) => +(w * 1000).toFixed(1))); r.knuckleGapsMm = [0, 1, 2].map((f) => +(hand.fingers[f].base.distanceTo(hand.fingers[f + 1].base) * 1000).toFixed(1));
      res[ch] = r; }
    return res; });
  for (const [k, v] of Object.entries(out)) console.log(k, JSON.stringify(v));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
