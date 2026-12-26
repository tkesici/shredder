// node sig.cjs <url> — what distinguishes each lit program that exists at the reveal (frames held)
const { chromium } = require('playwright');
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
(async () => {
  const [url] = process.argv.slice(2);
  const browser = await chromium.launch({ args: L.GL_ARGS });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.addInitScript(`window.__probeOpts = ${JSON.stringify({ noSpinner: true })};`);
  await page.addInitScript({ path: __dirname + '/probe.js' });
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__P && window.__P.reveal !== null && window.__shredder, null, { timeout: 400000, polling: 100 });
  const r = await page.evaluate(() => {
    const s = window.__shredder.stageScene; const ren = s.engine.renderer; const rows = new Map();
    const eff = (o) => { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; };
    const path = (o) => { const p = []; for (let n = o; n && p.length < 5; n = n.parent) p.push(n.name || n.type); return p.join('<'); };
    const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'lightMap', 'envMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap', 'transmissionMap', 'specularMap'];
    s.scene.traverse((o) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { const pr = ren.properties.get(m); const ids = new Set(); if (pr.currentProgram) ids.add(pr.currentProgram.id); if (pr.programs) for (const p of pr.programs.values()) ids.add(p.id);
      const g = o.geometry; const sig = [m.type, MAPS.filter((k) => m[k]).map((k) => k.replace('Map', '') + (m[k].image && m[k].image.width === 1 ? '*' : '')).join('+') || 'nomaps', 'side' + m.side, m.transparent ? 'transp' : '', m.alphaTest > 0 ? 'atest' : '', m.vertexColors ? 'vcol' : '', m.flatShading ? 'flat' : '', m.fog ? '' : 'nofog', m.toneMapped ? '' : 'notm', o.isSkinnedMesh ? 'skin' : '', o.isInstancedMesh ? 'inst' + (o.instanceColor ? 'col' : '') : '', o.receiveShadow ? 'recv' : 'norecv', g && g.attributes.tangent ? 'tan' : '', g && g.attributes.color ? 'acol' : '', g && g.attributes.uv1 ? 'uv1' : '', g && g.morphAttributes && Object.keys(g.morphAttributes).length ? 'morph' : '', m.clearcoat > 0 ? 'cc' : '', m.sheen > 0 ? 'sheen' : '', m.transmission > 0 ? 'transm' : '', m.iridescence > 0 ? 'irid' : '', m.anisotropy > 0 ? 'aniso' : '', m.emissiveIntensity > 0 && m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0 ? 'emis' : '', m.onBeforeCompile && m.onBeforeCompile.toString().length > 20 ? 'obc' : '', m.customProgramCacheKey && m.customProgramCacheKey() ? 'key:' + String(m.customProgramCacheKey()).slice(0, 24) : '', m.depthWrite ? '' : 'nodw', m.blending !== 1 ? 'blend' + m.blending : '', m.dithering ? 'dither' : '', m.wireframe ? 'wire' : ''].filter(Boolean).join(' ');
      for (const id of ids) { if (!rows.has(id)) rows.set(id, { sigs: new Map(), users: [] }); const row = rows.get(id); row.sigs.set(sig, (row.sigs.get(sig) || 0) + 1); row.users.push(path(o) + (eff(o) ? '' : ' (hidden)') + ' {' + (m.name || '') + '}'); } } });
    return ren.info.programs.map((p) => { const row = rows.get(p.id); return { id: p.id, name: p.name, sigs: row ? [...row.sigs.entries()] : [], users: row ? row.users : [] }; });
  });
  for (const p of r) { if (!p.sigs.length) { console.log('#' + p.id, p.name, '(no scene material)'); continue; } console.log('#' + p.id, 'users', p.users.length, '|', p.sigs.map((s) => s[0] + ' x' + s[1]).join(' // ')); console.log('     ', p.users.slice(0, 4).join(' ; ')); }
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
