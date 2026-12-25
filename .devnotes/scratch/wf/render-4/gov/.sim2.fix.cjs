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

// .sim2.fix.mts
var TIER_F = [1, 0.86, 0.72];
function run(name, refreshMs, cost, minutes = 12, quantise = true, maxScale = 1) {
  const gov = new FrameGovernor(0.55, maxScale, 1, 3, 0);
  let t = 0;
  const log = [];
  while (t < minutes * 6e4) {
    const c = cost(gov.scale, gov.tier, t);
    t += quantise ? Math.max(1, Math.ceil(c / refreshMs - 1e-6)) * refreshMs : Math.max(c, refreshMs);
    if (gov.sample(t)) log.push(`${(t / 1e3).toFixed(0)}s:${gov.scale.toFixed(2)}/T${gov.tier}`);
  }
  console.log(`
# ${name}
  final ${gov.scale.toFixed(2)}/T${gov.tier}, ${log.length} changes: ${log.join(" ")}`);
}
var gpu = (base, fill = 0.8, cpu = 2) => (s, tier) => cpu + base * (fill * s * s + (1 - fill)) * TIER_F[tier];
run("fill-bound: 12 ms normally, 45 ms during 60..210 s (60 Hz)", 16.667, (s, tier, t) => gpu(t > 6e4 && t < 21e4 ? 43 : 10)(s, tier, t));
run("fill-bound: 12 ms normally, 80 ms during 60..210 s (reaches tiers) (60 Hz)", 16.667, (s, tier, t) => gpu(t > 6e4 && t < 21e4 ? 78 : 10)(s, tier, t));
run("shadow/vertex-bound unquantised (fill 10%): 23.5 ms full, 20.5 reduced, 17.5 minimal at scale 1", 6.944, gpu(21.5, 0.1), 5, false);
run("shadow/vertex-bound 60 Hz (fill 10%): 34 ms full, 29.5 reduced, 25 minimal", 16.667, gpu(32, 0.1), 5);
run("draw-call bound CPU: 19 ms full, 17.5 reduced, 14.5 minimal at any scale (60 Hz)", 16.667, (s, tier) => [19, 17.5, 14.5][tier], 5);
