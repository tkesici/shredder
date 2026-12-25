// ../../../../../../../home/user/shredder/.claude/worktrees/wf_bbcc8647-64a-01/src/engine/FrameGovernor.ts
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
  /** Forgets timing history (after a pause, a resize or a scene change) without touching scale or tier. */
  reset() {
    this.lastFrameMs = -1;
    this.slowForMs = 0;
    this.slowFrames = 0;
    this.calmForMs = 0;
    this.outlierRun = 0;
    this.descentSteps = 0;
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
      const scaleCeiling = this.tierValue === 0 ? this.maxScale : Math.min(1, this.maxScale);
      const probeScale = this.calmForMs >= this.probeWaitMs && this.scaleValue < scaleCeiling;
      const probeTier = this.calmForMs >= this.tierProbeWaitMs && this.tierValue > 0 && this.scaleValue >= scaleCeiling;
      if (probeScale || probeTier) {
        if (this.lastChangeWasProbe) {
          this.probeWaitMs = _FrameGovernor.BASE_PROBE_WAIT_MS;
          this.tierProbeWaitMs = _FrameGovernor.BASE_TIER_PROBE_WAIT_MS;
        }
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

// gov.mts
var TIER_COST = [1, 0.78, 0.6];
var vsync = (ms, hz = 60) => Math.ceil(ms / (1e3 / hz) - 1e-6) * (1e3 / hz);
var run = (name, cost, sec = 90, tiers = 3) => {
  const g = new FrameGovernor(0.55, 1.48, 1, tiers);
  let t = 0;
  const log = [];
  let changes = 0;
  while (t < sec * 1e3) {
    t += cost(g.scale, g.tier, t);
    if (g.sample(t)) {
      changes++;
      if (log.length < 26) log.push(`${(t / 1e3).toFixed(1)}s:${g.scale.toFixed(2)}/T${g.tier}`);
    }
  }
  console.log(`${name.padEnd(28)} final ${g.scale.toFixed(2)}/T${g.tier} changes ${changes}  ${log.join(" ")}`);
};
var gpu = (gpuMs, cpuMs = 2) => (s, tier) => vsync(gpuMs * TIER_COST[tier] * s * s + cpuMs);
run("fast 60Hz", gpu(8));
run("30fps cap (fast gpu)", () => 33.3);
run("30fps cap, 120s", () => 33.3, 120);
run("cpu-bound 60ms", () => 60);
run("gpu 22ms (res fixes it)", gpu(22));
run("gpu 40ms (needs res)", gpu(40));
run("gpu 60ms (needs tier)", gpu(60), 240);
run("gpu 90ms (needs minimal)", gpu(90), 240);
run("gpu 200ms (hopeless)", gpu(200), 120);
run("hitch 5-8s then fast", (s, tier, t) => t > 5e3 && t < 8e3 ? vsync(45 * TIER_COST[tier] * s * s) : 16.7, 120);
run("long hitch 5-20s then fast", (s, tier, t) => t > 5e3 && t < 2e4 ? vsync(140 * TIER_COST[tier] * s * s) : 16.7, 200);
run("50Hz display fast", () => 20);
run("single tier gpu 60ms", gpu(60), 90, 1);
run("no-vsync gpu 30ms", (s, tier) => 30 * TIER_COST[tier] * s * s + 2, 120);
