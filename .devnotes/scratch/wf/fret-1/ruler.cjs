// Orthographic top-down strips of each guitar's neck with tick marks at the spec's fret wires and string positions.
// usage: node ruler.cjs PORT outDir [ids]
const { openHarness } = require('./h.cjs');
const fs = require('fs');
(async () => {
  const port = +process.argv[2] || 5181; const out = process.argv[3] || __dirname + '/ruler'; fs.mkdirSync(out, { recursive: true });
  const ids = (process.argv[4] || 'strat,sunburst,ibanez,acoustic,12string,classical,bass').split(',');
  const { browser, page, errors } = await openHarness(port, { chars: ['alex'] });
  for (const id of ids) {
    const strips = await page.evaluate((id) => {
      const H = window.H, T = H.THREE; const g = H.assets.allGuitars.get(id); const s = g.spec;
      const PX = 6; // pixels per millimetre
      const FG = H.FG; const fretX = (n) => FG.fretWireX(s, n);
      const hw = (x) => FG.neckHalfWidth(s, x);
      const courses = FG.courseCount(s);
      const scene = new T.Scene(); scene.background = new T.Color(0x202028);
      const root = g.root.clone(true);
      root.traverse((m) => { if (!m.isMesh) return; const src = Array.isArray(m.material) ? m.material : [m.material]; const conv = src.map((mat) => new T.MeshBasicMaterial({ map: mat.map || null, color: mat.color ? mat.color.clone() : 0xffffff, vertexColors: !!mat.vertexColors, side: T.DoubleSide })); m.material = Array.isArray(m.material) ? conv : conv[0]; });
      scene.add(root);
      const marks = new T.Group(); scene.add(marks);
      const box = (x0, x1, y0, y1, color) => { const m = new T.Mesh(new T.PlaneGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0)), new T.MeshBasicMaterial({ color, depthTest: false, side: T.DoubleSide })); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0.2); m.renderOrder = 10; marks.add(m); };
      const c = s.neckCenterY;
      for (let n = 0; n <= s.fretCount; n++) { const x = fretX(n); if (x < s.fretboardEndX - 0.002) break; const h = hw(x); const col = n === 0 ? 0xff40ff : n % 12 === 0 ? 0xffff00 : 0x30ff30;
        box(x - 0.00015, x + 0.00015, c + h + 0.0015, c + h + 0.008, col); box(x - 0.00015, x + 0.00015, c - h - 0.008, c - h - 0.0015, col); }
      // string ticks: short red dashes across each string in the first 20% of every second fret space
      for (let n = 1; n <= Math.min(s.fretCount, 17); n += 2) { const xa = fretX(n - 1), xb = fretX(n); const x = xa + (xb - xa) * 0.5;
        for (let k = 0; k < courses; k++) { const y = FG.courseY(s, k, x); box(x - 0.003, x - 0.0015, y - 0.0001, y + 0.0001, 0xff3030); box(x + 0.0015, x + 0.003, y - 0.0001, y + 0.0001, 0xff3030); } }
      // board edge ticks (cyan) at each fret
      for (let n = 0; n <= Math.min(s.fretCount, 17); n += 1) { const x = fretX(n) - 0.004; if (x < s.fretboardEndX) break; const h = hw(x); box(x - 0.001, x + 0.001, c + h - 0.0001, c + h + 0.0001, 0x00ffff); box(x - 0.001, x + 0.001, c - h - 0.0001, c - h + 0.0001, 0x00ffff); }
      const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      const res = [];
      const xHi = s.nutX + 0.012, xLo = Math.max(s.fretboardEndX - 0.004, fretX(Math.min(s.fretCount, 22)) - 0.004); const half = (xHi - xLo) / 2;
      for (const [x1, x0] of [[xHi, xHi - half], [xHi - half, xLo]]) {
        const wmm = (x1 - x0) * 1000, hmm = 78; renderer.setSize(Math.round(wmm * PX), Math.round(hmm * PX), false);
        // headstock (+X) to the left, bass side (+Y) on top: camera looks along -Z with up = +Y, flipped in X
        const cam = new T.OrthographicCamera((x1 - x0) / 2, -(x1 - x0) / 2, hmm / 2000, -hmm / 2000, 0.01, 2);
        cam.position.set((x0 + x1) / 2, c, 0.6); cam.up.set(0, 1, 0); cam.lookAt((x0 + x1) / 2, c, 0);
        // looking down -Z with up +Y puts +X on the right; left/right are swapped above so the nut is on the left
        cam.updateProjectionMatrix(); renderer.render(scene, cam); res.push(renderer.domElement.toDataURL('image/jpeg', 0.92));
      }
      renderer.dispose(); renderer.forceContextLoss();
      return res;
    }, id);
    strips.forEach((d, i) => fs.writeFileSync(`${out}/${id}_${i}.jpg`, Buffer.from(d.split(',')[1], 'base64')));
    console.log('wrote', id);
  }
  if (errors.length) console.log(errors);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
