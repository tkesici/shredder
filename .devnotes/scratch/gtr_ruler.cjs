// usage: node gtr_ruler.cjs outDir id cx cy width [id cx cy width ...]   (front ortho view with mm ruler; add 'e' prefix to id for edge-on (x,z) view)
const L = require('./gtr_lib.cjs'); const fs = require('fs');
const out = process.argv[2]; const a = process.argv.slice(3); const jobs = [];
for (let i = 0; i < a.length; i += 4) jobs.push({ id: a[i], cx: +a[i + 1], cy: +a[i + 2], w: +a[i + 3] });
fs.mkdirSync(out, { recursive: true });
(async () => {
  const { browser, page } = await L.open();
  for (const j of jobs) {
    const url = await page.evaluate(async (j) => {
      const T = G.THREE; const edge = j.id.startsWith('e'); const id = edge ? j.id.slice(1) : j.id;
      const n = G.norm[id] || await G.load(id);
      const scene = new T.Scene(); scene.background = new T.Color(0x2a2c33); scene.environment = G.env; scene.add(n.root);
      const key = new T.DirectionalLight(0xffffff, 2); key.position.set(0.5, edge ? -2 : 1.2, 2); scene.add(key);
      const W = 1280, H = 560; const hw = j.w / 2, hh = hw * H / W;
      const c = new T.OrthographicCamera(-hw, hw, hh, -hh, 0.01, 10);
      if (edge) { c.up.set(0, 0, 1); c.position.set(j.cx, -2, j.cy); c.lookAt(j.cx, 0, j.cy); } else { c.position.set(j.cx, j.cy, 2); }
      c.updateProjectionMatrix(); c.updateMatrixWorld(true);
      G.renderer.setSize(W, H); G.renderer.render(scene, c);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'); g.drawImage(G.renderer.domElement, 0, 0);
      const px = (x) => (x - (j.cx - hw)) / j.w * W, py = (y) => H - (y - (j.cy - hh)) / (2 * hh) * H;
      g.font = '12px monospace'; g.lineWidth = 1;
      for (let mm = Math.ceil((j.cx - hw) * 200) * 5; mm <= (j.cx + hw) * 1000; mm += 5) { const X = px(mm / 1000); const major = mm % 20 === 0; g.strokeStyle = major ? 'rgba(0,255,255,0.75)' : 'rgba(0,255,255,0.25)'; g.beginPath(); g.moveTo(X, 0); g.lineTo(X, major ? H : 12); g.stroke(); if (major) { g.fillStyle = '#ff0'; g.fillText(String(mm), X + 2, 24); } }
      for (let mm = Math.ceil((j.cy - hh) * 200) * 5; mm <= (j.cy + hh) * 1000; mm += 5) { const Y = py(mm / 1000); const major = mm % 20 === 0; g.strokeStyle = major ? 'rgba(255,0,255,0.6)' : 'rgba(255,0,255,0.2)'; g.beginPath(); g.moveTo(0, Y); g.lineTo(major ? W : 12, Y); g.stroke(); if (major) { g.fillStyle = '#f8f'; g.fillText(String(mm), 16, Y - 2); } }
      scene.remove(n.root);
      return cv.toDataURL('image/jpeg', 0.92);
    }, j);
    fs.writeFileSync(`${out}/${j.id}_${j.cx}_${j.w}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
