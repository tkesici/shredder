const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors, bootMs } = await openHarness(+process.argv[2] || 5181);
  await page.addScriptTag({ path: __dirname + '/geo_page.js' });
  const ids = (process.argv[3] || 'strat,sunburst,ibanez,acoustic,12string,classical,bass').split(',');
  for (const id of ids) {
    const r = await page.evaluate((id) => {
      const H = window.H, G = window.G; const g = H.assets.allGuitars.get(id); const s = g.spec; const out = { id };
      const c = s.neckCenterY;
      const caster = G.buildColumnCaster(g.root, { x0: s.fretboardEndX - 0.02, x1: s.nutX + 0.03, y0: c - 0.05, y1: c + 0.05, cell: 0.002 });
      out.tris = caster.triCount;
      const span = (x) => G.lerp(s.stringSpanNut, s.stringSpanBridge, (s.nutX - x) / s.scaleLength);
      const courses = s.stringCount > 6 ? 6 : s.stringCount;
      // top profile along lines between courses
      const step = 0.00025; const lines = [];
      for (let k = 0; k < courses - 1; k++) {
        const prof = [];
        for (let x = s.nutX + 0.02; x > s.fretboardEndX - 0.005; x -= step) {
          const y = c + (0.5 - (k + 0.5) / (courses - 1)) * span(x);
          const hits = caster.cast(x, y); prof.push(hits.length ? hits[hits.length - 1] : NaN);
        }
        lines.push(prof);
      }
      // median across lines
      const n = lines[0].length; const top = new Float64Array(n);
      for (let i = 0; i < n; i++) { const v = lines.map((l) => l[i]).filter((z) => !Number.isNaN(z)).sort((a, b) => a - b); top[i] = v.length ? v[Math.floor(v.length / 2)] : NaN; }
      const xs = (i) => s.nutX + 0.02 - i * step;
      // board baseline: running minimum over +-6mm window; bumps = top - baseline
      const bumps = []; const win = Math.round(0.006 / step);
      const base = new Float64Array(n);
      for (let i = 0; i < n; i++) { let mn = Infinity; for (let j = Math.max(0, i - win); j <= Math.min(n - 1, i + win); j++) if (top[j] < mn) mn = top[j]; base[i] = mn; }
      let i = 0;
      while (i < n) {
        if (top[i] - base[i] > 0.00035) { let j = i; let peak = i; while (j < n && top[j] - base[j] > 0.00035) { if (top[j] - base[j] > top[peak] - base[peak]) peak = j; j++; }
          bumps.push({ x0: xs(i), x1: xs(j - 1), xc: (xs(i) + xs(j - 1)) / 2, h: top[peak] - base[peak], zTop: top[peak] }); i = j; } else i++;
      }
      out.bumps = bumps;
      out.boardZ = [0, 1, 3, 5, 7, 9, 12, 15].map((nf) => { const x = (G.fretX(s, nf) + G.fretX(s, nf + 1)) / 2; const k = Math.round((s.nutX + 0.02 - x) / step); return [nf + 0.5, +x.toFixed(4), +(base[k] * 1000).toFixed(2), +((G.lerp(s.fretboardZNut, s.fretboardZ12, (s.nutX - x) / (s.nutX - s.fret12X))) * 1000).toFixed(2)]; });
      // strings: scan across y at several x; report narrow peaks above board
      out.strings = [];
      for (const nf of [0.5, 5.5, 12.5]) {
        const x = (G.fretX(s, Math.floor(nf)) + G.fretX(s, Math.floor(nf) + 1)) / 2; const row = []; const dy = 0.0001;
        let prevZ = null; let cur = null;
        const kx = Math.round((s.nutX + 0.02 - x) / step); const bz = base[kx];
        for (let y = c + 0.04; y > c - 0.04; y -= dy) {
          const hits = caster.cast(x, y); const z = hits.length ? hits[hits.length - 1] : NaN;
          if (z - bz > 0.0008) { if (!cur) cur = { y0: y, y1: y, z: z }; cur.y1 = y; if (z > cur.z) cur.z = z; } else if (cur) { row.push(cur); cur = null; }
        }
        out.strings.push({ nf, x: +x.toFixed(4), boardZ: +(bz * 1000).toFixed(2), expectStringZ: +(G.lerp(s.stringZNut, s.stringZBridge, (s.nutX - x) / s.scaleLength) * 1000).toFixed(2), expectSpan: +(span(x) * 1000).toFixed(2), found: row.map((p) => ({ yc: +(((p.y0 + p.y1) / 2 - c) * 1000).toFixed(2), w: +((p.y0 - p.y1) * 1000).toFixed(2), zTop: +(p.z * 1000).toFixed(2) })) });
      }
      out.spec = { nutX: s.nutX, scale: s.scaleLength, c };
      out.expected = Array.from({ length: 16 }, (_, k) => +G.fretX(s, k).toFixed(5));
      return out;
    }, id);
    console.log('=====', r.id, 'tris', r.tris, JSON.stringify(r.spec));
    console.log('bumps along neck (x0..x1 mm, centre, height mm):');
    for (const b of r.bumps) {
      // nearest expected fret
      let best = 0; for (let k = 0; k < r.expected.length; k++) if (Math.abs(r.expected[k] - b.xc) < Math.abs(r.expected[best] - b.xc)) best = k;
      console.log(`   x ${(b.x1 * 1000).toFixed(2)}..${(b.x0 * 1000).toFixed(2)} c ${(b.xc * 1000).toFixed(2)} w ${((b.x0 - b.x1) * 1000).toFixed(2)} h ${(b.h * 1000).toFixed(2)}  nearest fret ${best} exp ${(r.expected[best] * 1000).toFixed(2)} d ${((b.xc - r.expected[best]) * 1000).toFixed(2)}`);
    }
    console.log('boardZ measured vs spec (fret+.5, x, measured, spec):', JSON.stringify(r.boardZ));
    for (const st of r.strings) console.log('  strings @fret', st.nf, 'x', st.x, 'boardZ', st.boardZ, 'expect stringZ(bottom)', st.expectStringZ, 'span', st.expectSpan, '\n     ', JSON.stringify(st.found));
  }
  if (errors.length) console.log(errors);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
