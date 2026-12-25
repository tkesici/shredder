// Launch screen now against the trunk. usage: node launch.cjs outDir PORT label PORT label
const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs'); const fs = require('fs'); const { execFileSync } = require('child_process');
(async () => {
  const out = process.argv[2]; fs.mkdirSync(out, { recursive: true }); const files = [];
  for (let a = 3; a + 1 < process.argv.length; a += 2) {
    const port = +process.argv[a]; const label = process.argv[a + 1];
    const { browser, page, errors } = await L.open(port);
    await page.waitForTimeout(2500);
    const info = await page.evaluate(() => { const s = window.__shredder.stageScene; return { fov: s.camera.fov, near: s.camera.near }; });
    await L.shot(page, `${out}/${label}_launch.jpg`); files.push(`${out}/${label}_launch.jpg`);
    console.log(label, JSON.stringify(info), 'errors:', errors.filter((e) => !/404/.test(e)).slice(0, 4).join(' | ') || 'none');
    await browser.close();
  }
  execFileSync('python3', ['/tmp/claude-0/s/767637191183/scratchpad/tools/sheet.py', `${out}/sheet.jpg`, '2', '800', ...files]);
})().catch((e) => { console.error(e); process.exit(1); });
