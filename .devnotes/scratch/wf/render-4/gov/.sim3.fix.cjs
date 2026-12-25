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

// .sim3.fix.mts
function run(refreshMs, cost, o = {}) {
  const gov = new FrameGovernor(0.55, o.maxScale ?? 1, 1, o.tiers ?? 3, 0);
  const total = (o.minutes ?? 10) * 6e4;
  let seed = 4242;
  const rnd = () => {
    seed = seed * 1664525 + 1013904223 >>> 0;
    return seed / 4294967296;
  };
  let t = 0;
  let frames = 0;
  let framesLast = 0;
  let degradedMs = 0;
  const changes = [];
  while (t < total) {
    const c = cost(gov.scale, gov.tier, t) * (1 + (rnd() - 0.5) * (o.jitter ?? 0.02));
    const interval = o.quantise === false ? Math.max(c, refreshMs) : Math.max(1, Math.ceil(c / refreshMs - 1e-6)) * refreshMs;
    t += interval;
    frames++;
    if (t > total - 6e4) framesLast++;
    if (gov.scale < 0.999 || gov.tier > 0) degradedMs += interval;
    if (gov.sample(t)) changes.push([+(t / 1e3).toFixed(1), +gov.scale.toFixed(2), gov.tier]);
  }
  return { finalScale: +gov.scale.toFixed(2), finalTier: gov.tier, changes, fps: 1e3 * frames / t, fpsLastMinute: framesLast / 60, degradedMs };
}
var TIER_F = [1, 0.86, 0.72];
var gpu = (base, fill = 0.8, cpu = 2) => (s, tier) => cpu + base * (fill * s * s + (1 - fill)) * TIER_F[tier];
var failed = 0;
function check(name, r, ok, expect) {
  if (!ok) failed++;
  const ch = r.changes.slice(0, 14).map(([t, s, tier]) => `${t}s:${s}/T${tier}`).join(" ");
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}
      expect ${expect}
      final ${r.finalScale}/T${r.finalTier}, ${r.changes.length} changes, fps last minute ${r.fpsLastMinute.toFixed(1)}, degraded ${(r.degradedMs / 1e3).toFixed(1)} s: ${ch}${r.changes.length > 14 ? " ..." : ""}`);
}
var lastChange = (r) => r.changes.length ? r.changes[r.changes.length - 1][0] : 0;
var restored = (r) => r.finalScale === 1 && r.finalTier === 0;
for (const tiers of [3, 1]) {
  let r = run(33.333, () => 4, { tiers });
  check(`30 Hz cap, fast machine, ${tiers} tier(s)`, r, restored(r) && lastChange(r) < 7 && r.degradedMs < 6e3, "back at 1.00/T0 within 7 s, nothing afterwards");
  r = run(33.333, () => 4, { tiers, quantise: false, jitter: 0.03 });
  check(`30 Hz cap, unquantised intervals, ${tiers} tier(s)`, r, restored(r) && lastChange(r) < 7, "back at 1.00/T0 within 7 s");
  r = run(16.667, () => 28, { tiers });
  check(`CPU-bound 28 ms whatever the quality (60 Hz), ${tiers} tier(s)`, r, restored(r) && lastChange(r) < 7, "back at 1.00/T0 within 7 s");
}
{
  const r = run(16.667, () => 4, { maxScale: 1.48 });
  check("fast 60 Hz retina", r, r.finalScale === 1.48 && r.finalTier === 0 && r.changes.length === 3, "three probes up to 1.48/T0");
  const c = run(33.333, () => 4, { maxScale: 1.48 });
  check("30 Hz cap, retina", c, restored(c) && lastChange(c) < 7, "back at 1.00/T0 within 7 s");
  const late = run(16.667, (s, tier, t) => t > 12e4 ? Math.max(30, gpu(20)(s, tier, t)) : gpu(20)(s, tier, t));
  check("30 Hz cap arriving after 2 min on a machine sitting at 0.72/T0", late, late.finalScale === 0.72 && late.finalTier === 0 && lastChange(late) < 127, "restored to 0.72/T0 within 7 s of the cap");
  const cant = run(16.667, gpu(28, 0.1));
  check("60 Hz, 30 / 26 / 22 ms per tier, fill 10 %: no setting reaches 60 fps", cant, restored(cant) && lastChange(cant) < 7, "back at 1.00/T0 (nothing on offer helps)");
  const step = run(16.667, gpu(32, 0.1));
  check("60 Hz, 34 / 29.5 / 25 ms per tier, fill 10 %: one resolution step turns 20 fps into 30, nothing reaches 60", step, step.finalTier === 0 && step.finalScale >= 0.72 && step.fpsLastMinute > 29.5 && lastChange(step) < 9, "richest tier, 30 fps, settled within 9 s");
}
{
  const draw = run(16.667, (s, tier) => [19, 17.5, 14.5][tier]);
  check("G1 draw-call bound 19 / 17.5 / 14.5 ms per tier at any scale (60 Hz)", draw, draw.finalTier === 2 && draw.finalScale === 1 && draw.fpsLastMinute > 57, "minimal tier at full resolution, 60 fps");
  const mixed = run(6.944, gpu(21.5, 0.1), { quantise: false });
  check("G1 fill 10 %: 23.5 / 20.5 / 17.5 ms per tier at scale 1 (unquantised)", mixed, mixed.finalTier >= 1 && mixed.fpsLastMinute > 47.6, "a cheaper tier, frames under the 21 ms line");
  const mixed60 = run(16.667, gpu(21.5, 0.1));
  check("G1 the same machine behind 60 Hz vsync (16.4 ms at the floor, 16.6 ms one step up: on the edge of a refresh)", mixed60, mixed60.finalTier === 2 && mixed60.fpsLastMinute > 48, "minimal tier, well above the 30 fps it was left at");
  const fill = run(16.667, gpu(30));
  check("fill-bound 32 ms at 1.00/T0 (60 Hz), vsync hides three steps", fill, fill.fpsLastMinute > 55, "60 fps at a cheaper setting instead of 30 fps at full quality");
  const mid = run(16.667, (s, tier) => [19, 15.5, 13][tier]);
  check("draw-call bound 19 / 15.5 / 13 ms: the middle tier holds", mid, mid.finalTier === 1 && mid.finalScale === 1 && mid.fpsLastMinute > 57, "reduced tier at full resolution, 60 fps");
}
{
  const r = run(16.667, (s, tier, t) => gpu(t > 18e4 && t < 36e4 ? 24 : 10)(s, tier, t));
  const after = r.changes.filter(([t]) => t > 360);
  const span = after.length ? after[after.length - 1][0] - after[0][0] : 999;
  check("G2 thermal: 12 ms, then 26 ms for 3 min, then 12 ms (60 Hz)", r, restored(r) && after.length === 3 && span < 9, "three probes back to 1.00/T0, 4 s apart");
  console.log(`      climb after the load is gone: ${after.map(([t, s, tier]) => `${t}s:${s}/T${tier}`).join(" ")}`);
  const heavy = run(16.667, (s, tier, t) => gpu(t > 6e4 && t < 21e4 ? 78 : 10)(s, tier, t), { minutes: 12 });
  const back = heavy.changes.filter(([t]) => t > 210);
  check("heavy spell that reaches the tiers, then fast again", heavy, restored(heavy), "back at 1.00/T0");
  console.log(`      climb: ${back.map(([t, s, tier]) => `${t}s:${s}/T${tier}`).join(" ")}`);
}
{
  const r = run(16.667, gpu(15.2));
  const late = r.changes.filter(([t]) => t > 60).length;
  check("borderline 17.2 ms at 1.00/T0 (60 Hz)", r, r.finalScale === 0.85 && late <= 8, "sits at 0.85/T0, probes backing off");
}
console.log(failed === 0 ? "\nALL PASS" : `
${failed} FAILED`);
