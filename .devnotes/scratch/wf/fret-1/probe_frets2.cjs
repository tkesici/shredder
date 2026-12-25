// De-trended fret/string detection for the three scanned guitars, plus texture luminance along the neck.
const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181, { chars: ['alex'] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' });
  const ids = (process.argv[3] || 'sunburst,ibanez,bass').split(',');
  for (const id of ids) {
    const r = await page.evaluate((id) => {
      const H = window.H, G = window.G, T = H.THREE; const g = H.assets.allGuitars.get(id); const s = g.spec; const out = { id };
      const c = s.neckCenterY;
      const names = []; g.root.traverse((m) => { if (m.isMesh) names.push(m.name); }); out.names = names;
      // per-mesh casters
      const region = { x0: s.fretboardEndX - 0.03, x1: s.nutX + 0.03, y0: c - 0.05, y1: c + 0.05, cell: 0.002 };
      const all = G.buildColumnCaster(g.root, region);
      const step = 0.00025;
      const bridgeT = (x) => (s.nutX - x) / (s.nutX - s.bridgeX);
      const span = (x) => G.lerp(s.stringSpanNut, s.stringSpanBridge, bridgeT(x));
      const courses = s.stringCount > 6 ? 6 : s.stringCount;
      // top profile between courses k and k+1, de-trended by a robust local line (median of top over +-10mm minus...)
      const xs = []; for (let x = s.nutX + 0.02; x > s.fretboardEndX - 0.01; x -= step) xs.push(x);
      const lines = [];
      for (let k = 0; k < courses - 1; k++) lines.push(xs.map((x) => { const y = c + (0.5 - (k + 0.5) / (courses - 1)) * span(x); const h = all.cast(x, y); return h.length ? h[h.length - 1] : NaN; }));
      const n = xs.length; const top = new Float64Array(n);
      for (let i = 0; i < n; i++) { const v = lines.map((l) => l[i]).filter((z) => !Number.isNaN(z)).sort((a, b) => a - b); top[i] = v.length ? v[Math.floor(v.length / 2)] : NaN; }
      // de-trend: baseline = lower envelope via local 20th percentile over +-9 mm after removing global linear fit
      let sx = 0, sz = 0, sxx = 0, sxz = 0, m = 0;
      for (let i = 0; i < n; i++) { if (xs[i] > s.nutX - 0.004 || Number.isNaN(top[i])) continue; sx += xs[i]; sz += top[i]; sxx += xs[i] * xs[i]; sxz += xs[i] * top[i]; m++; }
      const slope = (m * sxz - sx * sz) / (m * sxx - sx * sx), icpt = (sz - slope * sx) / m;
      const res = Array.from(top, (z, i) => z - (icpt + slope * xs[i]));
      const win = Math.round(0.009 / step); const base = new Float64Array(n);
      for (let i = 0; i < n; i++) { const w = []; for (let j = Math.max(0, i - win); j <= Math.min(n - 1, i + win); j++) if (!Number.isNaN(res[j])) w.push(res[j]); w.sort((a, b) => a - b); base[i] = w.length ? w[Math.floor(w.length * 0.2)] : NaN; }
      const bumps = []; let i = 0; const TH = 0.0004;
      while (i < n) { if (res[i] - base[i] > TH) { let j = i, pk = i; while (j < n && res[j] - base[j] > TH) { if (res[j] - base[j] > res[pk] - base[pk]) pk = j; j++; } bumps.push({ x0: xs[i], x1: xs[j - 1], h: res[pk] - base[pk], zTop: top[pk] }); i = j; } else i++; }
      out.slope = slope; out.bumps = bumps.map((b) => ({ c: (b.x0 + b.x1) / 2, w: b.x0 - b.x1, h: b.h, zTop: b.zTop }));
      out.boardAt = [0.5, 2.5, 4.5, 6.5, 8.5, 11.5, 14.5].map((nf) => { const x = (G.fretX(s, Math.floor(nf)) + G.fretX(s, Math.floor(nf) + 1)) / 2; const k = Math.round((s.nutX + 0.02 - x) / step); return [nf, +(x * 1000).toFixed(1), +((base[k] + icpt + slope * xs[k]) * 1000).toFixed(2), +(G.lerp(s.fretboardZNut, s.fretboardZ12, (s.nutX - x) / (s.nutX - s.fret12X)) * 1000).toFixed(2)]; });
      // strings: across-y scan at several x (mid fret spaces), top z minus board (min of row within the board width)
      out.strings = [];
      for (const nf of [0.5, 2.5, 5.5, 9.5, 12.5]) {
        const x = (G.fretX(s, Math.floor(nf)) + G.fretX(s, Math.floor(nf) + 1)) / 2; const dy = 0.0001; const row = [];
        for (let y = c + 0.04; y > c - 0.04; y -= dy) { const h = all.cast(x, y); row.push([y, h.length ? h[h.length - 1] : NaN, h.length]); }
        const inner = row.filter((r) => Math.abs(r[0] - c) < span(x) / 2 + 0.002 && !Number.isNaN(r[1])).map((r) => r[1]).sort((a, b) => a - b);
        const bz = inner[Math.floor(inner.length * 0.15)];
        const found = []; let cur = null;
        for (const [y, z] of row) { if (z - bz > 0.0007) { if (!cur) cur = { y0: y, y1: y, z }; cur.y1 = y; if (z > cur.z) cur.z = z; } else if (cur) { found.push(cur); cur = null; } }
        const hw = G.lerp(s.neckHalfWidthNut, s.neckHalfWidth12, (s.nutX - x) / (s.nutX - s.fret12X));
        // board edges: first/last y where a hit exists near board height
        const onBoard = row.filter((r) => !Number.isNaN(r[1]) && r[1] > bz - 0.004);
        out.strings.push({ nf, x: +(x * 1000).toFixed(1), boardZ: +(bz * 1000).toFixed(2), specStringBottom: +(G.lerp(s.stringZNut, s.stringZBridge, bridgeT(x)) * 1000).toFixed(2), specSpan: +(span(x) * 1000).toFixed(2), specHalfWidth: +(hw * 1000).toFixed(2), edgeY: [+((onBoard[0][0] - c) * 1000).toFixed(2), +((onBoard[onBoard.length - 1][0] - c) * 1000).toFixed(2)],
          found: found.map((p) => ({ yc: +(((p.y0 + p.y1) / 2 - c) * 1000).toFixed(2), w: +((p.y0 - p.y1) * 1000).toFixed(2), zTop: +(p.z * 1000).toFixed(2) })) });
      }
      out.expected = Array.from({ length: 25 }, (_, k) => +(G.fretX(s, k) * 1000).toFixed(2));
      out.spec = { nutX: s.nutX, bridgeX: s.bridgeX, scale: s.scaleLength, fretCount: s.fretCount, endX: s.fretboardEndX };
      // texture luminance along the centre line between the two middle courses (uv lookup of the topmost triangle)
      const lum = [];
      try {
        const ray = new T.Raycaster(); const mid = c + (courses % 2 === 0 ? 0 : 0.5 / (courses - 1)) * 0; const meshes = []; g.root.traverse((mm) => { if (mm.isMesh) meshes.push(mm); });
        const canv = new Map();
        const sample = (mat, uv) => { const tex = mat.map; if (!tex || !tex.image) return null; let cv = canv.get(tex); if (!cv) { const cnv = document.createElement('canvas'); cnv.width = tex.image.width; cnv.height = tex.image.height; const cx = cnv.getContext('2d', { willReadFrequently: true }); cx.drawImage(tex.image, 0, 0); cv = { cx, w: cnv.width, h: cnv.height, data: cx.getImageData(0, 0, cnv.width, cnv.height).data, flipY: tex.flipY }; canv.set(tex, cv); }
          const u = ((uv.x % 1) + 1) % 1, v = ((uv.y % 1) + 1) % 1; const px = Math.min(cv.w - 1, Math.floor(u * cv.w)), py = Math.min(cv.h - 1, Math.floor((cv.flipY ? 1 - v : v) * cv.h)); const o = (py * cv.w + px) * 4; return (0.299 * cv.data[o] + 0.587 * cv.data[o + 1] + 0.114 * cv.data[o + 2]) / 255; };
        const yLines = courses === 4 ? [c + span(s.nutX) * 0.0] : [c];
        for (let x = s.nutX + 0.01; x > s.fretboardEndX - 0.005; x -= 0.0005) {
          const vals = [];
          for (const dyf of [-0.33, 0, 0.33]) { const y = c + dyf * (span(x) / (courses - 1)) + (courses % 2 === 0 ? 0 : 0); const yy = courses % 2 === 0 ? y : y + 0.5 * span(x) / (courses - 1);
            ray.set(new T.Vector3(x, yy, 0.3), new T.Vector3(0, 0, -1)); const hit = ray.intersectObjects(meshes, false)[0]; if (hit && hit.uv) { const mat = Array.isArray(hit.object.material) ? hit.object.material[hit.face.materialIndex || 0] : hit.object.material; const l = sample(mat, hit.uv); if (l !== null) vals.push(l); } }
          lum.push([+(x * 1000).toFixed(2), vals.length ? +(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(3) : null]);
        }
      } catch (e) { out.lumErr = String(e); }
      out.lum = lum;
      return out;
    }, id);
    console.log('=====', r.id, JSON.stringify(r.spec), 'meshes', r.names.join(','), 'slope', r.slope.toFixed(4));
    console.log('fret bumps (centre mm, width, height) vs nearest expected:');
    for (const b of r.bumps) { let best = 0; for (let k = 0; k < r.expected.length; k++) if (Math.abs(r.expected[k] - b.c * 1000) < Math.abs(r.expected[best] - b.c * 1000)) best = k;
      console.log(`   c ${(b.c * 1000).toFixed(2)} w ${(b.w * 1000).toFixed(2)} h ${(b.h * 1000).toFixed(2)} zTop ${(b.zTop * 1000).toFixed(2)}  fret ${best} exp ${r.expected[best].toFixed(2)} d ${(b.c * 1000 - r.expected[best]).toFixed(2)}`); }
    console.log('board z (fret+.5, x, measured, spec):', JSON.stringify(r.boardAt));
    for (const st of r.strings) console.log('  strings @', st.nf, 'x', st.x, 'boardZ', st.boardZ, 'specStringBottom', st.specStringBottom, 'specSpan', st.specSpan, 'specHalfW', st.specHalfWidth, 'edges', JSON.stringify(st.edgeY), '\n     ', JSON.stringify(st.found));
    // luminance: detect narrow bright/dark extrema
    if (r.lumErr) console.log('lumErr', r.lumErr);
    const L = r.lum.filter((p) => p[1] !== null); const peaks = [];
    for (let i = 6; i < L.length - 6; i++) { let loc = 0; for (let j = i - 6; j <= i + 6; j++) loc += L[j][1]; loc /= 13; const d = L[i][1] - loc; if (Math.abs(d) > 0.06 && Math.abs(d) >= Math.max(...[-2, -1, 1, 2].map((o) => Math.abs(L[i + o][1] - loc)))) peaks.push([L[i][0], +d.toFixed(2)]); }
    console.log('texture luminance extrema along centre (x mm, delta):', JSON.stringify(peaks));
    console.log('expected frets:', JSON.stringify(r.expected));
  }
  if (errors.length) console.log(errors);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
