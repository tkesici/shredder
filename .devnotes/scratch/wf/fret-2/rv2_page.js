// My additions to the reviewer's page library (window.RV must be loaded first). Nothing of RV is changed.
(function () {
  const RV = window.RV;
  /**
   * Idle fingers against the strings themselves, not the plane through their tops: for every idle finger the least
   * height of its skin above the top of a string, counting only skin within the string's own width (plus `margin`).
   * A string stopped by another finger is taken where it runs then: from the nut down to that fret's wire.
   * Call right after RV.measure(ctx) (uses its posed samples).
   */
  RV.idleOnStrings = function (ctx, margin) {
    const FG = RV.FG, spec = ctx.spec, H = RV.hand(ctx.model), S = H.samples; margin = margin || 0;
    const courses = FG.courseCount(spec); const f = ctx.fingering(); const fh = ctx.fh;
    let shown = f; if (f && f.placements.length && f.simpler) { const p = fh.placements.get(f); const sim = f.simpler; const ps = sim.placements.length ? fh.placements.get(sim) : fh.restPlacements.get(3); if (p && ps && p === ps) shown = sim; }
    const placements = shown ? shown.placements : []; const busy = [false, false, false, false]; const stop = new Array(courses).fill(0);
    for (const pl of placements) { busy[pl.finger - 1] = true; const c0 = FG.courseOfString(spec, pl.string), c1 = FG.courseOfString(spec, pl.barreToString); for (let c = c0; c <= c1; c++) stop[c] = Math.max(stop[c], pl.fret); }
    const topAt = (c, x) => { const open = FG.openStringTopZ(spec, c, x); if (!stop[c]) return open; const wx = FG.fretWireX(spec, stop[c]); if (x <= wx) return open; // beyond the stopping fret toward the bridge: about open height
      const zw = FG.fretboardZ(spec, wx, FG.courseY(spec, c, wx)) + spec.fretHeight + 2 * spec.stringRadii[c]; const zn = FG.openStringTopZ(spec, c, spec.nutX); return zn + (zw - zn) * ((spec.nutX - x) / (spec.nutX - wx)); };
    const out = [];
    for (let d = 0; d < 4; d++) {
      if (busy[d]) continue; let clear = Infinity, at = null;
      for (const i of S.dig[d]) {
        const x = S.x[i], y = S.y[i], z = S.z[i]; if (x > spec.nutX || x < spec.fretboardEndX) continue; if (z < FG.fretboardZ(spec, x, y) - 0.001) continue;
        for (let c = 0; c < courses; c++) { if (Math.abs(y - FG.courseY(spec, c, x)) > spec.stringRadii[c] + margin) continue; const cl = z - topAt(c, x); if (cl < clear) { clear = cl; at = { course: c, part: S.part[i] % 3, x }; } }
      }
      out.push({ f: d, clear: Number.isFinite(clear) ? clear : null, course: at ? at.course : null, phalanx: at ? at.part : null, fret: at ? (() => { let n = 0; while (n < 30 && FG.fretWireX(spec, n) > at.x) n++; return n; })() : null });
    }
    return out;
  };
})();
