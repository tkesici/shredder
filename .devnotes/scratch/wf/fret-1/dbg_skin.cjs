const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181, { echo: true, chars: ['alex'] });
  await page.addScriptTag({ path: __dirname + '/fh_lib.js' });
  const out = await page.evaluate(() => {
    const H = window.H, M = window.M, T = H.THREE; const ctx = M.make('alex', 'strat'); const s = ctx.spec; const fh = M.fh(ctx); const lines = [];
    const ch = H.chords.CHORD_BANKS.open.find((c) => c.name === 'A'); ctx.gc.triggerStrum('down', ch.frets); M.step(ctx, 17); M.skin(ctx);
    const dm = ctx.handModel.fingers[0]; const j3 = dm.chain.joints[2]; const jp = j3.getWorldPosition(new T.Vector3()).applyMatrix4(ctx.inv);
    // actual distal verts in guitar space
    const act = []; for (const sk of ctx.skin) for (let i = 0; i < sk.verts.length; i++) if (sk.slots[i] === 2) act.push([sk.pos[i * 3] - jp.x, sk.pos[i * 3 + 1] - jp.y, sk.pos[i * 3 + 2] - jp.z].map(M.mm));
    lines.push('actual distal verts rel joint (guitar axes), n=' + act.length + ': ' + JSON.stringify(act.slice(0, 12)));
    lines.push('max dist ' + Math.max(...act.map((v) => Math.hypot(...v))).toFixed(1));
    // model: tipSkin through solver frame
    fh.computeDigit(dm, 0); const mod = []; const ts = dm.tipSkin; for (let v = 0; v < ts.length; v += 3) mod.push([0, 1, 2].map((k) => M.mm((ts[v] * fh.digitAlong.getComponent(k) + ts[v + 1] * fh.digitAcross.getComponent(k) + ts[v + 2] * fh.digitHinge.getComponent(k)) * fh.unit)));
    lines.push('model distal verts (n=' + mod.length + '): ' + JSON.stringify(mod.slice(0, 12)));
    lines.push('tris with distal: ' + ctx.skin.map((sk) => { let n = 0; for (let i = 0; i < sk.tris.length; i += 3) if (sk.slots[sk.tris[i]] === 2 || sk.slots[sk.tris[i + 1]] === 2 || sk.slots[sk.tris[i + 2]] === 2) n++; return sk.mesh.name + ':' + n + '/' + sk.tris.length / 3; }).join(' '));
    // triangle whose sample is lowest
    let low = [0, 0, 1e9], lowSlots = null;
    for (const sk of ctx.skin) for (let i = 0; i < sk.tris.length; i += 3) { const a = sk.tris[i], b = sk.tris[i + 1], c = sk.tris[i + 2]; if (sk.slots[a] !== 2 && sk.slots[b] !== 2 && sk.slots[c] !== 2) continue; for (const v of [a, b, c]) if (sk.pos[v * 3 + 2] < low[2]) { low = [sk.pos[v * 3], sk.pos[v * 3 + 1], sk.pos[v * 3 + 2]]; lowSlots = [sk.slots[a], sk.slots[b], sk.slots[c], sk.mesh.name]; } }
    lines.push('lowest vertex among distal triangles ' + JSON.stringify(low.map(M.mm)) + ' slots ' + JSON.stringify(lowSlots));
    return lines.join('\n');
  });
  console.log(out);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
