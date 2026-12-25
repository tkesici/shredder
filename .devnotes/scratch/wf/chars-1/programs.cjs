// Lists shader programs and which scene materials use them.
// usage: node programs.cjs <port> [outJson]
const C = require('./cap.cjs');
const port = +process.argv[2];
(async () => {
  const { browser, page, errors, bootMs } = await C.open(port);
  await C.waitAssets(page);
  const launch = await C.info(page);
  await C.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0, settleMs: 2500 });
  const afterEnter = await C.info(page);
  const table = await page.evaluate(() => {
    const { stageScene: s } = window.__shredder;
    const r = s.engine.renderer;
    const rows = [];
    const seen = new Set();
    const visit = (root, label) => root.traverse((o) => {
      if (!o.isMesh && !o.isPoints && !o.isLine) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        const props = r.properties.get(m);
        const progs = props.programs ? [...props.programs.values()].map((p) => p.id) : [];
        const key = `${m.uuid}:${o.isSkinnedMesh}:${o.isInstancedMesh}`;
        if (seen.has(key)) continue;
        seen.add(key);
        rows.push({ label, mesh: o.name, mat: m.name, type: m.type, skinned: !!o.isSkinnedMesh, inst: !!o.isInstancedMesh, cur: props.currentProgram ? props.currentProgram.id : -1, progs: progs.join('/'),
          map: !!m.map, nrm: !!m.normalMap, rgh: !!m.roughnessMap, mtl: !!m.metalnessMap, ao: !!m.aoMap, alphaTest: m.alphaTest, transparent: m.transparent, side: m.side, key: m.customProgramCacheKey ? m.customProgramCacheKey() : '' });
      }
    });
    visit(s.scene, 'scene');
    visit(s.thumbScene, 'thumb');
    for (const [id, ch] of window.__shredder.assets.allCharacters) visit(ch.template, 'tpl_' + id);
    const programs = r.info.programs.map((p) => ({ id: p.id, name: p.name, used: p.usedTimes, type: p.type }));
    return { rows, programs };
  });
  const byProg = new Map();
  for (const row of table.rows) {
    for (const id of (row.progs || '').split('/').filter(Boolean)) {
      if (!byProg.has(id)) byProg.set(id, []);
      byProg.get(id).push(row);
    }
  }
  console.log('launch', JSON.stringify(launch), 'afterEnter', JSON.stringify(afterEnter));
  for (const p of table.programs) {
    const rows = byProg.get(String(p.id)) || [];
    const users = rows.map((r) => `${r.label}:${r.mesh || '?'}/${r.mat || '-'}${r.skinned ? '[S]' : ''}${r.inst ? '[I]' : ''}`);
    const uniq = [...new Set(users)];
    console.log(`#${p.id} ${p.name} used=${p.used} :: ${uniq.slice(0, 14).join(', ')}${uniq.length > 14 ? ` ...(+${uniq.length - 14})` : ''}`);
  }
  if (process.argv[3]) require('fs').writeFileSync(process.argv[3], JSON.stringify(table, null, 1));
  console.log(errors);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
