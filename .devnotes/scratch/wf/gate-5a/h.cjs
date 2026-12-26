// Gate 5a harness: production builds, real clicks and keys, DOM state sampler (no dev handle in production).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const OUT = path.join(__dirname, 'out');

const SAMPLER = () => {
  window.__T = [];
  const snap = () => {
    const b = document.getElementById('btnEnterStage');
    const l = document.getElementById('launchScreen');
    if (!b || !l) return null;
    const act = (sel, key) => [...document.querySelectorAll(sel + '.active')].map((e) => e.dataset[key]).join(',');
    return {
      enter: b.textContent.trim(),
      enterBusy: b.classList.contains('is-loading'),
      loading: [...document.querySelectorAll('.is-loading')].map((e) => e.dataset.guitar || e.dataset.venue || e.dataset.char || (e.dataset.stageGuitar && 'sg:' + e.dataset.stageGuitar) || (e.dataset.stageVenue && 'sv:' + e.dataset.stageVenue) || e.id).join(','),
      notices: [...document.querySelectorAll('#toastContainer > div')].map((e) => e.textContent).join(' | '),
      ready: (document.getElementById('stageReadyText') || {}).textContent || '',
      boot: document.getElementById('bootLoaderScreen') ? (document.getElementById('bootLoaderPct').textContent + ' ' + document.getElementById('bootLoaderStatus').textContent) : '',
      revealed: !l.classList.contains('hidden'),
      hud: !document.getElementById('hudRoot').classList.contains('hidden'),
      rig: document.getElementById('hudRigSub').textContent,
      chord: document.getElementById('hudChord').textContent,
      view: (document.getElementById('btnHudView') || {}).textContent,
      g: act('[data-guitar]', 'guitar'), v: act('[data-venue]', 'venue'), c: act('[data-char]', 'char'), hw: act('[data-headwear]', 'headwear'),
      sg: act('[data-stage-guitar]', 'stageGuitar'), sv: act('[data-stage-venue]', 'stageVenue'),
      fatal: !document.getElementById('fatalError').classList.contains('hidden') ? document.getElementById('fatalErrorDetail').textContent : '',
      vis: document.visibilityState,
    };
  };
  window.__snap = snap;
  setInterval(() => {
    const s = snap(); if (!s) return;
    const j = JSON.stringify(s);
    if (window.__lastJ !== j) { window.__lastJ = j; window.__T.push([Math.round(performance.now()), s]); }
  }, 50);
};

async function launch({ w = 1280, h = 720, dpr = 1, profile = null, name = 'x' } = {}) {
  const dir = path.join(OUT, name); fs.mkdirSync(dir, { recursive: true });
  let browser, ctx;
  if (profile) { ctx = await chromium.launchPersistentContext(profile, { args: GL_ARGS, viewport: { width: w, height: h }, deviceScaleFactor: dpr }); browser = ctx; }
  else { browser = await chromium.launch({ args: GL_ARGS }); ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr }); }
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = []; const reqs = []; const failed = [];
  const hook = (p) => {
    p.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message.slice(0, 300)));
    p.on('console', (m) => { if (m.type() === 'error') errors.push('console.error ' + m.text().slice(0, 300)); });
    p.on('request', (r) => { const u = r.url().replace(/^https?:\/\/[^/]+/, ''); reqs.push(u); });
    p.on('requestfailed', (r) => failed.push(r.url().replace(/^https?:\/\/[^/]+/, '') + ' ' + (r.failure() || {}).errorText));
  };
  hook(page);
  await ctx.addInitScript(SAMPLER);
  return { browser, ctx, page, errors, reqs, failed, dir, hook };
}

const snap = (page) => page.evaluate(() => window.__snap && window.__snap());
const timeline = (page) => page.evaluate(() => window.__T);
const waitReveal = (page, timeout = 240000) => page.waitForFunction(() => { const l = document.getElementById('launchScreen'); return l && !l.classList.contains('hidden'); }, null, { timeout, polling: 50 });
const waitStage = (page, timeout = 200000) => page.waitForFunction(() => !document.getElementById('hudRoot').classList.contains('hidden'), null, { timeout, polling: 50 });
const waitIdle = async (page, timeout = 150000) => {
  const t0 = Date.now();
  try { await page.waitForFunction(() => document.querySelectorAll('.is-loading').length === 0, null, { timeout, polling: 100 }); return Date.now() - t0; } catch (e) { return -1; }
};
const waitNoNotice = async (page, timeout = 15000) => {
  try { await page.waitForFunction(() => document.querySelectorAll('#toastContainer > div').length === 0, null, { timeout, polling: 100 }); return true; } catch (e) { return false; }
};
async function shot(page, file, clip) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try { await page.screenshot({ path: file, type: 'jpeg', quality: 85, timeout: 60000, clip }); } catch (e) { return 'SHOTFAIL ' + e.message.slice(0, 80); }
  return file;
}
/** Camera through the game's own key: V cycles TPS -> POV -> Front -> Arena; reads the HUD label. */
async function camTo(page, label, max = 5) {
  for (let i = 0; i < max; i++) {
    const v = await page.evaluate(() => document.getElementById('btnHudView').textContent.trim());
    if (v === label) return true;
    await page.keyboard.press('KeyV'); await page.waitForTimeout(700);
  }
  return false;
}
/** A pick on the stage through the settings drawer with real clicks. */
async function stagePick(page, selectors) {
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  for (const s of selectors) { await page.click(s, { timeout: 20000 }); await page.waitForTimeout(150); }
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
}
function save(dir, name, obj) { fs.writeFileSync(path.join(dir, name), JSON.stringify(obj, null, 1)); }
const compact = (T) => (T || []).map(([t, s]) => `${t} E[${s.enter}${s.enterBusy ? '*' : ''}] L[${s.loading}] N[${s.notices}] R[${s.ready}] B[${s.boot}] rev=${+s.revealed} hud=${+s.hud} sel=${s.g}/${s.v}/${s.c}/${s.hw} stage=${s.sg}/${s.sv} rig=${s.rig} chord=${s.chord} view=${s.view}${s.fatal ? ' FATAL ' + s.fatal : ''}${s.vis !== 'visible' ? ' vis=' + s.vis : ''}`);

module.exports = { chromium, GL_ARGS, OUT, launch, snap, timeline, waitReveal, waitStage, waitIdle, waitNoNotice, shot, camTo, stagePick, save, compact };
