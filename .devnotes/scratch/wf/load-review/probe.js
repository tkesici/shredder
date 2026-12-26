// Reviewer's probe (init script). Options come from window.__probeOpts = { noSpinner, autoEnter }.
(() => {
  const opts = window.__probeOpts || {};
  const now = () => performance.now();
  const P = (window.__P = {
    gl: [], // [t, name, inRaf, busy, onStage, label]
    counts: { createProgram: 0, linkProgram: 0, compileShader: 0, draws: 0, deleteProgram: 0 },
    frames: [], // last frames: [t, draws, ms]
    long: [], // [start, dur]
    tex: { live: 0, bytes: 0, created: 0 },
    rb: { bytes: 0 },
    reveal: null, stage: null, stagePainted: null, atReveal: null, label: '',
    firstPaint: null, marks: {},
  });
  // ---- long tasks
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) P.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!P.firstPaint || e.name === 'first-contentful-paint') P.firstPaint = Math.round(e.startTime); }).observe({ type: 'paint', buffered: true }); } catch (e) {}
  // ---- rAF
  let inRaf = false; let frameDraws = 0;
  const realRaf = window.requestAnimationFrame.bind(window); const realCancel = window.cancelAnimationFrame.bind(window);
  let held = new Map(); let heldId = 1e9; let holding = !!opts.noSpinner;
  const wrapCb = (cb) => (t) => { const outer = !inRaf; if (outer) { inRaf = true; frameDraws = 0; } const t0 = now(); try { cb(t); } finally { if (outer) { inRaf = false; P.frames.push([Math.round(t0), frameDraws, Math.round(now() - t0)]); if (P.frames.length > 400) P.frames.shift(); } } };
  window.requestAnimationFrame = (cb) => { if (holding) { const id = heldId++; held.set(id, cb); return id; } return realRaf(wrapCb(cb)); };
  window.cancelAnimationFrame = (id) => { if (held.delete(id)) return; realCancel(id); };
  const release = () => { holding = false; for (const cb of held.values()) realRaf(wrapCb(cb)); held.clear(); };
  // ---- GL
  const G = WebGL2RenderingContext.prototype;
  const wrap = (name, make) => { const orig = G[name]; G[name] = make(orig); };
  const busyNow = () => !!document.querySelector('.is-loading');
  const onStageNow = () => P.stage !== null;
  for (const name of ['createProgram', 'linkProgram', 'compileShader']) {
    wrap(name, (orig) => function (...a) { P.counts[name]++; P.gl.push([Math.round(now()), name, inRaf, busyNow(), onStageNow(), P.label]); return orig.apply(this, a); });
  }
  wrap('deleteProgram', (orig) => function (...a) { P.counts.deleteProgram++; return orig.apply(this, a); });
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) {
    wrap(name, (orig) => function (...a) { P.counts.draws++; frameDraws++; return orig.apply(this, a); });
  }
  const BPP = { 0x8058: 4, 0x8c43: 4, 0x8051: 3, 0x8c41: 3, 0x8229: 1, 0x822b: 2, 0x881a: 8, 0x8814: 16, 0x881b: 6, 0x8815: 12, 0x822d: 2, 0x822e: 4, 0x822f: 4, 0x8230: 8, 0x8c3a: 4, 0x81a5: 2, 0x81a6: 4, 0x8cac: 4, 0x88f0: 4, 0x8cad: 8, 0x1908: 4, 0x1907: 3, 0x1909: 1, 0x190a: 2, 0x1906: 1, 0x1903: 1, 0x8227: 2, 0x1902: 4, 0x84f9: 4, 0x8c3d: 4 };
  const texRec = new WeakMap(); const bound = {};
  const key = (t) => (t >= 0x8515 && t <= 0x851a ? 0x8513 : t);
  const add = (target, bytes, level0) => { const r = bound[key(target)]; if (!r) return; r.bytes += bytes; P.tex.bytes += bytes; if (level0) r.l0 += bytes; };
  wrap('createTexture', (orig) => function () { const t = orig.call(this); if (t) { texRec.set(t, { bytes: 0, l0: 0 }); P.tex.live++; P.tex.created++; } return t; });
  wrap('deleteTexture', (orig) => function (t) { const r = t && texRec.get(t); if (r) { P.tex.live--; P.tex.bytes -= r.bytes; texRec.delete(t); } return orig.call(this, t); });
  wrap('bindTexture', (orig) => function (target, t) { bound[target] = t ? texRec.get(t) || null : null; return orig.call(this, target, t); });
  wrap('texStorage2D', (orig) => function (target, levels, f, w, h) { let b = 0; for (let i = 0; i < levels; i++) b += Math.max(1, w >> i) * Math.max(1, h >> i); add(target, b * (BPP[f] || 4) * (target === 0x8513 ? 6 : 1), false); return orig.call(this, target, levels, f, w, h); });
  wrap('texStorage3D', (orig) => function (target, levels, f, w, h, d) { let b = 0; for (let i = 0; i < levels; i++) b += Math.max(1, w >> i) * Math.max(1, h >> i) * d; add(target, b * (BPP[f] || 4), false); return orig.call(this, target, levels, f, w, h, d); });
  wrap('texImage2D', (orig) => function (...a) { const [target, level, f] = a; let w = 0; let h = 0; if (a.length >= 9) { w = a[3]; h = a[4]; } else { const s = a[5]; if (s) { w = s.naturalWidth || s.videoWidth || s.width || 0; h = s.naturalHeight || s.videoHeight || s.height || 0; } } add(target, w * h * (BPP[f] || 4), level === 0); return orig.apply(this, a); });
  wrap('generateMipmap', (orig) => function (target) { const r = bound[key(target)]; if (r && r.l0 > 0 && !r.mipped) { r.mipped = true; const b = Math.round(r.l0 / 3); r.bytes += b; P.tex.bytes += b; } return orig.call(this, target); });
  wrap('renderbufferStorageMultisample', (orig) => function (target, samples, f, w, h) { P.rb.bytes += w * h * (BPP[f] || 4) * Math.max(1, samples); return orig.call(this, target, samples, f, w, h); });
  // ---- milestones from the DOM (same criterion for every build)
  const snapshot = () => ({
    t: Math.round(now()), programs: P.counts.createProgram - P.counts.deleteProgram, linked: P.counts.linkProgram, compiled: P.counts.compileShader,
    texLive: P.tex.live, texMiB: +(P.tex.bytes / 1048576).toFixed(1), rbMiB: +(P.rb.bytes / 1048576).toFixed(1),
    long: P.long.slice(),
    res: performance.getEntriesByType('resource').concat(performance.getEntriesByType('navigation')).map((e) => [e.name.replace(location.origin, ''), e.transferSize, e.encodedBodySize, Math.round(e.startTime), Math.round(e.responseEnd)]),
  });
  const check = () => {
    const l = document.getElementById('launchScreen'); if (!l) return;
    const hidden = l.classList.contains('hidden');
    if (P.reveal === null && !hidden) {
      P.reveal = now(); P.atReveal = snapshot(); release();
      if (opts.autoEnter) setTimeout(() => { P.clickAt = now(); document.getElementById('btnEnterStage').click(); }, opts.autoEnterDelay || 0);
    } else if (P.reveal !== null && P.stage === null && hidden) {
      P.stage = now(); P.atStage = snapshot();
      realRaf(() => realRaf(() => { P.stagePainted = now(); }));
    }
  };
  new MutationObserver(check).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
})();
