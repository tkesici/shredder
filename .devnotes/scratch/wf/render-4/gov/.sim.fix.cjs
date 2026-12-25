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

// .sim.fix.mts
var seed = 12345;
var rnd = () => {
  seed = seed * 1664525 + 1013904223 >>> 0;
  return seed / 4294967296;
};
function run(sc) {
  const tiers = sc.tiers ?? 3;
  const gov = new FrameGovernor(0.55, sc.maxScale ?? 1, 1, tiers, 0);
  const totalMs = (sc.minutes ?? 10) * 6e4;
  let t = 0;
  let changes = 0;
  const log = [];
  let degradedMs = 0;
  let lastChangeAt = 0;
  let changesAfterFirstMinute = 0;
  const timeAt = /* @__PURE__ */ new Map();
  let frames = 0;
  let sumInterval = 0;
  const pending = (sc.events ?? []).map((e) => ({ ...e, left: e.frames ?? 1 }));
  while (t < totalMs) {
    let cost = sc.cost(gov.scale, gov.tier, t) * (1 + (rnd() - 0.5) * 0.04);
    for (const e of pending) if (t >= e.atMs && e.left > 0) {
      cost += e.extraMs;
      e.left--;
    }
    const interval = sc.quantise === false ? Math.max(cost, sc.refreshMs) : Math.max(1, Math.ceil(cost / sc.refreshMs - 1e-6)) * sc.refreshMs + (rnd() - 0.5) * 0.4;
    t += interval;
    frames++;
    sumInterval += interval;
    const key = `${gov.scale.toFixed(2)}/T${gov.tier}`;
    timeAt.set(key, (timeAt.get(key) ?? 0) + interval);
    if (gov.scale < 0.999 || gov.tier > 0) degradedMs += interval;
    if (gov.sample(t)) {
      changes++;
      lastChangeAt = t;
      if (t > 6e4) changesAfterFirstMinute++;
      if (log.length < 28) log.push(`${(t / 1e3).toFixed(1)}s:${gov.scale.toFixed(2)}/T${gov.tier}`);
    }
  }
  const dist = [...timeAt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k}=${(100 * v / totalMs).toFixed(0)}%`).join(" ");
  console.log(`
# ${sc.name}
  final ${gov.scale.toFixed(2)}/T${gov.tier}  changes ${changes} (after 1st min: ${changesAfterFirstMinute})  last change at ${(lastChangeAt / 1e3).toFixed(1)}s  degraded ${(100 * degradedMs / totalMs).toFixed(1)}% of time  mean fps ${(1e3 * frames / sumInterval).toFixed(1)}
  time at: ${dist}
  first changes: ${log.join(" ")}`);
}
var TIER_F = [1, 0.86, 0.72];
var fast = () => 4;
var gpu = (base, fill = 0.8, cpu = 2) => (s, tier) => cpu + base * (fill * s * s + (1 - fill)) * TIER_F[tier];
for (const [hz, r] of [[30, 33.333], [50, 20], [60, 16.667], [144, 6.944]]) {
  run({ name: `vsync-capped ${hz} Hz, fast machine (4 ms/frame), maxScale 1`, refreshMs: r, cost: fast });
  run({ name: `vsync-capped ${hz} Hz, fast machine, maxScale 1.48 (retina)`, refreshMs: r, cost: fast, maxScale: 1.48 });
}
run({ name: "capped 30 Hz but frames arrive unquantised 33.3 +- jitter", refreshMs: 33.333, cost: fast, quantise: false });
run({ name: "GPU-bound 60 Hz: 32 ms at full/1.0 (fill 80%)", refreshMs: 16.667, cost: gpu(30) });
run({ name: "GPU-bound 60 Hz: 60 ms at full/1.0 (needs tiers at min scale)", refreshMs: 16.667, cost: gpu(58) });
run({ name: "GPU-bound 60 Hz: 120 ms at full/1.0 (cannot reach calm at all)", refreshMs: 16.667, cost: gpu(118) });
run({ name: "GPU-bound 60 Hz unquantised: 26 ms at full/1.0", refreshMs: 16.667, cost: gpu(24), quantise: false });
run({ name: "borderline 60 Hz: 17.2 ms at full/1.0 (just misses vsync)", refreshMs: 16.667, cost: gpu(15.2) });
run({ name: "borderline 60 Hz unquantised: 20.5 ms at full/1.0 (under the 21 ms line)", refreshMs: 16.667, cost: gpu(18.5), quantise: false });
run({ name: "holds reduced@1.0 (15.5 ms) but not full@1.0 (17.8 ms), 60 Hz", refreshMs: 16.667, cost: gpu(15.8, 0.8, 2) });
run({ name: "CPU-bound 60 Hz: 28 ms whatever the quality", refreshMs: 16.667, cost: () => 28 });
run({ name: "CPU-bound unquantised 24 ms whatever the quality", refreshMs: 16.667, cost: () => 24, quantise: false });
run({ name: "fast 60 Hz + one 200 ms hitch at 30 s", refreshMs: 16.667, cost: fast, events: [{ atMs: 3e4, extraMs: 196 }] });
run({ name: "fast 60 Hz + one 240 ms hitch at 30 s", refreshMs: 16.667, cost: fast, events: [{ atMs: 3e4, extraMs: 236 }] });
run({ name: "fast 60 Hz + hitches of 120 ms every 2 s for 10 s (venue switch, GC)", refreshMs: 16.667, cost: fast, events: [0, 1, 2, 3, 4].map((i) => ({ atMs: 3e4 + i * 2e3, extraMs: 116 })) });
run({ name: "fast 60 Hz + 1.2 s of 40 ms frames at 30 s (shader/venue burst)", refreshMs: 16.667, cost: fast, events: [{ atMs: 3e4, extraMs: 36, frames: 30 }] });
run({ name: "fast 60 Hz retina (maxScale 1.48), GPU 9 ms at 1.0: probes up", refreshMs: 16.667, cost: gpu(7), maxScale: 1.48 });
run({ name: "thermal: GPU 12 ms for 3 min, then 26 ms for 3 min, then 12 ms (60 Hz)", refreshMs: 16.667, cost: (s, tier, t) => gpu(t > 18e4 && t < 36e4 ? 24 : 10)(s, tier, t) });
run({ name: "30 Hz cap arrives after 2 min on a machine sitting at 0.72/T0 (GPU 22 ms)", refreshMs: 16.667, cost: (s, tier, t) => t > 12e4 ? Math.max(30, gpu(20)(s, tier, t)) : gpu(20)(s, tier, t) });
