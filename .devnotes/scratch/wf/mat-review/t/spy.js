// mat-review spy (init script): GL object counts, compile/link log, estimated texture bytes; snapshots at reveal and stage entry.
(() => {
  const P = WebGL2RenderingContext.prototype;
  const s = (window.__spy = { n: { createProgram: 0, linkProgram: 0, compileShader: 0 }, live: { tex: 0, buf: 0, vao: 0, fb: 0, rb: 0, prog: 0, shader: 0 }, log: [], rec: false, label: '', texBytes: 0, atReveal: null, atStage: null, draws: 0 });
  for (const k of Object.keys(s.n)) { const o = P[k]; P[k] = function (...a) { s.n[k]++; if (s.rec) s.log.push([s.label, k, !!document.querySelector('.is-loading')]); return o.apply(this, a); }; }
  for (const [c, d, k] of [['createTexture', 'deleteTexture', 'tex'], ['createBuffer', 'deleteBuffer', 'buf'], ['createVertexArray', 'deleteVertexArray', 'vao'], ['createFramebuffer', 'deleteFramebuffer', 'fb'], ['createRenderbuffer', 'deleteRenderbuffer', 'rb'], ['createProgram', 'deleteProgram', 'prog'], ['createShader', 'deleteShader', 'shader']]) {
    const oc = P[c], od = P[d]; P[c] = function (...a) { s.live[k]++; return oc.apply(this, a); };
    P[d] = function (o) { if (o) { s.live[k]--; if (k === 'tex' && bytes.has(o)) { s.texBytes -= bytes.get(o); bytes.delete(o); } } return od.call(this, o); };
  }
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[n]; P[n] = function (...a) { s.draws++; return o.apply(this, a); }; }
  const BPP = { 0x8058: 4, 0x8C43: 4, 0x8051: 3, 0x8C41: 3, 0x881A: 8, 0x8814: 16, 0x8229: 1, 0x822B: 2, 0x822D: 2, 0x822E: 4, 0x822F: 4, 0x8230: 8, 0x81A5: 2, 0x81A6: 4, 0x8CAC: 4, 0x88F0: 4, 0x8C3A: 4, 0x1908: 4, 0x1907: 3, 0x8D62: 2, 0x881B: 6, 0x8815: 12, 0x1909: 1, 0x190A: 2 };
  const bpp = (f) => BPP[f] || 4;
  const bytes = new Map(); const bound = {};
  const tgt = (t) => (t >= 0x8515 && t <= 0x851A ? 0x8513 : t);
  const set = (t, b) => { const tex = bound[tgt(t)]; if (!tex) return; const old = bytes.get(tex) || 0; bytes.set(tex, b); s.texBytes += b - old; };
  const add = (t, b) => { const tex = bound[tgt(t)]; if (!tex) return; bytes.set(tex, (bytes.get(tex) || 0) + b); s.texBytes += b; };
  const ob = P.bindTexture; P.bindTexture = function (t, tex) { bound[t] = tex; return ob.call(this, t, tex); };
  const chain = (w, h, levels) => { let b = 0; for (let i = 0; i < levels; i++) { b += Math.max(1, w >> i) * Math.max(1, h >> i); } return b; };
  const o2 = P.texStorage2D; P.texStorage2D = function (t, levels, f, w, h) { set(t, chain(w, h, levels) * bpp(f) * (t === 0x8513 ? 6 : 1)); return o2.call(this, t, levels, f, w, h); };
  const o3 = P.texStorage3D; P.texStorage3D = function (t, levels, f, w, h, d) { set(t, chain(w, h, levels) * bpp(f) * d); return o3.call(this, t, levels, f, w, h, d); };
  const oi = P.texImage2D; P.texImage2D = function (...a) { const [t, level, f] = a; if (level === 0) { let w, h; if (a.length >= 9) { w = a[3]; h = a[4]; } else { const src = a[5]; w = src.videoWidth || src.naturalWidth || src.width; h = src.videoHeight || src.naturalHeight || src.height; } if (t === 0x0DE1) set(t, w * h * bpp(f)); else add(t, w * h * bpp(f)); } return oi.apply(this, a); };
  const oi3 = P.texImage3D; P.texImage3D = function (...a) { if (a[1] === 0) set(a[0], a[3] * a[4] * a[5] * bpp(a[2])); return oi3.apply(this, a); };
  const og = P.generateMipmap; P.generateMipmap = function (t) { const tex = bound[t]; if (tex && bytes.has(tex) && !tex.__mip) { const b = bytes.get(tex); const extra = Math.round(b / 3); bytes.set(tex, b + extra); s.texBytes += extra; tex.__mip = true; } return og.call(this, t); };
  s.snap = () => ({ t: Math.round(performance.now()), n: { ...s.n }, live: { ...s.live }, texMiB: +(s.texBytes / 1048576).toFixed(1) });
  s.top = (k = 12) => [...bytes.values()].sort((a, b) => b - a).slice(0, k).map((b) => +(b / 1048576).toFixed(2));
  new MutationObserver(() => {
    const l = document.getElementById('launchScreen'); if (!l) return; const hidden = l.classList.contains('hidden');
    if (!s.atReveal && !hidden) { s.atReveal = s.snap(); s.atReveal.sizes = [...bytes.values()].sort((a, b) => b - a); } else if (s.atReveal && !s.atStage && hidden) s.atStage = s.snap();
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
})();
