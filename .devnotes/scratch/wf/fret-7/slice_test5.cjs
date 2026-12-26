// How the grip searches fall among the frames of play (real page, the game's loop replaced by paced updates without rendering).
// usage: node slice_test.cjs PORT tag
const L = require('/tmp/claude-0/s/767637191183/scratchpad/wf/fret-7/lib5.cjs');
(async () => {
  const port = +process.argv[2]; const tag = process.argv[3] || 'now';
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 2500 });
  const res = await page.evaluate(async () => {
    const sh = window.__shredder; const s = sh.stageScene; cancelAnimationFrame(s.animFrameId); s.running = false;
    const mod = await import('/src/theory/chords.ts'); const chords = [...mod.CHORD_BANKS.open, ...mod.CHORD_BANKS.power];
    const hands = () => [s.guitarist.hold.frettingHand, s.bassistHold && s.bassistHold.frettingHand].filter(Boolean);
    let spent = 0; const patch = () => { for (const h of hands()) { if (h.__timed) continue; h.__timed = true; const name = h.searchFor ? 'searchFor' : 'solve'; const orig = h[name].bind(h); h[name] = (...a) => { const t = performance.now(); h.__depth = (h.__depth || 0) + 1; try { return orig(...a); } finally { if (--h.__depth === 0) spent += performance.now() - t; } }; } };
    const sleepTo = (t) => new Promise((r) => setTimeout(r, Math.max(0, t - performance.now())));
    const lead = () => s.guitarist.hold.frettingHand;
    const prepared = (h) => { for (const m of h.memories.values()) { if (m.announcement === h.announcement && m.prepared < h.announced.length) return false; } return true; };
    const leadReady = () => { const h = lead(); const st = [...s.guitarist.hold.stances.get(s.guitarist.guitarSpec).values()][0]; const m = h.memories.get(st); if (!m) return false; let n = 0; for (const f of h.announced) if (f.placements.length === 0 || m.held.has(f)) n++; return n === h.announced.length; };
    // runs paced frames until `until()` or `max`; returns per-frame search ms and update ms
    const run = async (max, until) => { const rows = []; let next = performance.now(); for (let i = 0; i < max; i++) { patch(); spent = 0; const t = performance.now(); s.update(1 / 60); rows.push([+(spent).toFixed(2), +(performance.now() - t).toFixed(2)]); if (until && until(i)) break; next += 1000 / 60; await sleepTo(next); } return rows; };
    const stat = (rows, skip = 0) => { const a = rows.slice(skip).map((r) => r[0]).sort((x, y) => x - y); const u = rows.slice(skip).map((r) => r[1]).sort((x, y) => x - y); const q = (v, p) => v.length ? v[Math.min(v.length - 1, Math.floor(p * v.length))] : 0; return { frames: rows.length, searchMax: q(a, 1), searchP95: q(a, 0.95), searchMed: q(a, 0.5), framesOver4_5ms: a.filter((x) => x > 4.5).length, framesOver6ms: a.filter((x) => x > 6).length, updateMax: q(u, 1), updateP95: q(u, 0.95), first: rows.slice(0, 3).map((r) => r[0]) }; };
    const out = {};
    await run(600, () => leadReady() && hands().every(prepared));
    // A: guitar change, nothing played
    document.querySelector('[data-stage-guitar="acoustic"]').click(); await new Promise((r) => setTimeout(r, 300));
    let t0 = performance.now(); let leadAt = null; let rows = await run(1500, (i) => { if (leadAt === null && leadReady()) leadAt = [i, performance.now() - t0]; return leadAt !== null && hands().every(prepared); });
    out.A_guitar_change = Object.assign(stat(rows, 1), { leadChordsReadyAfter: leadAt && `${leadAt[0]} frames / ${(leadAt[1] / 1000).toFixed(2)} s`, allHandsReadyAfter: `${rows.length} frames / ${((performance.now() - t0) / 1000).toFixed(2)} s` });
    // B: a chord played before its turn (power bank, right after a guitar change)
    document.querySelector('[data-stage-guitar="sunburst"]').click(); await new Promise((r) => setTimeout(r, 300)); await run(3);
    const g5 = chords.find((c) => c.name === 'G5 (High)'); const before = lead().target; s.guitarist.triggerStrum('down', g5.frets); let shownAt = -1;
    rows = await run(60, (i) => { if (shownAt < 0 && lead().target !== before && lead().asked && lead().target) { const m = [...lead().memories.values()].find((mm) => mm.held.get(lead().asked) === lead().target); if (m) shownAt = i; } return shownAt >= 0 && i > shownAt + 2; });
    out.B_chord_before_its_turn = Object.assign(stat(rows), { handStartsMovingAfterFrames: shownAt });
    await run(1500, () => leadReady() && hands().every(prepared));
    // C: first entry into first person on this guitar
    document.querySelector('[data-cam="1"]').click(); rows = await run(40);
    out.C_first_person_entry = Object.assign(stat(rows), { updates: rows.slice(0, 14).map((r) => r[1]) });
    // D: playing all the time while everything is prepared: no search at all
    rows = []; for (let k = 0; k < 20; k++) { s.guitarist.triggerStrum('down', chords[k].frets); rows.push(...await run(8)); }
    out.D_playing_prepared = stat(rows);
    return out;
  });
  for (const [k, v] of Object.entries(res)) console.log(tag, k, JSON.stringify(v));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
