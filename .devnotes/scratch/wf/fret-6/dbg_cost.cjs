// Cost table of an idle finger's candidates (needs the temporary __idleDbg hook in hoverFinger). usage: node dbg_cost.cjs PORT char guitar chord finger(1-4)
const { openHarness } = require('./h.cjs');
(async () => {
  const [port, ch, g, name, fs] = [+process.argv[2], process.argv[3], process.argv[4], process.argv[5], +process.argv[6]];
  const { browser, page, errors } = await openHarness(port, { chars: [ch] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(({ ch, g, name, fs }) => { const H = window.H, M = window.M; const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const D = 180 / Math.PI;
    const ctx = M.make(ch, g); const c = chords.find((x) => x.name === name); const fh = M.fh(ctx); fh.announced = []; fh.announcedGroups = []; for (const m of fh.memories.values()) { m.held.clear(); m.prepared = 0; } fh.target = null; globalThis.__idleDbg = []; ctx.gc.triggerStrum('down', c.frets); M.step(ctx, 1); const rows = globalThis.__idleDbg.filter((r) => r.f === fs - 1); globalThis.__idleDbg = undefined;
    const r1 = (v) => v === undefined ? '' : (typeof v === 'number' ? (Math.abs(v) < 0.2 && v !== 0 ? (v * 1000).toFixed(1) + 'mm' : v.toFixed(2)) : String(v));
    return rows.map((r) => `sp ${(r.spread * D).toFixed(0)} mid ${(r.middle * D).toFixed(0)} opt ${r.option} kn ${(r.knuckle * D).toFixed(0)} ` + (r.rejected ? `REJ over ${r.overBoard} short ${(r.short * 1000).toFixed(1)} tipY ${(r.tipY * 1000).toFixed(0)} half ${(r.half * 1000).toFixed(0)}` : r.pruned !== undefined ? `pruned ${r.pruned.toFixed(2)} >= ${r.best.toFixed(2)}` : `clear ${Number.isFinite(r.clearance) ? (r.clearance * 1000).toFixed(1) : 'inf'} blocked ${(r.blocked * 1000).toFixed(1)} overlap ${(r.overlap * 1000).toFixed(1)} COST ${r.cost.toFixed(2)} (best ${r.best.toFixed(2)})`)); }, { ch, g, name, fs });
  console.log(out.join('\n')); console.log('errors:', errors.slice(0, 3).join(' | ') || 'none'); await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
