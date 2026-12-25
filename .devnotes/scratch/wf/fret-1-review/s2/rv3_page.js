// Successor's page-side additions (load after rv_page.js and RV.init()).
(function () {
  const RV = window.RV; const X = (window.X = {});
  X.frame = 0; X.log = []; X.solves = []; X.hits = [];
  /** Deterministic clock: the scheduling code reads performance.now(); frames advance it by dt. */
  X.fakeClock = function (on) {
    if (on && !X.realNow) { X.realNow = performance.now.bind(performance); X.now = X.realNow(); performance.now = () => X.now; }
    if (!on && X.realNow) { delete performance.now; X.realNow = null; }
  };
  X.rnow = () => (X.realNow ? X.realNow() : performance.now());
  X.kindOf = function (fh) { for (const k of ['lead', 'pov', 'bassist']) { try { if (RV.ctx(k).fh === fh) return k; } catch (e) {} } return '?'; };
  const SN = ['e', 'B', 'G', 'D', 'A', 'E'];
  X.label = (f) => !f ? 'rest' : f.placements.length === 0 ? 'OPEN' : f.placements.map((p) => `${p.finger}:${SN[p.string - 1]}/${p.fret}${p.barreToString !== p.string ? '..' + SN[p.barreToString - 1] : ''}`).join(' ');
  /** Records every search: frame, which hand, what for, real milliseconds, unmet requirements. */
  X.instrument = function () {
    const proto = RV.ctx('lead').fh.constructor.prototype; if (proto.__x) return; proto.__x = true;
    const solve = proto.solve;
    proto.solve = function (m, spec, fingering, restFret, pole) {
      const t0 = X.rnow(); const r = solve.call(this, m, spec, fingering, restFret, pole); const ms = X.rnow() - t0;
      X.solves.push({ frame: X.frame, hand: X.kindOf(this), what: X.label(fingering), ms: +ms.toFixed(2), unmet: +this.unmet.toFixed(1), fingering });
      return r;
    };
    const hit = RV.s.triggerGuitarHit.bind(RV.s); RV.s.triggerGuitarHit = function (d, frets, pluck) { X.hits.push({ frame: X.frame, frets: frets.join(',') }); return hit(d, frets, pluck); };
    const jump = RV.s.triggerRockJump.bind(RV.s); RV.s.triggerRockJump = function (frets) { const ok = jump(frets); if (ok) X.hits.push({ frame: X.frame, frets: frets.join(','), jump: true }); return ok; };
  };
  /** One game frame of dt seconds (fake clock advances with it). Returns real ms spent in update. */
  X.step = function (dt) {
    dt = dt || 1 / 60; if (X.realNow) X.now += dt * 1000;
    const t0 = X.rnow(); RV.s.update(dt); const ms = X.rnow() - t0; X.frame++; return ms;
  };
  X.steps = function (n, dt) { let worst = 0; for (let i = 0; i < n; i++) worst = Math.max(worst, X.step(dt)); return worst; };
  /** Steps until the hand's prepare queue is empty (fake clock), at most maxFrames. */
  X.drain = function (kind, maxFrames) { let n = 0; while (RV.ctx(kind).fh.announced.length > 0 && n < (maxFrames || 4000)) { X.step(); n++; } return n; };
  X.drainAll = function (maxFrames) { let n = 0; const left = () => ['lead', 'pov', 'bassist'].reduce((a, k) => { try { return a + RV.ctx(k).fh.announced.length; } catch (e) { return a; } }, 0); while (left() > 0 && n < (maxFrames || 6000)) { X.step(); n++; } return { frames: n, left: left() }; };
  /** What the hand of a context really shows for the fingering asked: itself, its simpler one, or the idle hand. */
  X.shown = function (kind) {
    const c = RV.ctx(kind); const f = c.fingering(); const fh = c.fh; if (!f || f.placements.length === 0) return 'idle(asked)';
    const p = fh.placements.get(f); const rest = fh.restPlacements.get(3);
    if (p === rest) return 'IDLE(gave up)';
    if (f.simpler && f.simpler.placements.length && p === fh.placements.get(f.simpler)) return 'SIMPLER ' + X.label(f.simpler);
    return 'own';
  };
  X.jpeg = (dataUrl) => dataUrl; 
})();
(async function () { const m = await import('/src/game/FrettingHand.ts'); window.RV.fingeringOn = m.fingeringOn; window.RV.FHmod = m; })();
