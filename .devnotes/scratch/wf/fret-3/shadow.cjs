// Own shadow in first person and shadow flags of the lead's meshes. usage: node shadow.cjs PORT outDir
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs'); const { execFileSync } = require('child_process');
(async () => {
  const port = +process.argv[2]; const out = process.argv[3]; fs.mkdirSync(out, { recursive: true });
  const { browser, page, errors } = await L.open(port);
  await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 1 });
  const grab = async (name) => { const data = await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => res(window.__shredder.stageScene.engine.renderer.domElement.toDataURL('image/jpeg', 0.9))))); const f = `${out}/${name}.jpg`; fs.writeFileSync(f, Buffer.from(data.split(',')[1], 'base64')); return f; };
  const key = async (k, ms = 50) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); };
  await key('KeyK'); await page.waitForTimeout(1200);
  const flags = await page.evaluate(() => { const g = window.__shredder.stageScene.guitarist; let meshes = 0, cast = 0, receive = 0, hidden = 0; g.root.traverse((m) => { if (!m.isMesh) return; meshes++; if (m.castShadow) cast++; if (m.receiveShadow) receive++; let v = true; for (let o = m; o; o = o.parent) if (!o.visible) v = false; if (!v) hidden++; }); return { meshes, cast, receive, hidden, skeletons: (() => { let n = 0; window.__shredder.stageScene.scene.traverse((o) => { if (o.isSkinnedMesh) n++; }); return n; })() }; });
  console.log('lead meshes', JSON.stringify(flags));
  const files = [];
  const look = async (yawDeg, pitchDeg, name) => { await page.evaluate(({ y, p }) => { const s = window.__shredder.stageScene; s.lookYaw = y * Math.PI / 180; s.lookPitch = p * Math.PI / 180; }, { y: yawDeg, p: pitchDeg }); await page.waitForTimeout(1500); files.push(await grab(name)); };
  await look(180, -38, 'back_floor'); await look(180, -62, 'back_down'); await look(90, -40, 'side'); await look(0, -64, 'front_down'); await look(0, 20, 'up');
  execFileSync('python3', ['/tmp/claude-0/s/767637191183/scratchpad/tools/sheet.py', `${out}/sheet.jpg`, '5', '480', ...files]);
  console.log('errors:', errors.filter((e) => !/404/.test(e)).slice(0, 6).join(' | ') || 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
