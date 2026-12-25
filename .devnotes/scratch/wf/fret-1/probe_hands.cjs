const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors, bootMs } = await openHarness(+process.argv[2] || 5181);
  console.log('bootMs', bootMs);
  const info = await page.evaluate(() => {
    const H = window.H; const T = H.THREE; const out = {};
    const f = (x) => +x.toFixed(4);
    for (const id of ['alex', 'devon', 'chloe', 'maya']) {
      const tpl = H.assets.getCharacterSync(id).template;
      tpl.updateMatrixWorld(true);
      const o = {};
      const hand = tpl.getObjectByName('LeftHand');
      o.handWorldScale = f(new T.Vector3().setFromMatrixColumn(hand.matrixWorld, 0).length());
      o.handParentChain = []; let p = hand; while (p) { o.handParentChain.push(p.name + (p.scale.x !== 1 ? `(s${f(p.scale.x)})` : '')); p = p.parent; }
      o.handChildren = hand.children.map((c) => c.name);
      const bones = {};
      hand.traverse((b) => { if (b === hand) return; bones[b.name] = { parent: b.parent.name, pos: b.position.toArray().map(f), len: f(b.position.length()), q: b.quaternion.toArray().map(f) }; });
      o.bones = bones;
      const arm = H.IK.createArmRig(tpl, 'Left');
      o.rig = { handFingerAxis: arm.handFingerAxis.toArray().map(f), handPalmAxis: arm.handPalmAxis.toArray().map(f), handThumbSideAxis: arm.handThumbSideAxis.toArray().map(f), foreAxis: arm.foreAxis.toArray().map(f), forePalmAxis: arm.forePalmAxis.toArray().map(f),
        fingers: arm.fingers.map((c) => ({ lengths: c.lengths.map(f), axes: c.axes.map((a) => a.toArray().map(f)), knuckle: c.joints[0].position.toArray().map(f) })),
        thumb: { lengths: arm.thumb.lengths.map(f), axes: arm.thumb.axes.map((a) => a.toArray().map(f)), base: arm.thumb.joints[0].position.toArray().map(f) } };
      // meshes that carry the left hand
      o.meshes = [];
      tpl.traverse((m) => {
        if (!m.isSkinnedMesh) return;
        const names = m.skeleton.bones.map((b) => b.name);
        const handIdx = new Set(names.map((n, i) => (/^LeftHand/.test(n) ? i : -1)).filter((i) => i >= 0));
        const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; let n = 0;
        for (let i = 0; i < si.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (handIdx.has(si.getComponent(i, k))) w += sw.getComponent(i, k); if (w > 0.5) n++; }
        o.meshes.push({ name: m.name, verts: si.count, leftHandVerts: n, visible: m.visible, mat: m.material && m.material.name, tris: m.geometry.index ? m.geometry.index.count / 3 : si.count / 3 });
      });
      out[id] = o;
    }
    return out;
  });
  for (const [id, o] of Object.entries(info)) {
    console.log('=====', id, 'handWorldScale', o.handWorldScale);
    console.log('chain', o.handParentChain.join(' < '));
    console.log('children', o.handChildren.join(','));
    for (const [n, b] of Object.entries(o.bones)) console.log('  ', n.padEnd(22), 'parent', b.parent.padEnd(20), 'pos', JSON.stringify(b.pos), 'len', b.len, 'q', JSON.stringify(b.q));
    console.log('rig', JSON.stringify(o.rig));
    console.log('meshes', JSON.stringify(o.meshes));
  }
  if (errors.length) console.log(errors);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
