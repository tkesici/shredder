// Compares FretboardGeometry (spec-derived) against the guitar meshes: frets, strings, board, neck back.
const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181, { chars: ['alex'] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' });
  const ids = (process.argv[3] || 'strat,sunburst,ibanez,acoustic,12string,classical,bass').split(',');
  for (const id of ids) {
    const r = await page.evaluate((id) => {
      const H = window.H, G = window.G, FG = H.FG; const g = H.assets.allGuitars.get(id); const s = g.spec; const out = { id }; const c = s.neckCenterY; const mm = (v) => +(v * 1000).toFixed(2);
      const all = G.buildColumnCaster(g.root, { x0: s.fretboardEndX - 0.03, x1: s.nutX + 0.03, y0: c - 0.06, y1: c + 0.06, cell: 0.002 });
      const top = (x, y) => { const h = all.cast(x, y); return h.length ? h[h.length - 1] : NaN; }; const bot = (x, y) => { const h = all.cast(x, y); return h.length ? h[0] : NaN; };
      const courses = FG.courseCount(s);
      // frets: bump detection after removing the spec board line; lines between courses
      const step = 0.0002; const xs = []; for (let x = s.nutX - 0.012; x > s.fretboardEndX + 0.004; x -= step) xs.push(x);
      const prof = xs.map((x) => { const v = []; for (let k = 0; k < courses - 1; k++) { const y = (FG.courseY(s, k, x) + FG.courseY(s, k + 1, x)) / 2; const z = top(x, y) - FG.fretboardZ(s, x, y); if (!Number.isNaN(z)) v.push(z); } v.sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : NaN; });
      const bumps = []; let i = 0; const TH = Math.max(0.0004, s.fretHeight * 0.5);
      while (i < xs.length) { if (prof[i] > TH) { let j = i, pk = i; while (j < xs.length && prof[j] > TH) { if (prof[j] > prof[pk]) pk = j; j++; } if (xs[i] - xs[j - 1] < 0.004) bumps.push({ c: (xs[i] + xs[j - 1]) / 2, h: prof[pk] }); i = j; } else i++; }
      const fretErr = []; for (const b of bumps) { let best = 1; for (let n = 1; n <= s.fretCount; n++) if (Math.abs(FG.fretWireX(s, n) - b.c) < Math.abs(FG.fretWireX(s, best) - b.c)) best = n; fretErr.push([best, mm(b.c - FG.fretWireX(s, best)), mm(b.h)]); }
      out.frets = { found: bumps.length, maxErr: fretErr.length ? Math.max(...fretErr.map((e) => Math.abs(e[1]))) : null, meanH: fretErr.length ? +(fretErr.reduce((a, e) => a + e[2], 0) / fretErr.length).toFixed(2) : null, specH: mm(s.fretHeight), worst: fretErr.slice().sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3) };
      // board z between courses at mid fret spaces (median error), and edge
      const be = []; for (const nf of [0.5, 2.5, 4.5, 6.5, 8.5, 11.5]) { const x = (FG.fretWireX(s, Math.floor(nf)) + FG.fretWireX(s, Math.floor(nf) + 1)) / 2; for (let k = 0; k < courses - 1; k++) { const y = (FG.courseY(s, k, x) + FG.courseY(s, k + 1, x)) / 2; be.push(mm(top(x, y) - FG.fretboardZ(s, x, y))); } }
      out.boardErr = { min: Math.min(...be), max: Math.max(...be) };
      // strings: across-y scan at mid fret spaces: peaks of (top - spec board) near each course
      const se = []; const ze = [];
      for (const nf of [0.5, 2.5, 5.5, 8.5, 11.5]) { const x = (FG.fretWireX(s, Math.floor(nf)) + FG.fretWireX(s, Math.floor(nf) + 1)) / 2;
        for (let k = 0; k < courses; k++) { const yc = FG.courseY(s, k, x); let bestZ = -Infinity, sy = 0, sw = 0; const zTopSpec = FG.openStringTopZ(s, k, x);
          for (let d = -0.0035; d <= 0.0035; d += 0.00005) { const z = top(x, yc + d); if (z > bestZ) bestZ = z; }
          for (let d = -0.0035; d <= 0.0035; d += 0.00005) { const z = top(x, yc + d); if (z > bestZ - 0.00012) { sy += d; sw++; } }
          se.push(mm(sy / sw)); ze.push(mm(bestZ - zTopSpec)); } }
      out.stringY = { maxAbs: Math.max(...se.map(Math.abs)), all: se }; out.stringTopZ = { min: Math.min(...ze), max: Math.max(...ze) };
      // neck back: mesh bottom vs FG.neckBackZ at several stations and t
      const bk = []; for (const nf of [1.5, 3.5, 5.5, 8.5]) { const x = (FG.fretWireX(s, Math.floor(nf)) + FG.fretWireX(s, Math.floor(nf) + 1)) / 2; const hw = FG.neckHalfWidth(s, x); const row = [nf]; for (const t of [-0.6, -0.3, 0, 0.3, 0.6, 0.8]) row.push(mm(bot(x, c + t * hw) - FG.neckBackZ(s, x, c + t * hw))); bk.push(row); }
      out.back = bk; out.profile = Array.from(s.neckBackProfile).map((v) => +v.toFixed(3));
      out.spec = { nutX: mm(s.nutX), scale: mm(s.scaleLength), bridgeX: mm(s.bridgeX), fret12X: mm(s.fret12X), spans: [mm(s.stringSpanNut), mm(s.stringSpanBridge)], strZ: [mm(s.stringZNut), mm(s.stringZBridge), mm(s.stringZ)], fbZ: [mm(s.fretboardZNut), mm(s.fretboardZ12)], crown: mm(s.fretboardCrown), radii: Array.from(s.stringRadii).map(mm), hw: [mm(s.neckHalfWidthNut), mm(s.neckHalfWidth12)], back: [mm(s.neckBackZNut), mm(s.neckBackZ), mm(s.neckBackZ12)] };
      return out;
    }, id);
    console.log('=====', r.id, JSON.stringify(r.spec));
    console.log('  frets', JSON.stringify(r.frets), ' boardErr(mesh-spec)', JSON.stringify(r.boardErr));
    console.log('  stringY err maxAbs', r.stringY.maxAbs, JSON.stringify(r.stringY.all), ' stringTopZ(mesh-spec)', JSON.stringify(r.stringTopZ));
    console.log('  back(mesh-model) rows [fret, t=-.6,-.3,0,.3,.6,.8]', JSON.stringify(r.back), 'profile', JSON.stringify(r.profile));
  }
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
