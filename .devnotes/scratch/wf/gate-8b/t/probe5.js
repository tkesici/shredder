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
  const snap = () => ({ t: Math.round(performance.now()), live: P.n.createProgram - P.n.deleteProgram, n: { ...P.n } });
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
