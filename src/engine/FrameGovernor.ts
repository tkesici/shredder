/**
 * Quality governor: watches frame intervals and trades render quality for frame rate.
 *
 * Quality has two dimensions. Resolution (`scale`) is given up first, a step at a time; only when
 * it is exhausted and frames are still long does the governor move to a cheaper effects `tier`
 * (0 is the richest). On the way back resolution recovers first as well: a richer tier is only tried
 * once the cheaper one holds the starting resolution.
 *
 * Under vsync a comfortable frame and a barely-made frame look identical, so headroom cannot be
 * measured directly. The governor therefore drops quality as soon as frames run long, and only
 * probes back up after a calm period; a probe that immediately fails doubles the wait before the
 * next one so a device that cannot hold a level is not bounced on and off it.
 *
 * Long frames are not always the GPU's fault: browsers cap the frame rate to save power. When several
 * steps down bring no shorter frames, the cheapest setting on offer is tried once: frames may be
 * bound by what resolution does not touch (draw calls, shadow passes) and only a cheaper tier sheds.
 * If even that changes nothing, the quality the descent started from is restored and the interval
 * accepted, so a machine that is merely frame-capped loses neither resolution nor effects.
 */
export class FrameGovernor {
  /** Frame interval (ms) above which the device is considered to be struggling (~48 FPS). */
  private static readonly SLOW_FRAME_MS = 21;
  /** Frame interval (ms) below which the device is considered to be keeping up with a 60 Hz display. */
  private static readonly CALM_FRAME_MS = 17.6;
  /** Upper bound of the calm limit, so that a steady 50 Hz display also counts as keeping up. */
  private static readonly MAX_CALM_FRAME_MS = 20.8;
  private static readonly REFRESH_WINDOW_FRAMES = 60;
  private static readonly STEP = 0.85;
  /** Steps tried before giving up on resolution; vsync can hide the gain of a single one. */
  private static readonly TRIAL_STEPS = 3;
  /** Frames must become at least this much shorter for a descent to count as useful. */
  private static readonly USEFUL_GAIN = 0.92;
  private static readonly SLOW_WINDOW_MS = 900;
  private static readonly BASE_PROBE_WAIT_MS = 4000;
  /** Calm time at the starting resolution before a richer effects tier is tried. */
  private static readonly BASE_TIER_PROBE_WAIT_MS = 8000;
  private static readonly MAX_PROBE_WAIT_MS = 300000;
  /** A lone interval longer than this is a tab switch or one-off hitch, not steady-state load. */
  private static readonly OUTLIER_MS = 250;
  /** This many long intervals in a row are no longer hitches: the device really is that slow. */
  private static readonly OUTLIER_RUN = 3;

  private scaleValue: number;
  private tierValue = 0;
  private averageMs = 16.7;
  private lastFrameMs = -1;
  private slowForMs = 0;
  private slowFrames = 0;
  private calmForMs = 0;
  private probeWaitMs = FrameGovernor.BASE_PROBE_WAIT_MS;
  private tierProbeWaitMs = FrameGovernor.BASE_TIER_PROBE_WAIT_MS;
  private msSinceProbe = Number.POSITIVE_INFINITY;
  /** The most recent probe raised the tier rather than the resolution. */
  private probedTier = false;
  /** The most recent quality change was a probe upwards (and so, if still standing, a probe that held). */
  private lastChangeWasProbe = false;
  private outlierRun = 0;
  /** Scale, tier and frame interval where the current descent began. */
  private descentScale = 0;
  private descentTier = 0;
  private descentMs = 0;
  private descentSteps = 0;
  /** Frame interval that lowering the resolution could not improve; 0 while none is known. */
  private acceptedMs = 0;
  /** Shortest mean interval seen over a full window: an estimate of the display's refresh interval. */
  private refreshMs = Number.POSITIVE_INFINITY;
  private windowMs = 0;
  private windowFrames = 0;

  /**
   * @param tierCount Number of effects tiers the caller offers; 1 keeps the tier fixed at 0.
   * @param initialTier Tier the caller is rendering with when the governor takes over.
   */
  constructor(
    private readonly minScale: number,
    private readonly maxScale: number,
    initialScale: number,
    private readonly tierCount = 1,
    initialTier = 0
  ) {
    this.scaleValue = initialScale;
    this.tierValue = Math.min(tierCount - 1, Math.max(0, initialTier));
  }

  public get scale(): number {
    return this.scaleValue;
  }

  /** Index of the effects tier to render with: 0 is the richest, `tierCount - 1` the cheapest. */
  public get tier(): number {
    return this.tierValue;
  }

  /**
   * Forgets timing history (after a pause, a resize or a scene change) without touching scale or tier.
   * A descent in progress is kept: it remembers the quality it started from, and a frame-capped
   * device, which never runs calm enough to be probed back up, has nothing else to return there by.
   */
  public reset(): void {
    this.lastFrameMs = -1;
    this.slowForMs = 0;
    this.slowFrames = 0;
    this.calmForMs = 0;
    this.outlierRun = 0;
    this.windowMs = 0;
    this.windowFrames = 0;
  }

  /** Feeds one frame timestamp; returns true when scale or tier changed and should be applied. */
  public sample(nowMs: number): boolean {
    const last = this.lastFrameMs;
    this.lastFrameMs = nowMs;
    if (last < 0) return false;

    let interval = nowMs - last;
    if (interval > FrameGovernor.OUTLIER_MS) {
      this.outlierRun++;
      if (this.outlierRun < FrameGovernor.OUTLIER_RUN) {
        this.slowForMs = 0;
        this.slowFrames = 0;
        this.calmForMs = 0;
        return false;
      }
      interval = FrameGovernor.OUTLIER_MS;
    } else {
      this.outlierRun = 0;
    }

    this.averageMs += (interval - this.averageMs) * 0.1;
    this.msSinceProbe += interval;
    this.trackRefresh(interval);

    if (this.averageMs > Math.max(FrameGovernor.SLOW_FRAME_MS, this.acceptedMs * 1.3)) {
      this.calmForMs = 0;
      this.slowForMs += interval;
      this.slowFrames++;
      if (this.slowForMs < FrameGovernor.SLOW_WINDOW_MS) return false;
      const meanMs = this.slowForMs / this.slowFrames;
      const lastTier = this.tierCount - 1;
      if (this.probedTier && this.msSinceProbe < FrameGovernor.BASE_PROBE_WAIT_MS && this.tierValue < lastTier) {
        // The tier just tried is too heavy: go straight back instead of walking the resolution down first
        this.probedTier = false;
        this.descentSteps = 0;
        // Whatever follows is not this probe's doing, so it must not lengthen the resolution probe wait as well
        this.msSinceProbe = Number.POSITIVE_INFINITY;
        this.tierProbeWaitMs = Math.min(FrameGovernor.MAX_PROBE_WAIT_MS, this.tierProbeWaitMs * 2);
        return this.apply(this.scaleValue, this.tierValue + 1);
      }
      if (this.descentSteps > 0 && meanMs < this.descentMs * FrameGovernor.USEFUL_GAIN) this.descentSteps = 0;
      const canDescend = this.scaleValue > this.minScale || this.tierValue < lastTier;
      const outOfSteps = this.descentSteps >= FrameGovernor.TRIAL_STEPS || !canDescend;
      if (this.descentSteps > 0 && outOfSteps) {
        // Small steps showed nothing. Before the frame rate is taken for capped, the floor decides:
        // a gain there means the load is real, and the calm probes climb back to what the device holds.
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
        if (this.msSinceProbe < FrameGovernor.BASE_PROBE_WAIT_MS) {
          this.probeWaitMs = Math.min(FrameGovernor.MAX_PROBE_WAIT_MS, this.probeWaitMs * 2);
          // One failed probe lengthens the wait once, however many steps the way back down takes
          this.msSinceProbe = Number.POSITIVE_INFINITY;
        }
        // Resolution first; effects only once the resolution has nothing left to give
        if (this.scaleValue > this.minScale) return this.apply(this.scaleValue * FrameGovernor.STEP, this.tierValue);
        return this.apply(this.scaleValue, this.tierValue + 1);
      }
    } else {
      this.slowForMs = 0;
      this.slowFrames = 0;
      if (this.averageMs <= FrameGovernor.SLOW_FRAME_MS && this.calmForMs > FrameGovernor.SLOW_WINDOW_MS) {
        this.descentSteps = 0;
        this.acceptedMs = 0;
      }
      this.calmForMs = this.averageMs < this.calmLimitMs() ? this.calmForMs + interval : 0;
      if (this.lastChangeWasProbe && this.msSinceProbe >= FrameGovernor.BASE_PROBE_WAIT_MS) {
        // The latest probe has outlived the time a failing one takes to show, so whatever made
        // earlier ones fail is over: the next probe follows at the base pace again
        this.probeWaitMs = FrameGovernor.BASE_PROBE_WAIT_MS;
        this.tierProbeWaitMs = FrameGovernor.BASE_TIER_PROBE_WAIT_MS;
      }
      // A cheaper tier may recover up to the starting resolution; going beyond it is the richest tier's privilege
      const scaleCeiling = this.tierValue === 0 ? this.maxScale : Math.min(1, this.maxScale);
      const probeScale = this.calmForMs >= this.probeWaitMs && this.scaleValue < scaleCeiling;
      const probeTier = this.calmForMs >= this.tierProbeWaitMs && this.tierValue > 0 && this.scaleValue >= scaleCeiling;
      if (probeScale || probeTier) {
        this.msSinceProbe = 0;
        this.probedTier = probeTier;
        const changed = probeScale
          ? this.apply(Math.min(scaleCeiling, this.scaleValue / FrameGovernor.STEP), this.tierValue)
          : this.apply(this.scaleValue, this.tierValue - 1);
        this.lastChangeWasProbe = true;
        return changed;
      }
    }
    return false;
  }

  private calmLimitMs(): number {
    const { CALM_FRAME_MS, MAX_CALM_FRAME_MS } = FrameGovernor;
    return Math.min(MAX_CALM_FRAME_MS, Math.max(CALM_FRAME_MS, this.refreshMs * 1.06));
  }

  private trackRefresh(interval: number): void {
    this.windowMs += interval;
    if (++this.windowFrames < FrameGovernor.REFRESH_WINDOW_FRAMES) return;
    this.refreshMs = Math.min(this.refreshMs, this.windowMs / this.windowFrames);
    this.windowMs = 0;
    this.windowFrames = 0;
  }

  private apply(nextScale: number, nextTier: number): boolean {
    const scale = Math.min(this.maxScale, Math.max(this.minScale, nextScale));
    const tier = Math.min(this.tierCount - 1, Math.max(0, nextTier));
    this.slowForMs = 0;
    this.slowFrames = 0;
    this.calmForMs = 0;
    // The new quality needs a few frames before the average reflects it
    this.averageMs = 16.7;
    if (Math.abs(scale - this.scaleValue) < 1e-3 && tier === this.tierValue) return false;
    this.scaleValue = scale;
    this.tierValue = tier;
    this.lastChangeWasProbe = false;
    return true;
  }
}
