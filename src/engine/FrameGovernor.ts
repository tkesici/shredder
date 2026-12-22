/**
 * Dynamic-resolution governor: watches frame intervals and trades render resolution for frame rate.
 *
 * Under vsync a comfortable frame and a barely-made frame look identical, so headroom cannot be
 * measured directly. The governor therefore drops quality as soon as frames run long, and only
 * probes back up after a calm period; a probe that immediately fails doubles the wait before the
 * next one so a device that cannot hold a level is not bounced on and off it.
 *
 * Long frames are not always the GPU's fault: browsers cap the frame rate to save power. When several
 * steps down bring no shorter frames, the original resolution is restored and that interval accepted.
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
  private static readonly MAX_PROBE_WAIT_MS = 300000;
  /** A lone interval longer than this is a tab switch or one-off hitch, not steady-state load. */
  private static readonly OUTLIER_MS = 250;
  /** This many long intervals in a row are no longer hitches: the device really is that slow. */
  private static readonly OUTLIER_RUN = 3;

  private scaleValue: number;
  private averageMs = 16.7;
  private lastFrameMs = -1;
  private slowForMs = 0;
  private slowFrames = 0;
  private calmForMs = 0;
  private probeWaitMs = FrameGovernor.BASE_PROBE_WAIT_MS;
  private msSinceProbe = Number.POSITIVE_INFINITY;
  private outlierRun = 0;
  /** Scale and frame interval where the current descent began. */
  private descentScale = 0;
  private descentMs = 0;
  private descentSteps = 0;
  /** Frame interval that lowering the resolution could not improve; 0 while none is known. */
  private acceptedMs = 0;
  /** Shortest mean interval seen over a full window: an estimate of the display's refresh interval. */
  private refreshMs = Number.POSITIVE_INFINITY;
  private windowMs = 0;
  private windowFrames = 0;

  constructor(
    private readonly minScale: number,
    private readonly maxScale: number,
    initialScale: number
  ) {
    this.scaleValue = initialScale;
  }

  public get scale(): number {
    return this.scaleValue;
  }

  /** Forgets timing history (after a pause, a resize or a scene change) without touching the scale. */
  public reset(): void {
    this.lastFrameMs = -1;
    this.slowForMs = 0;
    this.slowFrames = 0;
    this.calmForMs = 0;
    this.outlierRun = 0;
    this.descentSteps = 0;
    this.windowMs = 0;
    this.windowFrames = 0;
  }

  /** Feeds one frame timestamp; returns true when the scale changed and should be applied. */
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
      if (this.descentSteps > 0 && meanMs < this.descentMs * FrameGovernor.USEFUL_GAIN) this.descentSteps = 0;
      const outOfSteps = this.descentSteps >= FrameGovernor.TRIAL_STEPS || this.scaleValue <= this.minScale;
      if (this.descentSteps > 0 && outOfSteps) {
        this.acceptedMs = meanMs;
        this.descentSteps = 0;
        return this.applyScale(this.descentScale);
      }
      if (this.scaleValue > this.minScale) {
        if (this.descentSteps === 0) {
          this.descentScale = this.scaleValue;
          this.descentMs = meanMs;
        }
        this.descentSteps++;
        if (this.msSinceProbe < FrameGovernor.BASE_PROBE_WAIT_MS) {
          this.probeWaitMs = Math.min(FrameGovernor.MAX_PROBE_WAIT_MS, this.probeWaitMs * 2);
        }
        return this.applyScale(this.scaleValue * FrameGovernor.STEP);
      }
    } else {
      this.slowForMs = 0;
      this.slowFrames = 0;
      if (this.averageMs <= FrameGovernor.SLOW_FRAME_MS && this.calmForMs > FrameGovernor.SLOW_WINDOW_MS) {
        this.descentSteps = 0;
        this.acceptedMs = 0;
      }
      this.calmForMs = this.averageMs < this.calmLimitMs() ? this.calmForMs + interval : 0;
      if (this.calmForMs >= this.probeWaitMs && this.scaleValue < this.maxScale) {
        this.msSinceProbe = 0;
        return this.applyScale(this.scaleValue / FrameGovernor.STEP);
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

  private applyScale(next: number): boolean {
    const clamped = Math.min(this.maxScale, Math.max(this.minScale, next));
    this.slowForMs = 0;
    this.slowFrames = 0;
    this.calmForMs = 0;
    // The new resolution needs a few frames before the average reflects it
    this.averageMs = 16.7;
    if (Math.abs(clamped - this.scaleValue) < 1e-3) return false;
    this.scaleValue = clamped;
    return true;
  }
}
