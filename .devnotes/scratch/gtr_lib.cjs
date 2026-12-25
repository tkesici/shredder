// Fast guitar-only harness: serves a tiny page on the dev-server origin that imports AssetLoader directly.
const { chromium } = require('playwright');
const HTML = `<!doctype html><html><body style="margin:0;background:#222"><script type="module">
const src = await (await fetch('/src/game/AssetLoader.ts')).text();
const dep = (n) => src.match(new RegExp('"(/node_modules/.vite/deps/' + n + '[^"]*)"'))[1];
const THREE = await import(dep('three.js'));
const { GLTFLoader } = await import(dep('three_examples_jsm_loaders_GLTFLoader'));
const { MeshoptDecoder } = await import(dep('three_examples_jsm_libs_meshopt'));
const AL = await import('/src/game/AssetLoader.ts');
function makeEnvScene() {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x15151a);
  const box = (x, y, z, sx, sy, sz, c, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(x, y, z); s.add(m); };
  box(0, 8, 0, 8, 0.2, 8, 0xffffff, 6); box(-9, 2, 3, 0.2, 6, 6, 0xffe0c0, 4); box(9, 1, 2, 0.2, 4, 4, 0xc0d8ff, 3); box(0, 2, 9, 6, 4, 0.2, 0xffffff, 3); box(0, -6, 0, 20, 0.2, 20, 0x403020, 1);
  return s;
}
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(960, 720); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);
const pm = new THREE.PMREMGenerator(renderer);
const env = pm.fromScene(makeEnvScene(), 0.04).texture;
window.G = { THREE, AL, loader, renderer, env, raw: {}, norm: {} };
window.G.load = async (id) => {
  const item = AL.GUITAR_CATALOG.find(g => g.id === id);
  const g = await loader.loadAsync('/models/' + item.modelFile);
  G.raw[id] = g.scene;
  const t0 = performance.now();
  G.norm[id] = AL.normalizeGuitar(id, g.scene.clone(true));
  G.norm[id].ms = performance.now() - t0;
  return G.norm[id];
};
window.G.ready = true;
</script></body></html>`;
exports.open = async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 720 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.log('PAGEERROR', e.message)); page.on('console', m => { if (m.type() === 'error') console.log('console.error', m.text()); });
  await page.route('**/__gtr.html', r => r.fulfill({ contentType: 'text/html', body: HTML }));
  await page.goto('http://localhost:5173/__gtr.html');
  await page.waitForFunction(() => window.G && window.G.ready, null, { timeout: 120000 });
  return { browser, page };
};
exports.ALL = ['strat', 'sunburst', 'ibanez', 'acoustic', '12string', 'classical', 'bass'];
