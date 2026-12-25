// Geometry of the fretting arm's reach, per character and guitar, in both contexts.  node probe_reach.cjs PORT chars(csv) [guitars csv]
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const port = +process.argv[2]; const chars = (process.argv[3] || 'alex').split(','); const guitars = (process.argv[4] || 'strat,sunburst,ibanez,acoustic,12string,classical,bass').split(',');
  for (const char of chars) {
    const { browser, page, errors } = await L.open(port);
    await L.enterStage(page, { char, guitar: 'strat', cam: 2, settleMs: 800 });
    await page.addScriptTag({ path: '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-1-review/rv_page.js' });
    await page.evaluate(() => window.RV.init());
    const rows = await page.evaluate(async ({ guitars }) => {
      const RV = window.RV, T = RV.THREE, FG = RV.FG; const out = [];
      const chords = RV.chordList().filter((c) => ['F', 'F5', 'B7', 'A', 'C', 'G', 'D5', 'G5 (High)'].includes(c.name));
      for (const kind of ['lead', 'pov']) {
        RV.setCam(kind === 'pov' ? 1 : 2); RV.step(3);
        for (const g of guitars) {
          RV.setGuitar(g); RV.step(2);
          const ctx = RV.ctx(kind); const spec = ctx.spec; const fh = ctx.fh;
          let top = ctx.mount; while (top.parent) top = top.parent; top.updateMatrixWorld(true);
          const Ginv = ctx.mount.matrixWorld.clone().invert();
          const bone = (n) => { let b = null; ctx.model.traverse((o) => { if (o.isBone && o.name === n && !b) b = o; }); return b.getWorldPosition(new T.Vector3()).applyMatrix4(Ginv); };
          const Sh = bone('LeftArm'); const len = fh.upperLength + fh.foreLength;
          const x1 = FG.fretWireX(spec, 1), x0 = spec.nutX; const hw = FG.neckHalfWidth(spec, x1);
          const N = new T.Vector3(x0, spec.neckCenterY, spec.fretboardZNut); const F1 = new T.Vector3(x1 + 0.3 * (x0 - x1), spec.neckCenterY - hw, FG.fretboardZ(spec, x1, spec.neckCenterY));
          const rec = { kind, g, armLen: +len.toFixed(4), shoulder: Sh.toArray().map((v) => +v.toFixed(3)), nutShare: +(Sh.distanceTo(N) / len).toFixed(3), f1Share: +(Sh.distanceTo(F1) / len).toFixed(3), chords: {} };
          for (const c of chords) {
            RV.s.triggerGuitarHit('down', c.frets); RV.step(24);
            const W = fh.current.wrist; const f = ctx.fingering(); const lo = Math.min(...f.placements.map((p) => p.fret));
            const xr = FG.fretWireX(spec, lo); const hwr = FG.neckHalfWidth(spec, xr);
            rec.chords[c.name] = { share: +(Sh.distanceTo(W) / len).toFixed(3), rel: [W.x - xr, W.y - (spec.neckCenterY - hwr), W.z - FG.fretboardZ(spec, xr, spec.neckCenterY)].map((v) => Math.round(v * 1000)) };
          }
          out.push(rec);
        }
      }
      return out;
    }, { guitars });
    for (const r of rows) console.log(char.padEnd(6), r.kind.padEnd(4), r.g.padEnd(9), 'arm', r.armLen, 'sh', JSON.stringify(r.shoulder), 'nut', r.nutShare, 'f1', r.f1Share, Object.entries(r.chords).map(([k, v]) => `${k}:${v.share}[${v.rel.join(',')}]`).join(' '));
    if (errors.length) console.log(errors.filter((e) => !/404/.test(e)).slice(0, 3));
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
