const L = require('/tmp/claude-0/s/767637191183/scratchpad/tools/lib.cjs');
const fs = require('fs'); const path = require('path');
const D = '/tmp/claude-0/s/767637191183/scratchpad/wf/fret-3-review';
async function boot(port, opts = {}, stage = {}) {
  const o = await L.open(port, opts);
  await L.enterStage(o.page, Object.assign({ char: 'alex', guitar: 'strat', cam: 1 }, stage));
  await o.page.addScriptTag({ path: D + '/rv.js' });
  return o;
}
function save(file, dataUrl) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64')); }
const OPEN = { E: [0, 0, 1, 2, 2, 0], Em: [0, 0, 0, 2, 2, 0], A: [0, 2, 2, 2, 0, -1], Am: [0, 1, 2, 2, 0, -1], D: [2, 3, 2, 0, -1, -1], Dm: [1, 3, 2, 0, -1, -1], G: [3, 0, 0, 0, 2, 3], C: [0, 1, 0, 2, 3, -1], F: [1, 1, 2, 3, 3, 1], B7: [2, 0, 2, 1, 2, -1] };
const POWER = { E5: [-1, -1, -1, 2, 2, 0], F5: [-1, -1, -1, 3, 3, 1], 'F#5': [-1, -1, -1, 4, 4, 2], G5: [-1, -1, -1, 5, 5, 3], A5: [-1, -1, 2, 2, 0, -1], B5: [-1, -1, 4, 4, 2, -1], C5: [-1, -1, 5, 5, 3, -1], D5: [-1, -1, 7, 7, 5, -1], E5H: [-1, -1, 9, 9, 7, -1], G5H: [-1, -1, 12, 12, 10, -1] };
module.exports = { L, boot, save, OPEN, POWER, D };
