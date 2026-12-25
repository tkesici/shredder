// node analyze_sync.cjs <sync-run.json>
// Per-program and per-texture GPU cost from a `run.cjs --sync` boot (every draw followed by a 1-pixel read-back, every
// texture upload / mip chain forced to complete). A draw's "excess" is its round-trip time minus the typical round trip
// of a repeat draw on the same framebuffer, i.e. what first use of a program / pipeline state / sampler cost.
const fs = require('fs');
const run = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const launch = (run.marks.find((m) => m[1] === 'launch') || [Infinity])[0];
const progs = run.programs.filter((p) => p.tLink !== undefined);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
// baseline per framebuffer from repeat draws
const perFb = new Map();
for (const [k, d] of Object.entries(run.drawSync)) { const fb = k.split('|')[1]; if (!perFb.has(fb)) perFb.set(fb, []); perFb.get(fb).push(...d.list.slice(2)); }
const base = new Map([...perFb.entries()].map(([fb, l]) => [fb, median(l)]));
console.log('repeat-draw round trip by framebuffer (ms):', [...base.entries()].map(([fb, b]) => `${fb}=${b.toFixed(1)} (n=${perFb.get(fb).length})`).join('  '));
const slowBy = new Map();
for (const s of run.slowDraws) { const k = s[1] + '|' + s[2]; if (!slowBy.has(k)) slowBy.set(k, []); slowBy.get(k).push(s[3]); }
const rows = [];
for (const p of progs) {
  if (p.tLink > launch) continue;
  const link = (p.syncLinkMs || 0) + p.blockMs;
  let first = 0, excess = 0, n = 0, slow = 0; const parts = [];
  for (const [k, d] of Object.entries(run.drawSync)) {
    const [id, fb] = k.split('|'); if (+id !== p.id) continue;
    // A program that is drawn for real every frame (the boot spinner) has slow *repeat* draws: use its own typical repeat
    // draw as the baseline then, so only first use counts.
    const own = d.list.length >= 4 ? median(d.list.slice(1)) : 0;
    const b = Math.max(base.get(fb) || 0, own); const sl = slowBy.get(k) || [];
    // excess of every slow draw over the baseline; draws under the 15 ms slow threshold contribute their first-draw excess only
    let ex = sl.reduce((a, x) => a + Math.max(0, x - b), 0); if (!sl.length || own > (base.get(fb) || 0)) ex = Math.max(0, d.first - b);
    first += d.first; excess += ex; n += d.n; slow += sl.length;
    parts.push(`${fb}: n=${d.n} first=${d.first} slow=${sl.length}${sl.length ? ' [' + sl.slice(0, 5).map((x) => x.toFixed(0)).join(',') + (sl.length > 5 ? ',…' : '') + ']' : ''}`);
  }
  rows.push({ id: p.id, type: (p.type || p.name || '?').replace('Mesh', '').replace('Material', ''), name: p.name !== p.type ? p.name : '', chars: p.vsLen + p.fsLen, lights: `d${p.lights.dir}s${p.lights.spot}p${p.lights.point}h${p.lights.hemi}${p.lights.dirShadow ? '+sh' : ''}`, link: +link.toFixed(1), excess: +excess.toFixed(0), first: +first.toFixed(0), n, slow, parts, skin: p.defines.includes('USE_SKINNING'), inst: p.defines.includes('USE_INSTANCING') });
}
const tot = (f) => rows.reduce((a, r) => a + f(r), 0);
console.log(`programs before launch: ${rows.length}; link+query ${tot((r) => r.link).toFixed(0)} ms; first-use draw excess ${tot((r) => r.excess).toFixed(0)} ms; draws ${tot((r) => r.n)}; slow draws (>15 ms) ${tot((r) => r.slow)}`);
console.log(`all draw round trips ${run.draws.finishMs.toFixed(0)} ms over ${run.draws.count} draws; launch at ${launch} ms`);
for (const r of rows) console.log(`#${String(r.id).padStart(2)} ${r.type.padEnd(9)} ${(r.name || '').slice(0, 16).padEnd(16)} ${r.lights.padEnd(12)} ${r.skin ? 'skin' : r.inst ? 'inst' : '    '} ${String(r.chars).padStart(6)}ch link=${String(r.link).padStart(5)} firstUse=${String(r.excess).padStart(5)} ms  ${r.parts.join(' | ')}`);
const lit = rows.filter((r) => /Standard|Physical|Lambert/.test(r.type)); const depth = rows.filter((r) => /Depth/.test(r.type)); const other = rows.filter((r) => !lit.includes(r) && !depth.includes(r));
const avg = (l, f) => (l.length ? l.reduce((a, r) => a + f(r), 0) / l.length : 0).toFixed(0);
for (const [name, l] of [['lit (Standard/Physical)', lit], ['  of which skinned', lit.filter((r) => r.skin)], ['  of which instanced', lit.filter((r) => r.inst)], ['  of which plain', lit.filter((r) => !r.skin && !r.inst)], ['depth (shadow pass)', depth], ['other (basic/shader/pmrem)', other]]) console.log(`${name.padEnd(28)} n=${String(l.length).padStart(2)}  avg link ${avg(l, (r) => r.link).padStart(4)} ms  avg first-use ${avg(l, (r) => r.excess).padStart(5)} ms  sum ${l.reduce((a, r) => a + r.link + r.excess, 0).toFixed(0)} ms`);
// textures
const tex = new Map(run.textures.map((t) => [t.id, t])); const groups = new Map();
for (const [id, kind, ms] of run.texSync) { const t = tex.get(id); if (!t) continue; const k = `${t.w}x${t.h} ${t.ifmt} ${kind} from ${Object.keys(t.src).join('+')}`; const g = groups.get(k) || { n: 0, ms: 0, call: 0, bytes: 0 }; g.n++; g.ms += ms; g.call += t.uploadMs; g.bytes += t.alloc || 0; groups.set(k, g); }
console.log('\ntextures: forced completion right after upload (GPU-process side) + time inside the upload call (renderer side)');
let tms = 0, tcall = 0;
for (const [k, g] of [...groups.entries()].sort((a, b) => b[1].ms + b[1].call - a[1].ms - a[1].call)) { tms += g.ms; tcall += g.call; console.log(`  ${String(g.n).padStart(3)} × ${k.padEnd(58)} gpu ${g.ms.toFixed(0).padStart(5)} ms (${(g.ms / g.n).toFixed(1)}/tex)  call ${g.call.toFixed(0).padStart(4)} ms (${(g.call / g.n).toFixed(1)}/tex)  ${(g.bytes / 1048576).toFixed(0)} MB`); }
console.log(`  total gpu ${tms.toFixed(0)} ms, call ${tcall.toFixed(0)} ms`);
fs.writeFileSync(process.argv[2].replace(/\.json$/, '.costs.json'), JSON.stringify({ base: [...base.entries()], rows }, null, 1));
