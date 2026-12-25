// ../../../../../../../../home/user/shredder/.claude/worktrees/wf_c62a2955-57f-2/src/engine/FrameGovernor.ts
var FrameGovernor = class _FrameGovernor {
  /**
   * @param tierCount Number of effects tiers the caller offers; 1 keeps the tier fixed at 0.
   * @param initialTier Tier the caller is rendering with when the governor takes over.
   */
  constructor(minScale, maxScale, initialScale, tierCount = 1, initialTier = 0) {
    this.minScale = minScale;
    this.maxScale = maxScale;
    this.tierCount = tierCount;
    this.scaleValue = initialScale;
    this.tierValue = Math.min(tierCount - 1, Math.max(0, initialTier));
  }
  /** Frame interval (ms) above which the device is considered to be struggling (~48 FPS). */
  static SLOW_FRAME_MS = 21;
  /** Frame interval (ms) below which the device is considered to be keeping up with a 60 Hz display. */
  static CALM_FRAME_MS = 17.6;
  /** Upper bound of the calm limit, so that a steady 50 Hz display also counts as keeping up. */
  static MAX_CALM_FRAME_MS = 20.8;
  static REFRESH_WINDOW_FRAMES = 60;
  static STEP = 0.85;
  /** Steps tried before giving up on resolution; vsync can hide the gain of a single one. */
  static TRIAL_STEPS = 3;
  /** Frames must become at least this much shorter for a descent to count as useful. */
  static USEFUL_GAIN = 0.92;
  static SLOW_WINDOW_MS = 900;
  static BASE_PROBE_WAIT_MS = 4e3;
  /** Calm time at the starting resolution before a richer effects tier is tried. */
  static BASE_TIER_PROBE_WAIT_MS = 8e3;
  static MAX_PROBE_WAIT_MS = 3e5;
  /** A lone interval longer than this is a tab switch or one-off hitch, not steady-state load. */
  static OUTLIER_MS = 250;
  /** This many long intervals in a row are no longer hitches: the device really is that slow. */
  static OUTLIER_RUN = 3;
  scaleValue;
  tierValue = 0;
  averageMs = 16.7;
  lastFrameMs = -1;
  slowForMs = 0;
  slowFrames = 0;
  calmForMs = 0;
  probeWaitMs = _FrameGovernor.BASE_PROBE_WAIT_MS;
  tierProbeWaitMs = _FrameGovernor.BASE_TIER_PROBE_WAIT_MS;
  msSinceProbe = Number.POSITIVE_INFINITY;
  /** The most recent probe raised the tier rather than the resolution. */
  probedTier = false;
  /** The most recent quality change was a probe upwards (and so, if still standing, a probe that held). */
  lastChangeWasProbe = false;
  outlierRun = 0;
  /** Scale, tier and frame interval where the current descent began. */
  descentScale = 0;
  descentTier = 0;
  descentMs = 0;
  descentSteps = 0;
  /** Frame interval that lowering the resolution could not improve; 0 while none is known. */
  acceptedMs = 0;
  /** Shortest mean interval seen over a full window: an estimate of the display's refresh interval. */
  refreshMs = Number.POSITIVE_INFINITY;
  windowMs = 0;
  windowFrames = 0;
  get scale() {
    return this.scaleValue;
  }
  /** Index of the effects tier to render with: 0 is the richest, `tierCount - 1` the cheapest. */
  get tier() {
    return this.tierValue;
  }
  /**
   * Forgets timing history (after a pause, a resize or a scene change) without touching scale or tier.
   * A descent in progress is kept: it remembers the quality it started from, and a frame-capped
   * device, which never runs calm enough to be probed back up, has nothing else to return there by.
   */
  reset() {
    this.lastFrameMs = -1;
    this.slowForMs = 0;
    this.slowFrames = 0;
    this.calmForMs = 0;
    this.outlierRun = 0;
    this.windowMs = 0;
    this.windowFrames = 0;
  }
  /** Feeds one frame timestamp; returns true when scale or tier changed and should be applied. */
  sample(nowMs) {
    const last = this.lastFrameMs;
    this.lastFrameMs = nowMs;
    if (last < 0) return false;
    let interval = nowMs - last;
    if (interval > _FrameGovernor.OUTLIER_MS) {
      this.outlierRun++;
      if (this.outlierRun < _FrameGovernor.OUTLIER_RUN) {
        this.slowForMs = 0;
        this.slowFrames = 0;
        this.calmForMs = 0;
        return false;
      }
      interval = _FrameGovernor.OUTLIER_MS;
    } else {
      this.outlierRun = 0;
    }
    this.averageMs += (interval - this.averageMs) * 0.1;
    this.msSinceProbe += interval;
    this.trackRefresh(interval);
    if (this.averageMs > Math.max(_FrameGovernor.SLOW_FRAME_MS, this.acceptedMs * 1.3)) {
      this.calmForMs = 0;
      this.slowForMs += interval;
      this.slowFrames++;
      if (this.slowForMs < _FrameGovernor.SLOW_WINDOW_MS) return false;
      const meanMs = this.slowForMs / this.slowFrames;
      const lastTier = this.tierCount - 1;
      if (this.probedTier && this.msSinceProbe < _FrameGovernor.BASE_PROBE_WAIT_MS && this.tierValue < lastTier) {
        this.probedTier = false;
        this.descentSteps = 0;
        this.msSinceProbe = Number.POSITIVE_INFINITY;
        this.tierProbeWaitMs = Math.min(_FrameGovernor.MAX_PROBE_WAIT_MS, this.tierProbeWaitMs * 2);
        return this.apply(this.scaleValue, this.tierValue + 1);
      }
      if (this.descentSteps > 0 && meanMs < this.descentMs * _FrameGovernor.USEFUL_GAIN) this.descentSteps = 0;
      const canDescend = this.scaleValue > this.minScale || this.tierValue < lastTier;
      const outOfSteps = this.descentSteps >= _FrameGovernor.TRIAL_STEPS || !canDescend;
      if (this.descentSteps > 0 && outOfSteps) {
        if (canDescend) return this.apply(this.minScale, lastTier);
        this.acceptedMs = meanMs;
        this.descentSteps = 0;
        return this.apply(this.descentScale, this.descentTier);
      }
      if (canDescend) {
        if (this.descentSteps === 0) {
          this.descentScale = this.scaleValue;
          this.descentTier = this.tierValue;
          this.descentMs = meanMs;
        }
        this.descentSteps++;
        if (this.msSinceProbe < _FrameGovernor.BASE_PROBE_WAIT_MS) {
          this.probeWaitMs = Math.min(_FrameGovernor.MAX_PROBE_WAIT_MS, this.probeWaitMs * 2);
          this.msSinceProbe = Number.POSITIVE_INFINITY;
        }
        if (this.scaleValue > this.minScale) return this.apply(this.scaleValue * _FrameGovernor.STEP, this.tierValue);
        return this.apply(this.scaleValue, this.tierValue + 1);
      }
    } else {
      this.slowForMs = 0;
      this.slowFrames = 0;
      if (this.averageMs <= _FrameGovernor.SLOW_FRAME_MS && this.calmForMs > _FrameGovernor.SLOW_WINDOW_MS) {
        this.descentSteps = 0;
        this.acceptedMs = 0;
      }
      this.calmForMs = this.averageMs < this.calmLimitMs() ? this.calmForMs + interval : 0;
      if (this.lastChangeWasProbe && this.msSinceProbe >= _FrameGovernor.BASE_PROBE_WAIT_MS) {
        this.probeWaitMs = _FrameGovernor.BASE_PROBE_WAIT_MS;
        this.tierProbeWaitMs = _FrameGovernor.BASE_TIER_PROBE_WAIT_MS;
      }
      const scaleCeiling = this.tierValue === 0 ? this.maxScale : Math.min(1, this.maxScale);
      const probeScale = this.calmForMs >= this.probeWaitMs && this.scaleValue < scaleCeiling;
      const probeTier = this.calmForMs >= this.tierProbeWaitMs && this.tierValue > 0 && this.scaleValue >= scaleCeiling;
      if (probeScale || probeTier) {
        this.msSinceProbe = 0;
        this.probedTier = probeTier;
        const changed = probeScale ? this.apply(Math.min(scaleCeiling, this.scaleValue / _FrameGovernor.STEP), this.tierValue) : this.apply(this.scaleValue, this.tierValue - 1);
        this.lastChangeWasProbe = true;
        return changed;
      }
    }
    return false;
  }
  calmLimitMs() {
    const { CALM_FRAME_MS, MAX_CALM_FRAME_MS } = _FrameGovernor;
    return Math.min(MAX_CALM_FRAME_MS, Math.max(CALM_FRAME_MS, this.refreshMs * 1.06));
  }
  trackRefresh(interval) {
    this.windowMs += interval;
    if (++this.windowFrames < _FrameGovernor.REFRESH_WINDOW_FRAMES) return;
    this.refreshMs = Math.min(this.refreshMs, this.windowMs / this.windowFrames);
    this.windowMs = 0;
    this.windowFrames = 0;
  }
  apply(nextScale, nextTier) {
    const scale = Math.min(this.maxScale, Math.max(this.minScale, nextScale));
    const tier = Math.min(this.tierCount - 1, Math.max(0, nextTier));
    this.slowForMs = 0;
    this.slowFrames = 0;
    this.calmForMs = 0;
    this.averageMs = 16.7;
    if (Math.abs(scale - this.scaleValue) < 1e-3 && tier === this.tierValue) return false;
    this.scaleValue = scale;
    this.tierValue = tier;
    this.lastChangeWasProbe = false;
    return true;
  }
};

// .reset.fix.mts
function run(o) {
  const gov = new FrameGovernor(0.55, o.maxScale ?? 1, 1, 3, 0);
  const total = (o.seconds ?? 60) * 1e3;
  const resets = [...o.resets ?? []].sort((a2, b) => a2 - b);
  let t = 0;
  const changes = [];
  gov.reset();
  while (t < total) {
    const cost = o.costMs ? o.costMs(gov.scale, gov.tier) : 4;
    let refresh = o.refreshMs;
    if (o.capFromMs !== void 0 && t >= o.capFromMs) refresh = o.capMs ?? 33.333;
    const interval = Math.max(1, Math.ceil(cost / refresh - 1e-6)) * refresh;
    t += interval;
    while (resets.length && t >= resets[0]) {
      gov.reset();
      resets.shift();
    }
    if (gov.sample(t)) changes.push(`${(t / 1e3).toFixed(1)}s:${gov.scale.toFixed(2)}/T${gov.tier}`);
  }
  return { final: `${gov.scale.toFixed(2)}/T${gov.tier}`, changes, n: changes.length };
}
console.log("# A. 30 Hz cap, fast machine, no reset");
var a = run({ refreshMs: 33.333 });
console.log("  final", a.final, a.changes.join(" "));
for (const hz of [24, 30, 40, 45]) {
  const r = run({ refreshMs: 1e3 / hz });
  console.log(`  ${hz} Hz cap, no reset: final ${r.final}  ${r.changes.join(" ")}`);
}
console.log("# C. 30 Hz cap, ONE reset (window resize / tab shown) at time T after start; state after 60 s");
var byFinal = /* @__PURE__ */ new Map();
for (let ms = 100; ms <= 7e3; ms += 100) {
  const r = run({ refreshMs: 33.333, resets: [ms] });
  const l = byFinal.get(r.final) ?? [];
  l.push(ms);
  byFinal.set(r.final, l);
}
for (const [k, v] of byFinal) console.log(`  final ${k}: reset at ${v[0] / 1e3}..${v[v.length - 1] / 1e3} s (${v.length} of 70 offsets)  e.g. ${v.slice(0, 12).map((x) => x / 1e3).join(",")}`);
var ex = run({ refreshMs: 33.333, resets: [4e3] });
console.log("  example reset at 4.0 s:", ex.final, ex.changes.join(" "));
var ex2 = run({ refreshMs: 33.333, resets: [2e3] });
console.log("  example reset at 2.0 s:", ex2.final, ex2.changes.join(" "));
var long = run({ refreshMs: 33.333, resets: [4e3], seconds: 1800 });
console.log("  reset at 4.0 s, after 30 min:", long.final, "changes", long.n);
console.log("# C2. a drag-resize: resets every 100 ms from 1.0 s to 3.0 s (20 resize events), 30 Hz cap");
var drag = run({ refreshMs: 33.333, resets: Array.from({ length: 21 }, (_, i) => 1e3 + i * 100) });
console.log("  final", drag.final, drag.changes.join(" "));
console.log("# C3. same single-reset sweep at a 60 Hz display (not capped) -> must all end 1.00/T0");
var ok60 = /* @__PURE__ */ new Set();
for (let ms = 100; ms <= 7e3; ms += 100) ok60.add(run({ refreshMs: 16.667, resets: [ms] }).final);
console.log("  finals", [...ok60].join(" "));
console.log("# D. cap to 30 Hz arrives at 60 s (battery saver) on a fast 60 Hz machine; one reset T after the cap");
var d = /* @__PURE__ */ new Map();
for (let ms = 100; ms <= 7e3; ms += 100) {
  const r = run({ refreshMs: 16.667, capFromMs: 6e4, resets: [6e4 + ms], seconds: 180 });
  const l = d.get(r.final) ?? [];
  l.push(ms);
  d.set(r.final, l);
}
for (const [k, v] of d) console.log(`  final ${k}: reset ${v[0] / 1e3}..${v[v.length - 1] / 1e3} s after the cap (${v.length} of 70)`);
console.log("# E. slow GPU-bound machine (58 ms at full/1.0, fill 80 %), reset sweep: where does it end vs no reset");
var gpu = (s, tier) => 2 + 56 * (0.8 * s * s + 0.2) * [1, 0.86, 0.72][tier];
console.log("  no reset:", run({ refreshMs: 16.667, costMs: gpu, seconds: 120 }).final);
var e = /* @__PURE__ */ new Map();
for (let ms = 100; ms <= 12e3; ms += 100) {
  const f = run({ refreshMs: 16.667, costMs: gpu, resets: [ms], seconds: 120 }).final;
  e.set(f, (e.get(f) ?? 0) + 1);
}
console.log("  with one reset:", [...e.entries()].map(([k, v]) => `${k} x${v}`).join("  "));
