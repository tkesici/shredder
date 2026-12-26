// gate-5b probe (init script): window.__o = { hold, enter }
(() => {
  const o = window.__o || {};
  const P = (window.__G = { n: { createProgram: 0, linkProgram: 0, compileShader: 0, deleteProgram: 0, createShader: 0 }, after: [], long: [], reveal: null, stage: null, painted: null, click: null, atReveal: null, atStage: null, stageFlag: false });
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) P.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
  let inRaf = false;
  const raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window);
  let holding = !!o.hold; const held = new Map(); let hid = 2e9;
  const w = (cb) => (t) => { const outer = !inRaf; inRaf = true; try { cb(t); } finally { if (outer) inRaf = false; } };
  window.requestAnimationFrame = (cb) => { if (holding) { const id = hid++; held.set(id, cb); return id; } return raf(w(cb)); };
  window.cancelAnimationFrame = (id) => { if (!held.delete(id)) caf(id); };
  const G = WebGL2RenderingContext.prototype;
  for (const k of ['createProgram', 'linkProgram', 'compileShader', 'deleteProgram', 'createShader']) {
    const orig = G[k]; G[k] = function (...a) { P.n[k]++; if (P.stageFlag && k !== 'deleteProgram') P.after.push([Math.round(performance.now()), k, inRaf, !!document.querySelector('.is-loading'), window.__label || '']); return orig.apply(this, a); };
  }

  const BPP = { 0x8058: 4, 0x8C43: 4, 0x881A: 8, 0x8814: 16, 0x8229: 1, 0x822B: 2, 0x822D: 2, 0x822F: 4, 0x822E: 4, 0x8230: 8, 0x8051: 3, 0x8C41: 3, 0x81A6: 4, 0x88F0: 4, 0x81A5: 2, 0x8CAC: 4, 0x8C3A: 4, 0x881B: 6, 0x8815: 12, 0x1908: 4, 0x1907: 3, 0x1909: 1, 0x190A: 2, 0x8D62: 2, 0x8056: 2, 0x8057: 2 };
  const TB = (P.tex = { live: 0, bytes: 0, map: new Map(), bound: new Map(), unit: 0x84C0, unk: 0 });
  const bpp = (f) => { if (BPP[f] === undefined) { TB.unk++; return 4; } return BPP[f]; };
  const cur = (target) => TB.bound.get(TB.unit + ':' + (target >= 0x8515 && target <= 0x851A ? 0x8513 : target));
  const setB = (t, lvl, b) => { if (!t) return; let m = TB.map.get(t); if (!m) { m = new Map(); TB.map.set(t, m); } TB.bytes -= m.get(lvl) || 0; m.set(lvl, b); TB.bytes += b; };
  const oc = G.createTexture, od = G.deleteTexture, ob = G.bindTexture, oa = G.activeTexture, os2 = G.texStorage2D, os3 = G.texStorage3D, oi2 = G.texImage2D, oi3 = G.texImage3D, oci = G.compressedTexImage2D;
  G.createTexture = function () { const t = oc.call(this); TB.live++; return t; };
  G.deleteTexture = function (t) { if (t) { const m = TB.map.get(t); if (m) for (const b of m.values()) TB.bytes -= b; TB.map.delete(t); TB.live--; } return od.call(this, t); };
  G.activeTexture = function (u) { TB.unit = u; return oa.call(this, u); };
  G.bindTexture = function (tg, t) { TB.bound.set(TB.unit + ':' + tg, t); return ob.call(this, tg, t); };
  G.texStorage2D = function (tg, levels, f, w, h) { let s = 0; for (let l = 0; l < levels; l++) s += Math.max(1, w >> l) * Math.max(1, h >> l) * bpp(f); if (tg === 0x8513) s *= 6; setB(cur(tg), 's', s); return os2.apply(this, arguments); };
  G.texStorage3D = function (tg, levels, f, w, h, d) { let s = 0; for (let l = 0; l < levels; l++) s += Math.max(1, w >> l) * Math.max(1, h >> l) * (tg === 0x806F ? Math.max(1, d >> l) : d) * bpp(f); setB(cur(tg), 's', s); return os3.apply(this, arguments); };
  G.texImage2D = function (tg, lvl, f) { let w, h; if (arguments.length >= 8) { w = arguments[3]; h = arguments[4]; } else { const src = arguments[5]; w = src.videoWidth || src.naturalWidth || src.width; h = src.videoHeight || src.naturalHeight || src.height; } setB(cur(tg), tg + ':' + lvl, w * h * bpp(f)); return oi2.apply(this, arguments); };
  G.texImage3D = function (tg, lvl, f, w, h, d) { setB(cur(tg), tg + ':' + lvl, w * h * d * bpp(f)); return oi3.apply(this, arguments); };
  G.compressedTexImage2D = function (tg, lvl, f, w, h, b, data) { setB(cur(tg), tg + ':' + lvl, data ? data.byteLength : 0); return oci.apply(this, arguments); };
  P.texMiB = () => +(TB.bytes / 1048576).toFixed(1);
  const snap = () => ({ t: Math.round(performance.now()), live: P.n.createProgram - P.n.deleteProgram, n: { ...P.n }, texLive: P.tex.live, texMiB: P.texMiB(), texUnk: P.tex.unk });
  new MutationObserver(() => {
    const l = document.getElementById('launchScreen'); if (!l) return; const hidden = l.classList.contains('hidden');
    if (P.reveal === null && !hidden) {
      P.reveal = performance.now(); P.atReveal = snap(); holding = false; for (const cb of held.values()) raf(w(cb)); held.clear();
      if (o.enter) setTimeout(() => { P.click = performance.now(); document.getElementById('btnEnterStage').click(); }, 0);
    } else if (P.reveal !== null && P.stage === null && hidden) {
      P.stage = performance.now(); P.atStage = snap(); P.stageFlag = true; raf(() => raf(() => { P.painted = performance.now(); }));
    }
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
})();
