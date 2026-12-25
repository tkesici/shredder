// usage: node ldr.cjs <port> <outDir>  -> renders with the 8-bit fallback forced (no multisampled float buffers reported)
const R = require('/tmp/claude-0/s/767637191183/scratchpad/wf/render-1/rl.cjs');
const INIT = () => {
  const orig = WebGL2RenderingContext.prototype.getInternalformatParameter;
  WebGL2RenderingContext.prototype.getInternalformatParameter = function (target, format, pname) {
    if (format === this.R11F_G11F_B10F) return new Int32Array(0);
    return orig.call(this, target, format, pname);
  };
};
(async () => {
  const [port, out] = process.argv.slice(2);
  const { browser, page, errors, bootMs } = await R.open(+port, { init: INIT });
  await page.waitForTimeout(800);
  await R.shot(page, `${out}/ldr_launch.jpg`);
  await R.enterStage(page, { char: 'alex', guitar: 'strat', venue: 'hall', cam: 2, settleMs: 2500 });
  await R.shot(page, `${out}/ldr_front.jpg`);
  await R.setCam(page, 0, 2400);
  await R.shot(page, `${out}/ldr_tps.jpg`);
  const formats = await page.evaluate(() => { const e = window.__shredder.stageScene.engine; return { scene: e.sceneTarget.texture.internalFormat || String(e.sceneTarget.texture.type), colorSpace: e.sceneTarget.texture.colorSpace }; });
  console.log(JSON.stringify({ bootMs, formats, errors: errors.filter((e) => !/ReadPixels/.test(e)) }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
