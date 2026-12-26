// Differential: what does a solve read that differs between make(acoustic) and make(strat)+setGuitar(acoustic)? (harness)
const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2], { chars: ['devon'] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(() => {
    const H = window.H, M = window.M; const lines = []; const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const A5 = chords.find((c) => c.name === 'A5');
    const sum = (o, depth = 0) => { if (o == null) return String(o); if (typeof o === 'number') return o.toPrecision(9); if (typeof o === 'string' || typeof o === 'boolean') return String(o); if (o.isVector3 || o.isQuaternion) return o.toArray().map((x) => x.toPrecision(9)).join(','); if (ArrayBuffer.isView(o)) { let h = 0; for (let i = 0; i < o.length; i++) h = (h * 31 + Math.round(o[i] * 1e7)) % 1000000007; return `T${o.length}:${h}`; } if (Array.isArray(o)) return depth > 3 ? `A${o.length}` : '[' + o.map((x) => sum(x, depth + 1)).join('|') + ']'; if (o.isObject3D) return 'obj:' + o.name; if (typeof o === 'object') return depth > 3 ? '{..}' : '{' + Object.keys(o).sort().map((k) => k + '=' + sum(o[k], depth + 1)).join(';') + '}'; return typeof o; };
    const snap = (ctx) => { const fh = M.fh(ctx); const st = M.stance(ctx); const res = {}; for (const k of Object.keys(st)) res['stance.' + k] = sum(st[k]); const hand = fh.hand; for (const k of Object.keys(hand)) { if (k === 'fingers') hand.fingers.forEach((f, i) => { for (const kk of Object.keys(f)) res[`finger${i}.${kk}`] = sum(f[kk]); }); else if (k === 'thumb') { for (const kk of Object.keys(hand.thumb)) res[`thumb.${kk}`] = sum(hand.thumb[kk]); } else if (k === 'skin') { for (const kk of Object.keys(hand.skin)) res[`skin.${kk}`] = sum(hand.skin[kk]); } else res['hand.' + k] = sum(hand[k]); } const arm = fh.arm; for (const k of Object.keys(arm)) res['arm.' + k] = sum(arm[k]); fh.reach.forEach((t, i) => { res['reach' + i] = sum(t); }); res.thumbReach = sum(fh.thumbReach); res.spec = sum(ctx.spec); res.specSame = String(ctx.spec === H.assets.allGuitars.get('acoustic').spec); return res; };
    const a = M.make('devon', 'acoustic'); a.gc.triggerStrum('down', chords[0].frets); M.step(a, 2);
    const d = M.make('devon', 'strat'); M.setGuitar(d, 'acoustic'); d.gc.triggerStrum('down', chords[0].frets); M.step(d, 2);
    const sa = snap(a), sd = snap(d); let n = 0; for (const k of Object.keys(sa)) { if (sa[k] !== sd[k]) { n++; lines.push(`DIFF ${k}: ${sa[k].slice(0, 160)} <> ${sd[k].slice(0, 160)}`); } } lines.push(`${Object.keys(sa).length} fields compared, ${n} differ`);
    const w = (p) => p.wrist.toArray().map((x) => (x * 1000).toFixed(2)).join(','); const f = H.FH.fingeringOn(a.spec, A5.frets);
    lines.push('solve a: ' + w(M.fh(a).solve(M.stance(a), f, 3)) + ' | solve d: ' + w(M.fh(d).solve(M.stance(d), f, 3)) + ' | a hand with d stance: ' + w(M.fh(a).solve(M.stance(d), f, 3)) + ' | d hand with a stance: ' + w(M.fh(d).solve(M.stance(a), f, 3)));
    return lines;
  });
  console.log(out.join('\n').slice(0, 5000)); console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
