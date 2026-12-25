// node analyze_views.cjs out/e1.json out/prod_sync.costs.json
// Which programs each view draws with, and what the first-screen subset costs in this environment.
const fs = require('fs');
const e = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const costs = new Map(JSON.parse(fs.readFileSync(process.argv[3], 'utf8')).rows.map((r) => [r.id, r]));
const P = new Map(e.programs.map((p) => [p.id, p]));
const ids = (label) => new Set(e.used[label].map((k) => +k.split('|')[0]));
const desc = (id) => { const p = P.get(id); const l = p.lights; const rig = l.spot ? 'stage' : l.dir === 4 ? 'thumb' : l.dir === 3 ? 'spinner' : '-'; return `${id}:${(p.type || '').replace('Mesh', '').replace('Material', '').slice(0, 5)}${p.defines.includes('USE_SKINNING') ? '/skin' : ''}${p.defines.includes('USE_INSTANCING') ? '/inst' : ''}${rig === 'stage' || rig === '-' ? '' : '/' + rig}`; };
const cost = (set) => { let link = 0, first = 0, n = 0; for (const id of set) { const c = costs.get(id); if (!c) continue; n++; link += c.link; first += c.excess; } return { n, link: Math.round(link), first: Math.round(first), total: Math.round(link + first) }; };
const views = Object.keys(e.used);
for (const v of views) { const s = ids(v); console.log(`${v.padEnd(30)} ${String(s.size).padStart(3)} programs  ${JSON.stringify(e.frames[v])}`); }
const base = ids('launch_look_nocrowd_nothumbs');
const look = ids('launch_look'); const nocrowd = ids('launch_look_nocrowd');
const diff = (a, b) => [...a].filter((x) => !b.has(x)).sort((x, y) => x - y);
console.log('\nFIRST SCREEN (launch "look" view, crowd culled, no thumbnails):', [...base].sort((a, b) => a - b).map(desc).join(' '));
console.log('  cost here:', JSON.stringify(cost(base)));
console.log('+ thumbnails add:', diff(nocrowd, base).map(desc).join(' '), JSON.stringify(cost(new Set(diff(nocrowd, base)))));
console.log('+ crowd (not culled today) adds:', diff(look, nocrowd).map(desc).join(' '), JSON.stringify(cost(new Set(diff(look, nocrowd)))));
let seen = new Set(look);
for (const v of ['launch_guitar', 'stage_tps', 'stage_pov', 'stage_front', 'stage_arena']) { const s = ids(v); const add = diff(s, seen); console.log(`+ ${v} adds over everything above:`, add.map(desc).join(' ') || '(nothing)', JSON.stringify(cost(new Set(add)))); add.forEach((x) => seen.add(x)); }
const stageNeeds = new Set([...ids('stage_tps')]); console.log('\nENTER STAGE (TPS view) uses', stageNeeds.size, 'programs; of those not in FIRST SCREEN:', diff(stageNeeds, base).map(desc).join(' '), JSON.stringify(cost(new Set(diff(stageNeeds, base)))));
const boot = new Set([...costs.keys()]); const never = diff(boot, seen);
console.log('\ncompiled before launch but drawn by none of the views above:', never.map(desc).join(' '), JSON.stringify(cost(new Set(never))));
console.log('all boot programs cost here:', JSON.stringify(cost(boot)));
