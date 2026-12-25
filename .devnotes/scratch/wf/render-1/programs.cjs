// usage: node programs.cjs <port> [quality]  -> which meshes/materials use which shader program after entering the stage
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/rl.cjs');
(async () => {
  const port = +process.argv[2]; const quality = process.argv[3] && process.argv[3] !== '-' ? process.argv[3] : null;
  const { browser, page, errors, bootMs } = await R.open(port, { quality });
  const atLaunch = await R.inventory(page);
  await R.enterStage(page, { char: 'alex', guitar: 'strat', venue: 'hall', cam: 0, settleMs: 2500 });
  const dump = await page.evaluate(() => {
    const { stageScene: s } = window.__shredder;
    const r = s.engine.renderer;
    const users = new Map();
    const note = (scene, tag) => scene.traverse((o) => {
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of mats) {
        const props = r.properties.get(m);
        if (!props || !props.programs) continue;
        for (const p of props.programs.values()) {
          if (!users.has(p.id)) users.set(p.id, new Set());
          users.get(p.id).add(`${tag}:${m.type.replace('Mesh', '').replace('Material', '')}${o.isSkinnedMesh ? '/skin' : ''}${o.isInstancedMesh ? '/inst' : ''}:${(m.name || o.name || '?').slice(0, 18)}`);
        }
      }
    });
    note(s.scene, 'S'); note(s.thumbScene, 'T');
    return r.info.programs.map((p) => ({ id: p.id, name: p.name, used: p.usedTimes, users: [...(users.get(p.id) || [])].slice(0, 5) }));
  });
  console.log('bootMs', bootMs, 'atLaunch', JSON.stringify(atLaunch), 'inStage', JSON.stringify(await R.inventory(page)), 'errors', errors.length);
  const byName = {};
  for (const p of dump) byName[p.name] = (byName[p.name] || 0) + 1;
  console.log(JSON.stringify(byName));
  for (const p of dump) console.log(String(p.id).padStart(3), p.name.padEnd(24), String(p.used).padStart(3), p.users.join(' | '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
