// Why an idle finger ends up bent back or beside the neck (harness). usage: node dbg_idle.cjs PORT char guitar chord:finger,chord:finger
const { openHarness } = require('./h.cjs');
(async () => {
  const port = +process.argv[2]; const ch = process.argv[3]; const g = process.argv[4]; const cases = process.argv[5].split(',').map((s) => s.split(':'));
  const { browser, page, errors } = await openHarness(port, { chars: [ch] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' }); await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(({ ch, g, cases }) => {
    const H = window.H, M = window.M, FG = H.FG; const lines = [];
    const chords = [...H.chords.CHORD_BANKS.open, ...H.chords.CHORD_BANKS.power]; const D = 180 / Math.PI;
    for (const [name, fs] of cases) { const f = +fs - 1; const ctx = M.make(ch, g); const sp = ctx.spec; const fh = M.fh(ctx); const c = chords.find((x) => x.name === name);
      ctx.gc.triggerStrum('down', c.frets); M.step(ctx, 1); const o = f * 4; const finger = fh.hand.fingers[f]; const chosen = Array.from(fh.angles.slice(o, o + 4)).map((a) => Math.round(a * D));
      fh.frameHand(); for (let d = 0; d < 4; d++) fh.computeDigit(fh.hand.fingers[d], d * 4);
      const parts = fh.hand.skin.parts; const perPart = () => { fh.poseSkin(finger.skinVertices); const pos = fh.skinPositions; const res = {}; for (const v of finger.skinVertices) { const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; if (x > sp.nutX || x < sp.fretboardEndX || Math.abs(y - sp.neckCenterY) > FG.neckHalfWidth(sp, x)) continue; if (z < FG.fretboardZ(sp, x, y) - 0.001) continue; const cl = z - FG.stringPlaneZ(sp, x) - 2 * fh.thickestString; const p = parts[v]; if (res[p] === undefined || cl < res[p]) res[p] = cl; } return Object.entries(res).map(([p, v]) => `part${p}:${(v * 1000).toFixed(1)}`).join(' '); };
      lines.push(`${ch}/${g}/${name} f${f + 1} chosen [${chosen}] goal fret ${fh.tasks[f].fret} course ${fh.tasks[f].course} | tasks ${fh.tasks.map((t) => t.kind).join('')}`);
      const keep = Array.from(fh.angles.slice(o, o + 4));
      const ev = (label) => { fh.computeDigit(finger, o); const cl = fh.skinClearance(sp, f); const dn = fh.skinDepthInNeck(sp, finger); const sm = fh.idleStringMiss(sp, f); const th = fh.tipHeight(sp, f); let ov = -9; if (f > 0) ov = Math.max(ov, fh.fingerOverlap(f, f - 1)); if (f < 3 && fh.tasks[f + 1].kind !== 0) ov = Math.max(ov, fh.fingerOverlap(f, f + 1)); const tip = fh.joints[f * 4 + 3];
        lines.push(`   ${label.padEnd(26)} angles [${Array.from(fh.angles.slice(o, o + 4)).map((a) => Math.round(a * D))}] skinClear ${(cl * 1000).toFixed(1)} inNeck ${(dn * 1000).toFixed(1)} stringMiss ${(sm * 1000).toFixed(1)} tipH ${(th * 1000).toFixed(1)} overlap ${(ov * 1000).toFixed(1)} tip y ${((tip.y - sp.neckCenterY) * 1000).toFixed(0)} (edge ${(-FG.neckHalfWidth(sp, tip.x) * 1000).toFixed(0)}) | ${perPart()}`); };
      ev('chosen');
      fh.reachFor(f, fh.toHand(fh.tasks[f].goal, fh.localGoal)); const ws = fh.angles[o], wm = Math.max(fh.angles[o + 2], 40 / D);
      for (const curl of [0, 60, 85]) for (const kn of [-15, 0, 15, 30, 45, 60]) { fh.angles[o] = ws; const mid = curl === 0 ? wm : curl / D; fh.angles[o + 2] = mid; fh.angles[o + 3] = Math.min(mid * 0.67, 75 / D); fh.angles[o + 1] = kn / D; ev(`waiting spread, curl ${curl || 'w'} kn ${kn}`); }
      fh.angles.set(keep, o);
    }
    return lines;
  }, { ch, g, cases });
  console.log(out.join('\n'));
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 3).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
