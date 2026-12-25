const { openHarness } = require('./h.cjs');
(async () => {
  const { browser, page, errors } = await openHarness(+process.argv[2] || 5181);
  const info = await page.evaluate(() => {
    const H = window.H; const T = H.THREE; const out = {}; const mm = (x) => +(x * 1000).toFixed(1); const deg = (x) => +(x * 180 / Math.PI).toFixed(1);
    for (const id of ['alex', 'devon', 'chloe', 'maya']) {
      const tpl = H.assets.getCharacterSync(id).template; tpl.updateMatrixWorld(true);
      const arm = H.IK.createArmRig(tpl, 'Left'); const t0 = performance.now(); const hand = H.IK.createHandModel(tpl, arm); const ms = performance.now() - t0;
      const o = { ms: +ms.toFixed(2), palm: [mm(hand.palmHalfThickness), mm(hand.palmOffset)], digits: [] };
      for (const d of [...hand.fingers, hand.thumb]) {
        const bind = d.chain.joints.map((j) => j.quaternion.clone());
        H.IK.poseDigit(d, d.restAngles, 0);
        const err = d.chain.joints.map((j, k) => deg(2 * Math.acos(Math.min(1, Math.abs(j.quaternion.dot(bind[k]))))));
        d.chain.joints.forEach((j, k) => j.quaternion.copy(bind[k]));
        o.digits.push({ rest: d.restAngles.map(deg), bindErrDeg: err, L: d.chain.lengths.map(mm), radii: d.radii.map(mm), flesh: d.fleshOffsets.map(mm), tipLen: mm(d.tipLength), tipC: d.tipCentre.toArray().map(mm), tipR: mm(d.tipRadius), nSkin: d.tipSkin.length / 3 });
      }
      out[id] = o;
    }
    return out;
  });
  for (const [id, o] of Object.entries(info)) { console.log('=====', id, 'createHandModel ms', o.ms, 'palm half thickness/offset', JSON.stringify(o.palm)); for (const d of o.digits) console.log('  ', JSON.stringify(d)); }
  if (errors.length) console.log(errors.filter((e) => !/404/.test(e)));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
