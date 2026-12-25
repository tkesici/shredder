// node analyze_need.cjs <dev-run.json> [label=launch]
// Splits what is on the GPU at a three.js dump into "shown on the first screen" and "not shown yet", by scene-graph
// visibility at that moment: textures (GL bytes incl. mips), geometry bytes, materials, programs.
const fs = require('fs');
const run = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const label = process.argv[3] || 'launch';
const T = run.three[label];
const glTex = new Map(run.textures.map((t) => [t.id, t]));
const mats = new Map(T.materials.map((m) => [m.uuid, m]));
const texs = new Map(T.textures.map((t) => [t.uuid, t]));
const geos = new Map(T.geometries.map((g) => [g.uuid, g]));
const cls = (r) => {
  if (r.where === 'thumbs') return 'dock thumbnails (thumbScene)';
  if (r.where.startsWith('tpl:')) return 'templates only (not in a scene)';
  if (r.where.startsWith('venue:')) return 'other venues (built, detached)';
  if (!r.shown) return /^Scene\/Group\/Mesh$|InstancedMesh/.test(r.path) && r.instanced ? 'stage, hidden: crowd / instanced' : 'stage, hidden (POV rig, close-up guitar, culled crowd, inner meshes)';
  return 'stage, shown at launch';
};
const order = ['stage, shown at launch', 'stage, hidden: crowd / instanced', 'stage, hidden (POV rig, close-up guitar, culled crowd, inner meshes)', 'dock thumbnails (thumbScene)', 'templates only (not in a scene)', 'other venues (built, detached)'];
const G = new Map(order.map((k) => [k, { rows: 0, mats: new Set(), tex: new Set(), geo: new Set(), progs: new Set(), tris: 0 }]));
for (const r of T.rows) { const g = G.get(cls(r)); g.rows++; g.mats.add(r.mat); const m = mats.get(r.mat); for (const t of Object.values(m.maps)) g.tex.add(t); for (const p of m.programs) g.progs.add(p); if (r.geo) { g.geo.add(r.geo); const ge = geos.get(r.geo); g.tris += ((ge.index || ge.verts) / 3) * (r.instanced ? r.count : 1); } }
const seenTex = new Set(), seenGeo = new Set(), seenProg = new Set(), seenMat = new Set();
const texBytes = (set) => { let b = 0, n = 0, big = 0; for (const u of set) { const t = texs.get(u); const g = t && glTex.get(t.gl); if (g) { b += g.alloc || 0; n++; if (g.w >= 1024) big++; } } return [n, b, big]; };
console.log(`dump '${label}': info.memory ${JSON.stringify(T.memory)}; programs ${T.programs.length}`);
console.log('class'.padEnd(66), 'draws', ' mats', ' +newMat', ' tex', '+newTex', ' +MB', ' geo', '+newGeo', '+geoMB', ' +progs', ' tris');
for (const k of order) {
  const g = G.get(k);
  const newTex = new Set([...g.tex].filter((t) => !seenTex.has(t))); newTex.forEach((t) => seenTex.add(t));
  const newGeo = new Set([...g.geo].filter((t) => !seenGeo.has(t))); newGeo.forEach((t) => seenGeo.add(t));
  const newProg = new Set([...g.progs].filter((t) => !seenProg.has(t))); newProg.forEach((t) => seenProg.add(t));
  const newMat = new Set([...g.mats].filter((t) => !seenMat.has(t))); newMat.forEach((t) => seenMat.add(t));
  const [n, b] = texBytes(newTex); const gb = [...newGeo].reduce((a, u) => a + geos.get(u).bytes, 0);
  console.log(k.padEnd(66), String(g.rows).padStart(5), String(g.mats.size).padStart(5), String(newMat.size).padStart(8), String(g.tex.size).padStart(4), String(n).padStart(7), (b / 1048576).toFixed(1).padStart(5), String(g.geo.size).padStart(4), String(newGeo.size).padStart(7), (gb / 1048576).toFixed(2).padStart(6), String(newProg.size).padStart(7), String(Math.round(g.tris)).padStart(8), ' progs:', [...newProg].sort((a, b) => a - b).join(','));
}
console.log('(+new… columns count what earlier rows did not already need; programs are three.js program ids = creation order)');
// who owns the big textures
const users = [...texs.values()].map((t) => ({ t, g: glTex.get(t.gl) })).filter((x) => x.g && x.g.w >= 1024).sort((a, b) => (b.g.alloc || 0) - (a.g.alloc || 0));
console.log(`\n${users.length} textures of 1024 px and above:`);
for (const { t, g } of users) console.log(`  ${g.w}x${g.h} ${g.ifmt.padEnd(13)} ${(g.alloc / 1048576).toFixed(1)} MB  ${t.cls.padEnd(13)} aniso=${t.aniso} users: ${t.users.slice(0, 4).join(', ')}`);
