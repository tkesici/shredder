// Third person against the trunk: same shots from two servers. usage: node tp.cjs outDir PORT label [PORT label]
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs'); const { execFileSync } = require('child_process');
(async () => {
  const out = process.argv[2]; fs.mkdirSync(out, { recursive: true }); const files = [];
  for (let a = 3; a + 1 < process.argv.length; a += 2) {
    const port = +process.argv[a]; const label = process.argv[a + 1];
    const { browser, page, errors } = await L.open(port);
    await L.enterStage(page, { char: 'alex', guitar: 'strat', cam: 0 });
    const key = async (k, ms = 50) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); };
    const grab = async (name) => { const data = await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => res(window.__shredder.stageScene.engine.renderer.domElement.toDataURL('image/jpeg', 0.9))))); const f = `${out}/${label}_${name}.jpg`; fs.writeFileSync(f, Buffer.from(data.split(',')[1], 'base64')); files.push(f); };
    await key('KeyK'); await page.waitForTimeout(1200); await grab('tps_C');
    await L.setCam(page, 2, 1500); await grab('front_C');
    await L.renderFrom(page, `${out}/${label}_lhand_C.jpg`, { pos: [0.25, 0.25, 0.55], bone: 'LeftHand', fov: 26 }); files.push(`${out}/${label}_lhand_C.jpg`);
    await L.renderFrom(page, `${out}/${label}_rhand.jpg`, { pos: [-0.15, 0.2, 0.5], bone: 'RightHand', fov: 26 }); files.push(`${out}/${label}_rhand.jpg`);
    await L.renderFrom(page, `${out}/${label}_body.jpg`, { pos: [0.6, 1.1, 1.7], target: [0, 1.0, 0], fov: 40 }); files.push(`${out}/${label}_body.jpg`);
    await page.keyboard.down('KeyD'); await page.waitForTimeout(1500); await L.renderFrom(page, `${out}/${label}_walk.jpg`, { pos: [0.6, 1.0, 1.7], target: [0, 0.95, 0], fov: 40 }); files.push(`${out}/${label}_walk.jpg`); await page.keyboard.up('KeyD');
    console.log(label, 'errors:', errors.filter((e) => !/404/.test(e)).slice(0, 4).join(' | ') || 'none');
    await browser.close();
  }
  execFileSync('python3', ['/tmp/claude-0/s/767637191183/scratchpad/tools/sheet.py', `${out}/sheet.jpg`, '6', '420', ...files]);
})().catch((e) => { console.error(e); process.exit(1); });
