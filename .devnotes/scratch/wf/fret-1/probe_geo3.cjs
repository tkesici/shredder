// Full neck survey of the scanned guitars: fret fit, board z + crown, strings (y, z, width along x), saddle kink, back profile.
const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181, { chars: ['alex'] });
  await page.addScriptTag({ path: __dirname + '/geo_page.js' });
  const ids = (process.argv[3] || 'sunburst,ibanez,bass').split(',');
  for (const id of ids) {
    const r = await page.evaluate((id) => {
      const H = window.H, G = window.G, T = H.THREE; const g = H.assets.allGuitars.get(id); const s = g.spec; const out = { id };
      const c = s.neckCenterY; const f2 = (v) => +(v * 1000).toFixed(2);
      const region = { x0: s.bridgeX - 0.03, x1: s.nutX + 0.03, y0: c - 0.06, y1: c + 0.06, cell: 0.002 };
      const all = G.buildColumnCaster(g.root, region);
      const top = (x, y) => { const h = all.cast(x, y); return h.length ? h[h.length - 1] : NaN; };
      const bot = (x, y) => { const h = all.cast(x, y); return h.length ? h[0] : NaN; };
      const courses = s.stringCount > 6 ? 6 : s.stringCount;
      const tB = (x) => (s.nutX - x) / (s.nutX - s.bridgeX);
      const span = (x) => G.lerp(s.stringSpanNut, s.stringSpanBridge, tB(x));
      const hwAt = (x) => G.lerp(s.neckHalfWidthNut, s.neckHalfWidth12, (s.nutX - x) / (s.nutX - s.fret12X));
      // --- texture sampler
      const meshes = []; g.root.traverse((mm) => { if (mm.isMesh) meshes.push(mm); });
      const ray = new T.Raycaster(); const canv = new Map();
      const lumAt = (x, y) => { ray.set(new T.Vector3(x, y, 0.3), new T.Vector3(0, 0, -1)); const hit = ray.intersectObjects(meshes, false)[0]; if (!hit || !hit.uv) return null; const mat = Array.isArray(hit.object.material) ? hit.object.material[hit.face.materialIndex || 0] : hit.object.material; const tex = mat.map; if (!tex || !tex.image) return null; let cv = canv.get(tex); if (!cv) { const cnv = document.createElement('canvas'); cnv.width = tex.image.width; cnv.height = tex.image.height; const cx = cnv.getContext('2d', { willReadFrequently: true }); cx.drawImage(tex.image, 0, 0); cv = { w: cnv.width, h: cnv.height, data: cx.getImageData(0, 0, cnv.width, cnv.height).data, flipY: tex.flipY }; canv.set(tex, cv); }
        const u = ((hit.uv.x % 1) + 1) % 1, v = ((hit.uv.y % 1) + 1) % 1; const px = Math.min(cv.w - 1, Math.floor(u * cv.w)), py = Math.min(cv.h - 1, Math.floor((cv.flipY ? 1 - v : v) * cv.h)); const o = (py * cv.w + px) * 4; return { l: (0.299 * cv.data[o] + 0.587 * cv.data[o + 1] + 0.114 * cv.data[o + 2]) / 255, z: hit.point.z }; };
      // --- strings by geometry: across-y scans, peaks above the local board
      const stringRows = []; const stations = [];
      for (let k = 0; k <= 24; k++) stations.push(s.nutX - 0.012 - (s.nutX - s.bridgeX - 0.004) * (k / 24));
      for (const x of stations) {
        const dy = 0.0001; const row = [];
        for (let y = c + 0.045; y > c - 0.045; y -= dy) row.push([y, top(x, y)]);
        const inner = row.filter((r) => Math.abs(r[0] - c) < span(x) / 2 + 0.004 && !Number.isNaN(r[1])).map((r) => r[1]).sort((a, b) => a - b);
        const bz = inner[Math.floor(inner.length * 0.15)];
        const found = []; let cur = null;
        for (const [y, z] of row) { if (z - bz > 0.0006) { if (!cur) cur = { y0: y, y1: y, z, n: 0, sy: 0 }; cur.y1 = y; if (z > cur.z) cur.z = z; } else if (cur) { found.push(cur); cur = null; } }
        stringRows.push({ x: f2(x), bz: f2(bz), found: found.filter((p) => p.y0 - p.y1 < 0.004).map((p) => [f2((p.y0 + p.y1) / 2 - c), f2(p.y0 - p.y1), f2(p.z)]) });
      }
      out.stringRows = stringRows;
      // --- strings by texture (bright stripes) across y at stations
      const texRows = [];
      for (const x of stations) { const row = []; for (let y = c + 0.035; y > c - 0.035; y -= 0.00025) { const p = lumAt(x, y); row.push([y, p ? p.l : null, p ? p.z : null]); }
        const vals = row.filter((r) => r[1] !== null).map((r) => r[1]).sort((a, b) => a - b); if (!vals.length) { texRows.push({ x: f2(x), stripes: [] }); continue; }
        const med = vals[Math.floor(vals.length / 2)], hi = vals[Math.floor(vals.length * 0.95)]; const th = med + (hi - med) * 0.5; const stripes = []; let cur = null;
        for (const [y, l, z] of row) { if (l !== null && l > th) { if (!cur) cur = { y0: y, y1: y, sw: 0, sy: 0, z: -1 }; cur.y1 = y; cur.sw += l; cur.sy += l * y; if (z > cur.z) cur.z = z; } else if (cur) { stripes.push(cur); cur = null; } }
        texRows.push({ x: f2(x), med: +med.toFixed(2), hi: +hi.toFixed(2), stripes: stripes.filter((p) => p.y0 - p.y1 > 0.0004).map((p) => [f2(p.sy / p.sw - c), f2(p.y0 - p.y1), f2(p.z)]) }); }
      out.texRows = texRows;
      // --- frets: de-trended profile along lines between courses
      const step = 0.00025; const xs = []; for (let x = s.nutX + 0.02; x > s.fretboardEndX - 0.01; x -= step) xs.push(x);
      const lines = []; for (let k = 0; k < courses - 1; k++) lines.push(xs.map((x) => top(x, c + (0.5 - (k + 0.5) / (courses - 1)) * span(x))));
      const n = xs.length; const tp = new Float64Array(n);
      for (let i = 0; i < n; i++) { const v = lines.map((l) => l[i]).filter((z) => !Number.isNaN(z)).sort((a, b) => a - b); tp[i] = v.length ? v[Math.floor(v.length / 2)] : NaN; }
      let sx = 0, sz = 0, sxx = 0, sxz = 0, m = 0; for (let i = 0; i < n; i++) { if (xs[i] > s.nutX - 0.004 || Number.isNaN(tp[i])) continue; sx += xs[i]; sz += tp[i]; sxx += xs[i] * xs[i]; sxz += xs[i] * tp[i]; m++; }
      const slope = (m * sxz - sx * sz) / (m * sxx - sx * sx), icpt = (sz - slope * sx) / m; const res = Array.from(tp, (z, i) => z - (icpt + slope * xs[i]));
      const win = Math.round(0.009 / step); const base = new Float64Array(n);
      for (let i = 0; i < n; i++) { const w = []; for (let j = Math.max(0, i - win); j <= Math.min(n - 1, i + win); j++) if (!Number.isNaN(res[j])) w.push(res[j]); w.sort((a, b) => a - b); base[i] = w.length ? w[Math.floor(w.length * 0.2)] : NaN; }
      const bumps = []; let i = 0; while (i < n) { if (res[i] - base[i] > 0.0004) { let j = i, pk = i; while (j < n && res[j] - base[j] > 0.0004) { if (res[j] - base[j] > res[pk] - base[pk]) pk = j; j++; } bumps.push({ c: (xs[i] + xs[j - 1]) / 2, w: xs[i] - xs[j - 1], h: res[pk] - base[pk] }); i = j; } else i++; }
      const frets = bumps.filter((b) => b.w > 0.001 && b.w < 0.003 && b.h > 0.0006 && b.c < s.nutX - 0.02).map((b) => b.c);
      // assign fret numbers by order and fit N, S by least squares over n: x_n = N - S*(1-2^(-n/12))
      if (frets.length >= 10) { let a11 = 0, a12 = 0, a22 = 0, b1 = 0, b2 = 0; frets.forEach((x, k) => { const q = -(1 - Math.pow(2, -(k + 1) / 12)); a11 += 1; a12 += q; a22 += q * q; b1 += x; b2 += q * x; }); const det = a11 * a22 - a12 * a12; const N = (b1 * a22 - b2 * a12) / det, S = (a11 * b2 - a12 * b1) / det; out.fretFit = { N: f2(N), S: f2(S), count: frets.length, maxRes: f2(Math.max(...frets.map((x, k) => Math.abs(x - (N - S * (1 - Math.pow(2, -(k + 1) / 12)))))) ), heights: f2(bumps.filter((b) => b.w > 0.001 && b.w < 0.003 && b.h > 0.0006).reduce((a, b) => a + b.h, 0) / frets.length) }; out.fretXs = frets.map(f2); }
      out.nutBump = bumps.filter((b) => b.c > s.nutX - 0.02).map((b) => [f2(b.c + b.w / 2), f2(b.c - b.w / 2), f2(b.h)]);
      // board z: centre and at +-0.85 hw, mid fret spaces
      out.board = [0.5, 2.5, 4.5, 6.5, 8.5, 11.5, 14.5].map((nf) => { const x = (G.fretX(s, Math.floor(nf)) + G.fretX(s, Math.floor(nf) + 1)) / 2; const hw = hwAt(x); const zs = [-0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9].map((t) => { // min over small y window avoids strings
          let mn = Infinity; for (let d = -0.0012; d <= 0.0012; d += 0.0002) { const z = top(x, c + t * hw + d); if (z < mn) mn = z; } return f2(mn); }); return { nf, x: f2(x), zs, spec: f2(G.lerp(s.fretboardZNut, s.fretboardZ12, (s.nutX - x) / (s.nutX - s.fret12X))) }; });
      // back profile at fret 2.5 and 7.5 and 11.5: z_back(t), plus edge (side) heights
      out.back = [1.5, 4.5, 8.5, 11.5].map((nf) => { const x = (G.fretX(s, Math.floor(nf)) + G.fretX(s, Math.floor(nf) + 1)) / 2; const hw = hwAt(x); return { nf, x: f2(x), hw: f2(hw), topC: f2(top(x, c)), specBack: f2(G.lerp(s.neckBackZNut, s.neckBackZ, (s.nutX - x) / (s.scaleLength * (1 - Math.pow(2, -5 / 12))))), zs: [-1.05, -1, -0.95, -0.85, -0.7, -0.5, -0.25, 0, 0.25, 0.5, 0.7, 0.85, 0.95, 1, 1.05].map((t) => f2(bot(x, c + t * hw))), tops: [-1.05, -1, -0.95, 0.95, 1, 1.05].map((t) => f2(top(x, c + t * hw))) }; });
      // string z along x for kink: at spec string y positions (course k), top z
      out.kink = []; for (let x = s.bridgeX + 0.03; x > s.bridgeX - 0.03; x -= 0.002) { const zs = []; for (let k = 0; k < courses; k++) { const y = c + (0.5 - k / (courses - 1)) * span(x); let mx = -Infinity; for (let d = -0.0015; d <= 0.0015; d += 0.00025) { const z = top(x, y + d); if (z > mx) mx = z; } zs.push(f2(mx)); } out.kink.push([f2(x), ...zs]); }
      out.spec = { nutX: s.nutX, bridgeX: s.bridgeX, scale: s.scaleLength, spanNut: s.stringSpanNut, spanBridge: s.stringSpanBridge, stringZNut: s.stringZNut, stringZBridge: s.stringZBridge, fbZNut: s.fretboardZNut, fbZ12: s.fretboardZ12, hwNut: s.neckHalfWidthNut, hw12: s.neckHalfWidth12, backNut: s.neckBackZNut, back5: s.neckBackZ, back12: s.neckBackZ12, c };
      return out;
    }, id);
    console.log('=====', r.id, JSON.stringify(r.spec));
    console.log('fretFit', JSON.stringify(r.fretFit), 'nutBumps', JSON.stringify(r.nutBump));
    if (r.fretXs) console.log('fretXs', JSON.stringify(r.fretXs));
    console.log('board (z at t=-.9,-.6,-.3,0,.3,.6,.9):'); for (const b of r.board) console.log('  ', JSON.stringify(b));
    console.log('back profile (bottom z at t=-1.05,-1,-.95,-.85,-.7,-.5,-.25,0,.25,.5,.7,.85,.95,1,1.05; tops at -1.05,-1,-.95,.95,1,1.05):'); for (const b of r.back) console.log('  ', JSON.stringify(b));
    console.log('strings by geometry [y-c, width, zTop] per station:'); for (const st of r.stringRows) console.log('  x', st.x, 'bz', st.bz, JSON.stringify(st.found));
    console.log('strings by texture [y-c, width, z] per station:'); for (const st of r.texRows) console.log('  x', st.x, st.med, st.hi, JSON.stringify(st.stripes));
    console.log('kink (x, top z per course):'); for (const k of r.kink) console.log('  ', JSON.stringify(k));
  }
  if (errors.length) console.log(errors);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
