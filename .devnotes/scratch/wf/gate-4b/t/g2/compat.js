// Gate-2 shim: lets the reviewers' tools (written against the trunk's FrettingHand internals) read the candidate's.
(function () {
  const mem = (fh) => { let m = null; if (fh && fh.memories) for (const [st, me] of fh.memories) if (st.spec === fh.spec) m = me; return m; };
  const isPlacement = (k) => k && k.wrist && k.angles;
  const idleOf = (me) => me.idle.get(3) || [...me.idle.values()][0];
  const resolve = (me, f) => { let k = me.held.get(f); for (let i = 0; i < 6; i++) { if (k === undefined) return undefined; if (k === null) return idleOf(me); if (isPlacement(k)) return k; if (!k.placements || k.placements.length === 0) return idleOf(me); k = me.held.get(k); } return undefined; };
  window.__mem = mem;
  window.__q = (fh) => { if (!fh.memories) return fh.announced.length; const me = mem(fh); return me && me.announcement === fh.announcement ? fh.announced.length - me.prepared : fh.announced.length; };
  window.__compatFH = (fh) => {
    if (!fh || !fh.memories || fh.__compat) return fh; fh.__compat = true;
    Object.defineProperty(fh, 'placements', { get() { const me = mem(fh); return { get: (f) => (me ? resolve(me, f) : undefined), has: (f) => !!me && me.held.has(f), get size() { return me ? me.held.size : 0; } }; } });
    Object.defineProperty(fh, 'restPlacements', { get() { const me = mem(fh); return { get: (k) => (me ? me.idle.get(k) || idleOf(me) : undefined) }; } });
    return fh;
  };
  if (window.RV && window.RV.ctx) { const ctx0 = window.RV.ctx; window.RV.ctx = function (kind) { const c = ctx0(kind); window.__compatFH(c.fh); return c; }; }
})();
