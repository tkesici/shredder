// node analyze_programs.cjs <run.json> [threeLabel=end|stage|settled|launch] [--keys] [--users]
// Joins the GL-level program records of probe.js with the three.js-level dump (dev runs) and prints one line per program:
// what it is, which defines make it unique, which light set it was built for, who uses it and what it cost.
const fs = require('fs');
const run = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const want = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : null;
const showKeys = process.argv.includes('--keys');
const showUsers = process.argv.includes('--users');
const labels = Object.keys(run.three || {});
const T = run.three && (run.three[want] || run.three[labels[labels.length - 1]]);
const progs = run.programs.filter((p) => p.tLink !== undefined);
const launch = (run.marks.find((m) => m[1] === 'launch') || [Infinity])[0];
const settled = (run.marks.find((m) => m[1] === 'buttons-enabled') || [Infinity])[0];

// three.js r174 cache-key layout after the 'highp' precision field (WebGLPrograms.getProgramCacheKeyParameters / ...Booleans)
const KEY_FIELDS = ['precision', 'outputColorSpace', 'envMapMode', 'envMapCubeUVHeight', 'mapUv', 'alphaMapUv', 'lightMapUv', 'aoMapUv', 'bumpMapUv', 'normalMapUv', 'displacementMapUv', 'emissiveMapUv', 'metalnessMapUv', 'roughnessMapUv', 'anisotropyMapUv', 'clearcoatMapUv', 'clearcoatNormalMapUv', 'clearcoatRoughnessMapUv', 'iridescenceMapUv', 'iridescenceThicknessMapUv', 'sheenColorMapUv', 'sheenRoughnessMapUv', 'specularMapUv', 'specularColorMapUv', 'specularIntensityMapUv', 'transmissionMapUv', 'thicknessMapUv', 'combine', 'fogExp2', 'sizeAttenuation', 'morphTargetsCount', 'morphAttributeCount', 'numDirLights', 'numPointLights', 'numSpotLights', 'numSpotLightMaps', 'numHemiLights', 'numRectAreaLights', 'numDirLightShadows', 'numPointLightShadows', 'numSpotLightShadows', 'numSpotLightShadowsWithMaps', 'numLightProbes', 'shadowMapType', 'toneMapping', 'numClippingPlanes', 'numClipIntersection', 'depthPacking'];
const BITS1 = ['supportsVertexTextures', 'instancing', 'instancingColor', 'instancingMorph', 'matcap', 'envMap', 'normalMapObjectSpace', 'normalMapTangentSpace', 'clearcoat', 'iridescence', 'alphaTest', 'vertexColors', 'vertexAlphas', 'vertexUv1s', 'vertexUv2s', 'vertexUv3s', 'vertexTangents', 'anisotropy', 'alphaHash', 'batching', 'dispersion', 'batchingColor'];
const BITS2 = ['fog', 'useFog', 'flatShading', 'logarithmicDepthBuffer', 'reverseDepthBuffer', 'skinning', 'morphTargets', 'morphNormals', 'morphColors', 'premultipliedAlpha', 'shadowMapEnabled', 'doubleSided', 'flipSided', 'useDepthPacking', 'dithering', 'transmission', 'sheen', 'opaque', 'pointsUvs', 'decodeVideoTexture', 'decodeVideoTextureEmissive', 'alphaToCoverage'];
function decodeKey(key) {
  const a = key.split(','); const i = a.indexOf('highp'); if (i < 0) return { raw: true, shader: a[0] };
  const o = { shader: a.slice(0, i).join(',') };
  KEY_FIELDS.forEach((f, k) => { o[f] = a[i + k]; });
  const m1 = +a[i + KEY_FIELDS.length]; const m2 = +a[i + KEY_FIELDS.length + 1];
  o.flags = [...BITS1.filter((_, b) => m1 & (1 << b)), ...BITS2.filter((_, b) => m2 & (1 << b))];
  o.custom = a.slice(i + KEY_FIELDS.length + 3).join(',').replace(/\s+/g, ' '); if (/^onBeforeCompile\s*\(/.test(o.custom)) o.custom = '';
  return o;
}

const threeByGl = new Map(); const matsByProg = new Map(); const rowsByMat = new Map();
if (T) {
  for (const p of T.programs) threeByGl.set(p.gl, p);
  for (const m of T.materials) for (const pid of m.programs) { if (!matsByProg.has(pid)) matsByProg.set(pid, []); matsByProg.get(pid).push(m); }
  for (const r of T.rows) { if (!rowsByMat.has(r.mat)) rowsByMat.set(r.mat, []); rowsByMat.get(r.mat).push(r); }
}
// defines shared by every program of the same shader type are not interesting
const byType = new Map();
for (const p of progs) { const k = p.type || p.name || '?'; if (!byType.has(k)) byType.set(k, []); byType.get(k).push(p); }
const common = new Map();
for (const [k, list] of byType) { let c = null; for (const p of list) { const s = new Set(p.defines); c = c ? new Set([...c].filter((d) => s.has(d))) : s; } common.set(k, list.length > 1 ? c : new Set()); }
const lightStr = (l) => `d${l.dir}s${l.spot}p${l.point}h${l.hemi}` + (l.dirShadow || l.spotShadow || l.pointShadow ? `+sh${l.dirShadow}/${l.spotShadow}/${l.pointShadow}` : '');
const out = [];
for (const p of progs) {
  const k = p.type || p.name || '?'; const c = common.get(k);
  const tp = threeByGl.get(p.id); const dk = tp ? decodeKey(tp.key) : null;
  const mats = tp ? matsByProg.get(tp.id) || [] : [];
  const wheres = new Map(); const users = [];
  for (const m of mats) for (const r of rowsByMat.get(m.uuid) || []) { const w = r.where.replace(/^tpl:/, 't:'); wheres.set(w, (wheres.get(w) || 0) + 1); if (users.length < 6) users.push(`${r.path.split('/').slice(-2).join('/')}[${m.name || m.type}]`); }
  const when = p.tLink < launch ? 'boot' : p.tLink < settled ? 'stream' : 'late';
  out.push({ id: p.id, when, tLink: Math.round(p.tLink), type: k, name: p.name, chars: p.vsLen + p.fsLen, lights: lightStr(p.lights), uniq: p.defines.filter((d) => !c.has(d)), nMats: mats.length, used: tp ? tp.used : '-', wheres: [...wheres.entries()].map(([w, n]) => `${w}×${n}`).join(' '), users, block: +(p.blockMs + (p.syncLinkMs || 0)).toFixed(1), syncLink: p.syncLinkMs, draws: p.draws, firstDraw: p.firstDraw, drawFinish: p.drawFinishMs ? +p.drawFinishMs.toFixed(0) : 0, dk, custom: dk && dk.custom ? dk.custom.slice(0, 40) : '' });
}
console.log(`${progs.length} programs linked (boot ${out.filter((o) => o.when === 'boot').length}, streaming ${out.filter((o) => o.when === 'stream').length}, later ${out.filter((o) => o.when === 'late').length}); three label: ${T ? want || labels[labels.length - 1] : 'none'}`);
for (const [k, list] of byType) console.log(`  ${String(list.length).padStart(3)} × ${k}   common defines: ${[...common.get(k)].join(' ')}`);
console.log('');
for (const o of out) {
  console.log(`#${String(o.id).padStart(2)} ${o.when.padEnd(6)} t=${String(o.tLink).padStart(6)} ${o.type.padEnd(22)} ${o.lights.padEnd(16)} ${String(o.chars).padStart(6)}ch link+query=${String(o.block).padStart(6)}ms draws=${String(o.draws).padStart(5)}${o.drawFinish ? ' drawFinish=' + o.drawFinish + 'ms' : ''} mats=${o.nMats} used=${o.used}  [${o.uniq.join(' ')}] ${o.custom ? 'custom=' + o.custom : ''}`);
  if (showUsers && o.wheres) console.log(`        ${o.wheres}  e.g. ${o.users.join(' | ')}`);
  if (showKeys && o.dk && !o.dk.raw) console.log(`        key: ${o.dk.shader} flags=${o.dk.flags.join(',')} map=${o.dk.mapUv} nrm=${o.dk.normalMapUv} rgh=${o.dk.roughnessMapUv} mtl=${o.dk.metalnessMapUv} ao=${o.dk.aoMapUv} em=${o.dk.emissiveMapUv} alpha=${o.dk.alphaMapUv} env=${o.dk.envMapMode} tone=${o.dk.toneMapping} shadowType=${o.dk.shadowMapType} depthPacking=${o.dk.depthPacking}`);
}
fs.writeFileSync(process.argv[2].replace(/\.json$/, '.programs.json'), JSON.stringify(out, null, 1));
