// Renderer-free harness: loads the game's own modules and assets through the worktree dev server,
// builds a GuitaristCharacter (scene graph only, no WebGL) and exposes everything on window.H.
const { chromium } = require('playwright');
const HARNESS_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>harness</title></head><body>
<script type="module">
  try {
    const src = await (await fetch('/src/game/GuitaristCharacter.ts')).text();
    const m = src.match(/from\\s+"([^"]*deps\\/three\\.js[^"]*)"/);
    const THREE = await import(m[1]);
    const opt0 = async (p) => { try { return await import(p); } catch (e) { return null; } };
    const AssetLoader = await import('/src/game/AssetLoader.ts');
    const GC = await import('/src/game/GuitaristCharacter.ts');
    const GHP = await import('/src/game/GuitarHoldPose.ts');
    const IK = await import('/src/engine/HumanIK.ts');
    const POV = await opt0('/src/game/PovViewmodel.ts');
    const chords = await import('/src/theory/chords.ts');
    const tunings = await import('/src/theory/tunings.ts');
    const opt = async (p) => { try { return await import(p); } catch (e) { console.log('optional import failed', p, String(e)); return null; } };
    const fingering = await opt('/src/theory/fingering.ts'); const FG = await opt('/src/game/FretboardGeometry.ts'); const FH = await opt('/src/game/FrettingHand.ts'); const GD = await opt('/src/game/GuitarDetail.ts');
    window.H = { THREE, AssetLoader, GC, GHP, IK, POV, chords, tunings, fingering, FG, FH, GD, threeUrl: m[1] };
    window.HREADY = true;
  } catch (e) { window.HERR = String(e && e.stack || e); }
</script></body></html>`;

async function openHarness(port, opts = {}) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 400 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error ' + m.text().slice(0, 400)); else if (opts.echo) console.log('[page]', m.text()); });
  await page.route('**/__harness.html', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: HARNESS_HTML }));
  const t0 = Date.now();
  await page.goto(`http://localhost:${port}/__harness.html`);
  await page.waitForFunction(() => window.HREADY || window.HERR, null, { timeout: 120000 });
  const err = await page.evaluate(() => window.HERR);
  if (err) throw new Error('harness failed: ' + err);
  // Assets: everything the stage bundle loads, with all four lead characters resident.
  await page.evaluate(async (chars) => {
    const H = window.H;
    H.assets = await (H.AssetLoader.loadCompleteStageBundle || H.AssetLoader.loadFirstScreenBundle)('strat', 'hall', 'alex', () => {}, () => {}); if (H.assets.getGuitar) for (const g of ['strat','sunburst','ibanez','acoustic','12string','classical','bass']) await H.assets.getGuitar(g);
    for (const c of chars) await H.assets.getCharacter(c);
  }, opts.chars || ['alex', 'devon', 'chloe', 'maya']);
  return { browser, page, errors, bootMs: Date.now() - t0 };
}
module.exports = { openHarness };
